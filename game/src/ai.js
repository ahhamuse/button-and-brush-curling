// North Club's skip. It reads the house, names a call — draw, takeout or
// guard — then searches real throws through the same physics the player
// feels, and plays the one that leaves the best house. Club level adds a
// human wobble to the delivery; Pro level barely misses.

import { SHEET, distanceToButton, isGuardStone, isInHouse } from "./config.js";
import { simulateThrow } from "./physics.js";
import { houseStones, liveStones, lyingCount, stonesLeft } from "./state.js";

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

// How good a finished house looks for North Club. Shot stone and count
// dominate; guards in front of its own stones and stones buried behind
// cover are worth a little; giving the player an easy double is bad.
export function evaluateHouse(stones, team = "ai") {
  const live = stones.filter((stone) => !stone.removed);
  const inHouse = live
    .filter((stone) => isInHouse(stone))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  let value = 0;
  if (inHouse.length > 0) {
    const leader = inHouse[0].team;
    const bestOther = inHouse.find((stone) => stone.team !== leader);
    const limit = bestOther ? distanceToButton(bestOther) : Infinity;
    const count = inHouse.filter(
      (stone) => stone.team === leader && distanceToButton(stone) < limit,
    ).length;
    value += (leader === team ? 1 : -1) * (3.2 + count * 2.4);
    value += (leader === team ? 1 : -1) * Math.max(0, 1.4 - distanceToButton(inHouse[0]) / 120);
  }
  for (const stone of live) {
    const dist = distanceToButton(stone);
    const mine = stone.team === team;
    if (isInHouse(stone)) value += (mine ? 1 : -1) * Math.max(0, 0.9 - dist / 220);
    if (isGuardStone(stone)) {
      const protects = inHouse.some(
        (houseStone) => houseStone.team === stone.team
          && Math.abs(houseStone.y - stone.y) < 70,
      );
      value += (mine ? 1 : -1) * (protects ? 0.85 : 0.35);
    }
  }
  return value;
}

function callForSituation(state) {
  const lying = lyingCount(state);
  const playerHouse = houseStones(state, "you");
  const aiHouse = houseStones(state, "ai");
  const deliveries = state.thrown.you + state.thrown.ai;
  const aiLastStone = stonesLeft(state, "ai") === 1 && state.hammer === "ai";

  if (lying.team === "you" && lying.count >= 1 && playerHouse.length > 0) {
    const exposed = !liveStones(state).some(
      (stone) => stone.team === "you" && isGuardStone(stone)
        && Math.abs(stone.y - lying.shotStone.y) < 64,
    );
    if (exposed || aiLastStone) {
      return { call: "takeout", target: lying.shotStone, reason: "remove your shot stone" };
    }
    return { call: "draw", target: null, reason: "draw around your guard and out-count you" };
  }
  if (lying.team === "ai" && aiHouse.length > 0 && deliveries >= 4) {
    const guarded = liveStones(state).some(
      (stone) => stone.team === "ai" && isGuardStone(stone),
    );
    if (!guarded) return { call: "guard", target: null, reason: "guard the shot stone" };
    return { call: "draw", target: null, reason: "add a second counter behind the guard" };
  }
  if (deliveries < 2 && state.hammer !== "ai") {
    return { call: "guard", target: null, reason: "open with a centre guard" };
  }
  return { call: "draw", target: null, reason: "draw to the button" };
}

const SEARCH = {
  draw: { speeds: [362, 380, 392, 404, 418], angles: [-0.085, -0.055, -0.03, 0, 0.03, 0.055, 0.085] },
  guard: { speeds: [308, 324, 338, 352], angles: [-0.07, -0.04, -0.015, 0.015, 0.04, 0.07] },
  takeout: { speeds: [520, 565, 610, 655], angles: [-0.06, -0.035, -0.015, 0, 0.015, 0.035, 0.06] },
};

export function planAiShot(state) {
  const { call, target, reason } = callForSituation(state);
  const baseAngle = target
    ? Math.atan2(target.y - SHEET.centreY, target.x - SHEET.hackX)
    : 0;
  const search = SEARCH[call];
  let best = null;

  for (const spin of [-1, 1]) {
    for (const speed of search.speeds) {
      for (const offset of search.angles) {
        const angle = baseAngle + offset;
        const result = simulateThrow(state.stones, "ai", angle, speed, spin);
        let value = evaluateHouse(result.stones, "ai");
        // Prefer the named call actually happening: a takeout that leaves
        // the target standing, or a guard that slides into the house,
        // is not the shot that was called.
        if (call === "takeout" && target) {
          const targetAfter = result.stones.find((stone) => stone.id === target.id);
          if (targetAfter && !targetAfter.removed && isInHouse(targetAfter)) value -= 2.6;
          if (result.thrown.removed) value -= 0.7;
        }
        if (call === "guard") {
          if (result.thrown.removed || isInHouse(result.thrown)) value -= 2.2;
          else if (isGuardStone(result.thrown)) value += 0.8;
        }
        if (call === "draw" && !result.thrown.removed && isInHouse(result.thrown)) {
          value += Math.max(0, 1 - distanceToButton(result.thrown) / 160);
        }
        if (!best || value > best.value) {
          best = { call, angle, speed, spin, value, reason };
        }
      }
    }
  }

  // Delivery error: Club curlers miss their line a little.
  const random = seededRandom(
    7919 * (state.end + 3) + 104729 * (state.thrown.ai + 1) + state.score.ai * 31,
  );
  const wobble = state.difficulty === "pro" ? 0.35 : 1;
  best.angle += (random() - 0.5) * 0.011 * wobble;
  best.speed *= 1 + (random() - 0.5) * 0.022 * wobble;
  best.callLabel = call === "takeout"
    ? `Takeout — ${reason}`
    : call === "guard"
      ? `Guard — ${reason}`
      : `Draw — ${reason}`;
  return best;
}

// North Club sweeps its own stone when the line is drifting off the call
// or a draw looks light; it eases off a takeout that is already heavy.
export function aiWantsSweep(state, stone, plan) {
  if (!plan || stone.removed) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 60 || stone.x > SHEET.house.x - 40) return false;
  if (plan.call === "takeout") return Math.abs(stone.y - SHEET.centreY) > 130;
  const drift = Math.abs(stone.y - SHEET.centreY);
  const lightDraw = plan.call === "draw" && stone.x < SHEET.hogX + 260 && speed < 300;
  return drift > 54 || lightDraw;
}
