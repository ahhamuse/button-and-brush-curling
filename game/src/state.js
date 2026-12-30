// Match state: ends, hammer, delivery order, scoring and the free-guard
// rule. A four-end club match, six stones a side, extra end if tied.

import {
  ENDS_IN_MATCH,
  SHEET,
  STONES_PER_TEAM,
  distanceToButton,
  isGuardStone,
  isInHouse,
  otherTeam,
} from "./config.js";
import { makeStone } from "./physics.js";

export function newMatch() {
  return {
    end: 1,
    extraEnd: false,
    hammer: "you",
    stones: [],
    thrown: { you: 0, ai: 0 },
    score: { you: 0, ai: 0 },
    endScores: [],
    phase: "aim", // aim | sliding | ai-thinking | end-break | match-over
    shotCall: "draw",
    turn: -1, // -1 out-turn (curls up-sheet), +1 in-turn (curls down-sheet)
    aim: null,
    activeStoneId: null,
    sweeping: false,
    sweepHeat: 1,
    brushTrail: [],
    particles: [],
    message: "You hold the hammer. Call a shot and drag from the stone.",
    callout: "",
    lastShotNote: "",
    winner: null,
    difficulty: "club",
    sound: true,
    time: 0,
    phaseTimer: 0,
    pendingAiShot: null,
    scoringIds: [],
  };
}

export function stonesLeft(state, team) {
  return STONES_PER_TEAM - state.thrown[team];
}

export function totalThrown(state) {
  return state.thrown.you + state.thrown.ai;
}

// The team without the hammer delivers first; teams then alternate, so
// the hammer team throws the last stone of the end.
export function teamToThrow(state) {
  const first = otherTeam(state.hammer);
  return totalThrown(state) % 2 === 0 ? first : state.hammer;
}

export function liveStones(state) {
  return state.stones.filter((stone) => !stone.removed);
}

export function houseStones(state, team = null) {
  return liveStones(state)
    .filter((stone) => isInHouse(stone) && (!team || stone.team === team))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
}

// Who is lying shot, and by how many, if the end stopped right now.
export function lyingCount(state) {
  const inHouse = houseStones(state);
  if (inHouse.length === 0) return { team: null, count: 0, shotStone: null };
  const leader = inHouse[0].team;
  const bestOther = inHouse.find((stone) => stone.team !== leader);
  const limit = bestOther ? distanceToButton(bestOther) : Infinity;
  const count = inHouse.filter(
    (stone) => stone.team === leader && distanceToButton(stone) < limit,
  ).length;
  return { team: leader, count, shotStone: inHouse[0] };
}

export function scoreEnd(state) {
  const { team, count } = lyingCount(state);
  const inHouse = houseStones(state);
  const bestOther = team
    ? inHouse.find((stone) => stone.team !== team)
    : null;
  const limit = bestOther ? distanceToButton(bestOther) : Infinity;
  state.scoringIds = team
    ? inHouse
      .filter((stone) => stone.team === team && distanceToButton(stone) < limit)
      .map((stone) => stone.id)
    : [];
  return { team, points: count };
}

export function beginDelivery(state, team) {
  const stone = makeStone(team, SHEET.hackX, SHEET.centreY);
  state.stones.push(stone);
  state.activeStoneId = stone.id;
  return stone;
}

// After a stone comes to rest: hog-line and free-guard rulings, then the
// note the skip calls back down the sheet.
export function settleDelivery(state, stone, guardsBefore) {
  const notes = [];
  if (!stone.removed && !stone.crossedHog && !stone.touchedStone) {
    stone.removed = true;
    notes.push("Hogged — it never crossed the hog line, so it comes off.");
  }

  // Free-guard zone: in the first four deliveries, an opponent guard in
  // front of the house may not be removed from play.
  const deliveryNumber = totalThrown(state);
  if (deliveryNumber <= 4) {
    for (const guard of guardsBefore) {
      if (guard.team !== stone.team && guard.removed) {
        guard.removed = false;
        guard.x = guard.beforeX;
        guard.y = guard.beforeY;
        guard.vx = 0;
        guard.vy = 0;
        stone.removed = true;
        notes.push("Free-guard rule: that guard goes back, and the delivered stone comes off.");
      }
    }
  }

  const lying = lyingCount(state);
  if (lying.team) {
    const who = lying.team === "you" ? "You are" : "North Club is";
    notes.push(`${who} lying ${lying.count}.`);
  } else if (!stone.removed) {
    notes.push("Nothing in the house yet — the end is still open.");
  }
  return notes.join(" ");
}

export function snapshotGuards(state) {
  return liveStones(state)
    .filter((stone) => isGuardStone(stone))
    .map((stone) => ({ ...stone, beforeX: stone.x, beforeY: stone.y, ref: stone }));
}

export function applyGuardSnapshot(state, guardsBefore) {
  // settleDelivery works on the live stones; hand it the live references
  // annotated with where each guard stood before the delivery.
  return guardsBefore.map((guard) => {
    guard.ref.beforeX = guard.beforeX;
    guard.ref.beforeY = guard.beforeY;
    return guard.ref;
  });
}

export function endIsComplete(state) {
  return state.thrown.you >= STONES_PER_TEAM && state.thrown.ai >= STONES_PER_TEAM;
}

export function finishEnd(state) {
  const { team, points } = scoreEnd(state);
  const record = { you: 0, ai: 0 };
  if (team) {
    record[team] = points;
    state.score[team] += points;
    // Scoring costs you the hammer; a blank end keeps it where it was.
    state.hammer = otherTeam(team);
  }
  state.endScores.push(record);
  return { team, points };
}

export function matchIsDecided(state) {
  if (state.endScores.length < ENDS_IN_MATCH) return false;
  return state.score.you !== state.score.ai;
}

export function startNextEnd(state) {
  state.end += 1;
  state.extraEnd = state.end > ENDS_IN_MATCH;
  state.stones = [];
  state.thrown = { you: 0, ai: 0 };
  state.brushTrail = [];
  state.scoringIds = [];
  state.activeStoneId = null;
}
