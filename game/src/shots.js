// Deterministic screenshot scenes, opened with ?shot=cover|aim|sweep|score.
// Each one is the real game state rendered by the real renderer, frozen
// at a moment that shows a different part of the sport.

import { SHEET } from "./config.js";
import { makeStone } from "./physics.js";
import { newMatch } from "./state.js";

function placedStone(state, team, x, y, angle = 0) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.crossedHog = true;
  stone.angle = angle;
  state.stones.push(stone);
  return stone;
}

function midEndHouse(state) {
  // A guard on the centre line, counters either side of the button, and
  // one North stone sitting shot — an end with a plan still to play.
  placedStone(state, "you", 792, 392, 0.4);
  placedStone(state, "ai", 884, 486, -0.7);
  placedStone(state, "you", 996, 388, 1.1);
  placedStone(state, "ai", 1048, 382, 2.2);
  placedStone(state, "you", 1032, 428, -1.4);
  placedStone(state, "ai", 1096, 330, 0.9);
  placedStone(state, "ai", 930, 468, 2.8);
}

function brushArc(state, fromX, toX, baseY, bend) {
  for (let i = 0; i <= 16; i += 1) {
    const t = i / 16;
    state.brushTrail.push({
      x: fromX + (toX - fromX) * t,
      y: baseY + Math.sin(t * Math.PI) * bend - t * 26,
      angle: -0.08 - t * 0.12,
      age: (1 - t) * 3.2,
    });
  }
}

export function shotScene(name) {
  const state = newMatch();
  state.end = 3;
  state.hammer = "you";
  state.score = { you: 3, ai: 3 };
  state.endScores = [{ you: 3, ai: 0 }, { you: 0, ai: 3 }];
  state.thrown = { you: 3, ai: 4 };
  midEndHouse(state);

  if (name === "cover") {
    // Your draw is sliding in behind the guard, brushes working, with
    // the hammer still to come: the whole game in one frame.
    const sliding = placedStone(state, "you", 690, 438, 1.9);
    sliding.vx = 252;
    sliding.vy = -34;
    sliding.spin = -1;
    sliding.moving = true;
    state.activeStoneId = sliding.id;
    state.phase = "sliding";
    state.sweeping = true;
    state.thrown = { you: 4, ai: 4 };
    brushArc(state, 430, 660, 452, -34);
    state.callout = "End 3 · you lying 2 · this draw curls behind the guard — SWEEP to hold it";
    return state;
  }

  if (name === "aim") {
    state.phase = "aim";
    state.shotCall = "draw";
    state.turn = -1;
    state.thrown = { you: 3, ai: 4 };
    state.hammer = "you";
    state.callout = "Draw called: drag sets line and weight, the dots show the curl around the guard";
    return state;
  }

  if (name === "sweep") {
    const sliding = placedStone(state, "you", 618, 470, 2.6);
    sliding.vx = 286;
    sliding.vy = -52;
    sliding.spin = -1;
    sliding.moving = true;
    state.activeStoneId = sliding.id;
    state.phase = "sliding";
    state.sweeping = true;
    state.thrown = { you: 4, ai: 4 };
    brushArc(state, 360, 590, 492, -42);
    state.callout = "Sweeping holds the line and carries the stone — watch the brush trail";
    return state;
  }

  if (name === "score") {
    state.phase = "end-break";
    state.thrown = { you: 6, ai: 6 };
    state.endScores = [{ you: 3, ai: 0 }, { you: 0, ai: 3 }, { you: 2, ai: 0 }];
    state.score = { you: 5, ai: 3 };
    state.hammer = "ai";
    const counters = state.stones.filter(
      (stone) => stone.team === "you" && Math.hypot(stone.x - SHEET.house.x, stone.y - SHEET.house.y) < 120,
    );
    state.scoringIds = counters.slice(0, 2).map((stone) => stone.id);
    brushArc(state, 520, 900, 446, -30);
    state.callout = "End 3 scored: you count 2 and North takes the hammer";
    return state;
  }

  return null;
}
