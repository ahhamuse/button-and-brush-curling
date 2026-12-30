// Stone motion: ice friction, turn-driven curl, sweeping and collisions.
// The same stepper drives the live game and the AI's shot simulations, so
// a simulated draw stops where a played draw stops.

import { PHYSICS, SHEET, STONE_RADIUS } from "./config.js";

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0,
    angle: 0,
    moving: false,
    removed: false,
    delivered: false,
    touchedStone: false,
    crossedHog: false,
    settlePulse: 0,
  };
}

export function cloneStones(stones) {
  return stones.map((stone) => ({ ...stone }));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyStoneMoving(stones) {
  return stones.some((stone) => !stone.removed && stoneSpeed(stone) > PHYSICS.stopSpeed);
}

// Advance every stone by dt seconds. `sweepingId` is the one stone the
// brushes are working on; `events` collects collisions for sound and spray.
export function stepStones(stones, dt, sweepingId = null, events = null) {
  const substeps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / substeps;
  for (let step = 0; step < substeps; step += 1) {
    for (const stone of stones) {
      if (stone.removed) continue;
      const speed = stoneSpeed(stone);
      if (speed <= 0) continue;

      const swept = stone.id === sweepingId;
      const friction = PHYSICS.friction * (swept ? PHYSICS.sweptFrictionFactor : 1);
      const slowFactor = Math.max(0, 1 - speed / PHYSICS.curlSpeedScale);
      const curl = (PHYSICS.curlAtSpeed
        + (PHYSICS.curlAtRest - PHYSICS.curlAtSpeed) * slowFactor)
        * (swept ? PHYSICS.sweptCurlFactor : 1);

      // Curl bends across the direction of travel, toward the turn side.
      const ux = stone.vx / speed;
      const uy = stone.vy / speed;
      stone.vx += -uy * stone.spin * curl * h;
      stone.vy += ux * stone.spin * curl * h;

      const newSpeed = Math.max(0, stoneSpeed(stone) - friction * h);
      if (newSpeed <= PHYSICS.stopSpeed && speed < 26) {
        stone.vx = 0;
        stone.vy = 0;
        stone.moving = false;
        stone.settlePulse = 1;
      } else {
        const scale = newSpeed / stoneSpeed(stone);
        stone.vx *= scale;
        stone.vy *= scale;
        stone.moving = true;
      }

      stone.x += stone.vx * h;
      stone.y += stone.vy * h;
      stone.angle += stone.spin * h * (0.35 + speed / 260);
      if (stone.x - STONE_RADIUS > SHEET.hogX) stone.crossedHog = true;
      if (isOutOfPlay(stone)) {
        stone.removed = true;
        stone.vx = 0;
        stone.vy = 0;
        stone.moving = false;
        if (events) events.push({ type: "out", stone });
      }
    }
    collideStones(stones, events);
  }
}

export function isOutOfPlay(stone) {
  return stone.x - STONE_RADIUS > SHEET.backX
    || stone.y - STONE_RADIUS < SHEET.top
    || stone.y + STONE_RADIUS > SHEET.bottom
    || stone.x + STONE_RADIUS < SHEET.left;
}

function collideStones(stones, events) {
  for (let i = 0; i < stones.length; i += 1) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j += 1) {
      const b = stones[j];
      if (b.removed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = STONE_RADIUS * 2;
      if (dist === 0 || dist >= minDist) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      a.x -= nx * overlap / 2;
      a.y -= ny * overlap / 2;
      b.x += nx * overlap / 2;
      b.y += ny * overlap / 2;

      // Equal masses: exchange the velocity along the line of centres,
      // keeping a little energy loss so takeouts do not bounce forever.
      const aNormal = a.vx * nx + a.vy * ny;
      const bNormal = b.vx * nx + b.vy * ny;
      const closing = aNormal - bNormal;
      if (closing <= 0) continue;
      const impulse = closing * (1 + PHYSICS.restitution) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
      b.moving = stoneSpeed(b) > PHYSICS.stopSpeed;
      a.touchedStone = true;
      b.touchedStone = true;
      // A struck stone picks up a whisper of the striker's turn.
      b.spin = clamp(b.spin + a.spin * 0.18, -1, 1);
      if (events && closing > 24) {
        events.push({
          type: "hit",
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          strength: Math.min(1, closing / 420),
          stone: a,
          target: b,
        });
      }
    }
  }
}

// Run a throw to rest on cloned stones. The AI plans with this, and the
// aim guide uses it to draw the curl the player is about to play.
export function simulateThrow(stones, team, angle, speed, spin, sweepPlan = null) {
  const sim = cloneStones(stones.filter((stone) => !stone.removed));
  const thrown = makeStone(team, SHEET.hackX, SHEET.centreY);
  thrown.vx = Math.cos(angle) * speed;
  thrown.vy = Math.sin(angle) * speed;
  thrown.spin = spin;
  thrown.moving = true;
  thrown.delivered = true;
  sim.push(thrown);

  const path = [{ x: thrown.x, y: thrown.y }];
  let time = 0;
  while (anyStoneMoving(sim) && time < 14) {
    const sweeping = sweepPlan && sweepPlan(thrown, time) ? thrown.id : null;
    stepStones(sim, 1 / 60, sweeping, null);
    time += 1 / 60;
    if (path.length === 0 || Math.hypot(thrown.x - path[path.length - 1].x, thrown.y - path[path.length - 1].y) > 14) {
      path.push({ x: thrown.x, y: thrown.y });
    }
    if (thrown.removed) break;
  }
  return { stones: sim, thrown, path, time };
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}
