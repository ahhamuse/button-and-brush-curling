// Button & Brush: a four-end curling match against North Club.
// Call a draw, takeout or guard; drag to set line and weight; release,
// then sweep the stone home. The hammer throws last, and scoring an
// end hands the hammer over — that tension is the game.

import { SHEET, SHOT_CALLS } from "./config.js";
import { aiWantsSweep, planAiShot } from "./ai.js";
import { RinkAudio } from "./audio.js";
import { bindInput } from "./input.js";
import { anyStoneMoving, simulateThrow, stepStones } from "./physics.js";
import { drawRink, shotTargetFor } from "./render.js";
import { shotScene } from "./shots.js";
import {
  applyGuardSnapshot,
  beginDelivery,
  endIsComplete,
  finishEnd,
  lyingCount,
  matchIsDecided,
  newMatch,
  settleDelivery,
  snapshotGuards,
  startNextEnd,
  teamToThrow,
} from "./state.js";

const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");
const audio = new RinkAudio();

const params = new URLSearchParams(window.location.search);
const frozenScene = params.has("shot") ? shotScene(params.get("shot")) : null;

let state = frozenScene || newMatch();
let aimThrow = null;
let guardsBefore = [];
let aiPlan = null;
let lastTimestamp = performance.now();

const buttons = {
  draw: document.getElementById("shot-draw"),
  takeout: document.getElementById("shot-takeout"),
  guard: document.getElementById("shot-guard"),
  turnIn: document.getElementById("turn-in"),
  turnOut: document.getElementById("turn-out"),
  sweep: document.getElementById("sweep-button"),
  difficulty: document.getElementById("difficulty-button"),
  sound: document.getElementById("sound-button"),
  newMatch: document.getElementById("new-match-button"),
};

function refreshButtons() {
  for (const call of ["draw", "takeout", "guard"]) {
    buttons[call].classList.toggle("is-active", state.shotCall === call);
  }
  buttons.turnIn.classList.toggle("is-active", state.turn === 1);
  buttons.turnOut.classList.toggle("is-active", state.turn === -1);
  buttons.sweep.classList.toggle("is-sweeping", state.sweeping);
  buttons.difficulty.textContent = `AI: ${state.difficulty === "pro" ? "Pro" : "Club"}`;
  buttons.sound.textContent = `Sound: ${state.sound ? "on" : "off"}`;
}

function setCall(call) {
  state.shotCall = call;
  state.message = SHOT_CALLS[call].note;
  state.callout = "";
  refreshButtons();
}

function setTurn(turn) {
  state.turn = turn;
  state.message = turn === 1
    ? "In-turn: the stone curls down-sheet, toward the bottom boards."
    : "Out-turn: the stone curls up-sheet, toward the top boards.";
  state.callout = "";
  refreshButtons();
}

function deliver(team, angle, speed, spin) {
  guardsBefore = snapshotGuards(state);
  const stone = beginDelivery(state, team);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  state.thrown[team] += 1;
  state.phase = "sliding";
  state.sweeping = false;
  state.callout = "";
  audio.ensure();
  refreshButtons();
  return stone;
}

function playerDeliver(thrown) {
  if (state.phase !== "aim" || teamToThrow(state) !== "you") return;
  const call = SHOT_CALLS[state.shotCall];
  const inBand = thrown.speed >= call.speedBand[0] && thrown.speed <= call.speedBand[1];
  state.message = inBand
    ? `${call.label} away at ${call.label.toLowerCase()} weight — sweep to hold the line.`
    : thrown.speed < call.speedBand[0]
      ? `${call.label} away light — get on the brushes!`
      : `${call.label} away heavy — let it curl, no sweeping yet.`;
  deliver("you", thrown.angle, thrown.speed, state.turn);
}

function startAiTurn() {
  state.phase = "ai-thinking";
  state.phaseTimer = 1.15;
  aiPlan = planAiShot(state);
  state.callout = `North Club calls: ${aiPlan.callLabel}`;
  state.message = "";
}

function finishDelivery() {
  const stone = state.stones.find((item) => item.id === state.activeStoneId);
  state.sweeping = false;
  audio.setLevels(0, false);
  if (stone) {
    const note = settleDelivery(state, stone, applyGuardSnapshot(state, guardsBefore));
    state.lastShotNote = note;
    state.message = note;
    state.callout = "";
  }
  state.activeStoneId = null;
  aiPlan = null;

  if (endIsComplete(state)) {
    const { team, points } = finishEnd(state);
    state.phase = "end-break";
    state.phaseTimer = 3.4;
    if (team) {
      const who = team === "you" ? "You count" : "North Club counts";
      state.callout = `End ${state.end}: ${who} ${points}. ${state.hammer === "you" ? "You take" : "North takes"} the hammer.`;
      audio.chime(team === "you");
    } else {
      state.callout = `End ${state.end} blanked — the hammer stays with ${state.hammer === "you" ? "you" : "North Club"}.`;
      audio.chime(false);
    }
    refreshButtons();
    return;
  }

  if (teamToThrow(state) === "ai") {
    startAiTurn();
  } else {
    state.phase = "aim";
    const lying = lyingCount(state);
    state.message = lying.team === "ai"
      ? `North lying ${lying.count}. Your call: take it out, draw around it, or guard.`
      : lying.team === "you"
        ? `You are lying ${lying.count}. Protect it or add another counter.`
        : "House is open. Draw to the button or set a guard.";
  }
  refreshButtons();
}

function advanceAfterEndBreak() {
  if (matchIsDecided(state)) {
    state.phase = "match-over";
    state.winner = state.score.you > state.score.ai ? "you" : "ai";
    state.callout = "";
    return;
  }
  const tied = state.endScores.length >= 4 && state.score.you === state.score.ai;
  startNextEnd(state);
  state.message = tied
    ? "Tied after four ends — one extra end, hammer decides it."
    : `End ${state.end}. ${state.hammer === "you" ? "You hold" : "North Club holds"} the hammer.`;
  state.callout = "";
  if (teamToThrow(state) === "ai") startAiTurn();
  else state.phase = "aim";
  refreshButtons();
}

function spawnSpray(x, y, strength) {
  for (let i = 0; i < 10 + strength * 16; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 130 * strength;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 1.4 + Math.random() * 2.4,
      life: 0.75,
    });
  }
}

function update(dt) {
  state.time += dt;
  for (const mark of state.brushTrail) mark.age += dt;
  state.brushTrail = state.brushTrail.filter((mark) => mark.age < 9);
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.92;
    particle.vy *= 0.92;
    particle.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);

  if (state.phase === "ai-thinking") {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0 && aiPlan) {
      state.message = `North throws the ${aiPlan.call}.`;
      deliver("ai", aiPlan.angle, aiPlan.speed, aiPlan.spin);
    }
    return;
  }

  if (state.phase === "end-break") {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) advanceAfterEndBreak();
    return;
  }

  if (state.phase !== "sliding") return;

  const active = state.stones.find((stone) => stone.id === state.activeStoneId);
  if (active && active.team === "ai") {
    state.sweeping = aiWantsSweep(state, active, aiPlan);
    refreshButtons();
  }

  const events = [];
  stepStones(state.stones, dt, state.sweeping && active ? active.id : null, events);
  for (const event of events) {
    if (event.type === "hit") {
      audio.clack(event.strength);
      spawnSpray(event.x, event.y, event.strength);
    }
  }

  if (active && !active.removed) {
    const speed = Math.hypot(active.vx, active.vy);
    audio.setLevels(speed, state.sweeping);
    if (state.sweeping && speed > 40) {
      const last = state.brushTrail[state.brushTrail.length - 1];
      if (!last || Math.hypot(active.x - last.x, active.y - last.y) > 26) {
        state.brushTrail.push({
          x: active.x + (active.vx / speed) * 38,
          y: active.y + (active.vy / speed) * 38,
          angle: Math.atan2(active.vy, active.vx),
          age: 0,
        });
      }
    }
  }

  if (!anyStoneMoving(state.stones)) finishDelivery();
}

function currentView() {
  const view = { target: shotTargetFor(state) };
  if (frozenScene && params.get("shot") === "aim") {
    const preview = simulateThrow(state.stones, "you", 0.072, 404, state.turn);
    view.aimPath = preview.path;
    view.aimSpeed = 404;
    return view;
  }
  if (state.phase === "aim" && aimThrow) {
    const preview = simulateThrow(state.stones, "you", aimThrow.angle, aimThrow.speed, state.turn);
    view.aimPath = preview.path;
    view.aimSpeed = aimThrow.speed;
  }
  return view;
}

function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!frozenScene) update(dt);
  else state.time += dt;
  drawRink(ctx, state, currentView());
  requestAnimationFrame(frame);
}

bindInput(canvas, {
  canAim: () => !frozenScene && state.phase === "aim" && teamToThrow(state) === "you",
  canSweep: () => !frozenScene && state.phase === "sliding"
    && state.stones.find((stone) => stone.id === state.activeStoneId)?.team === "you",
  onAimMove: (thrown) => { aimThrow = thrown; },
  onDeliver: playerDeliver,
  onCallChange: setCall,
  onTurnChange: setTurn,
  onSweepChange: (sweeping) => {
    const active = state.stones.find((stone) => stone.id === state.activeStoneId);
    if (state.phase === "sliding" && active && active.team === "you") {
      state.sweeping = sweeping;
      refreshButtons();
    }
  },
});

buttons.draw.addEventListener("click", () => setCall("draw"));
buttons.takeout.addEventListener("click", () => setCall("takeout"));
buttons.guard.addEventListener("click", () => setCall("guard"));
buttons.turnIn.addEventListener("click", () => setTurn(1));
buttons.turnOut.addEventListener("click", () => setTurn(-1));
buttons.sweep.addEventListener("pointerdown", () => {
  const active = state.stones.find((stone) => stone.id === state.activeStoneId);
  if (state.phase === "sliding" && active && active.team === "you") state.sweeping = true;
  refreshButtons();
});
window.addEventListener("pointerup", () => {
  const active = state.stones.find((stone) => stone.id === state.activeStoneId);
  if (active && active.team === "you" && state.sweeping) {
    state.sweeping = false;
    refreshButtons();
  }
});
buttons.difficulty.addEventListener("click", () => {
  state.difficulty = state.difficulty === "pro" ? "club" : "pro";
  state.message = state.difficulty === "pro"
    ? "North Club brings its pro skip: deliveries barely miss."
    : "North Club plays at club level: a human wobble on every throw.";
  refreshButtons();
});
buttons.sound.addEventListener("click", () => {
  state.sound = !state.sound;
  audio.ensure();
  audio.setEnabled(state.sound);
  refreshButtons();
});
buttons.newMatch.addEventListener("click", () => {
  const difficulty = state.difficulty;
  const sound = state.sound;
  state = newMatch();
  state.difficulty = difficulty;
  state.sound = sound;
  aimThrow = null;
  aiPlan = null;
  if (teamToThrow(state) === "ai") startAiTurn();
  refreshButtons();
});

if (!frozenScene && teamToThrow(state) === "ai") startAiTurn();
refreshButtons();
requestAnimationFrame(frame);

// A small handle for local play-testing in the browser console.
window.buttonAndBrush = { get state() { return state; } };
