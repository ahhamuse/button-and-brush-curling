// Headless checks for Button & Brush: physics, scoring, hammer order,
// the free-guard rule and the AI's shot planning. Run: node test.mjs

import { SHEET, isGuardStone, isInHouse } from "./game/src/config.js";
import { planAiShot } from "./game/src/ai.js";
import { makeStone, simulateThrow } from "./game/src/physics.js";
import {
  finishEnd,
  lyingCount,
  newMatch,
  settleDelivery,
  teamToThrow,
} from "./game/src/state.js";

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) {
    passed += 1;
    console.log(`ok - ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL - ${name}`);
  }
}

// A draw at draw weight reaches the house and stops there.
const draw = simulateThrow([], "you", 0, 392, -1);
check("draw weight reaches the house", isInHouse(draw.thrown) && !draw.thrown.removed);
check("draw curls off the centre line", Math.abs(draw.thrown.y - SHEET.centreY) > 18);

// Opposite turns curl opposite ways.
const inTurn = simulateThrow([], "you", 0, 392, 1);
check("in-turn and out-turn curl opposite ways",
  Math.sign(inTurn.thrown.y - SHEET.centreY) !== Math.sign(draw.thrown.y - SHEET.centreY));

// Sweeping the whole way carries the stone farther and straighter.
const swept = simulateThrow([], "you", 0, 392, -1, () => true);
check("sweeping carries farther", swept.thrown.x > draw.thrown.x + 40);
check("sweeping holds the line straighter",
  Math.abs(swept.thrown.y - SHEET.centreY) < Math.abs(draw.thrown.y - SHEET.centreY));

// Guard weight stops in front of the house, in the free-guard zone.
const guard = simulateThrow([], "you", 0.01, 332, -1);
check("guard weight stops as a guard", isGuardStone(guard.thrown) && !guard.thrown.removed);

// A heavy takeout removes a stone sitting on the button.
const target = makeStone("ai", SHEET.house.x, SHEET.house.y);
target.delivered = true;
const takeout = simulateThrow([target], "you", 0, 600, -1);
const targetAfter = takeout.stones.find((stone) => stone.id === target.id);
check("takeout removes the shot stone", targetAfter.removed || !isInHouse(targetAfter));

// Scoring counts only stones closer than the opponent's best.
const scoring = newMatch();
for (const [team, x, y] of [
  ["you", 1000, 392], ["you", 1030, 424], ["ai", 1060, 360], ["you", 930, 470],
]) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  scoring.stones.push(stone);
}
const lying = lyingCount(scoring);
check("lying count is two for the player", lying.team === "you" && lying.count === 2);
const result = finishEnd(scoring);
check("end scores two and hammer passes", result.points === 2 && scoring.hammer === "ai");
check("scoreboard records the end", scoring.score.you === 2 && scoring.endScores.length === 1);

// Delivery order: non-hammer first, hammer last.
const order = newMatch();
order.hammer = "you";
check("non-hammer throws first", teamToThrow(order) === "ai");
order.thrown = { you: 5, ai: 6 };
check("hammer throws last", teamToThrow(order) === "you");

// A hogged stone comes off.
const hogState = newMatch();
hogState.thrown = { you: 1, ai: 1 };
const hogged = makeStone("you", SHEET.hogX - 80, SHEET.centreY);
hogged.delivered = true;
hogState.stones.push(hogged);
settleDelivery(hogState, hogged, []);
check("hogged stone is removed", hogged.removed);

// Free-guard rule restores an early removed guard.
const fgz = newMatch();
fgz.thrown = { you: 1, ai: 1 };
const fgzGuard = makeStone("ai", 800, SHEET.centreY);
fgzGuard.delivered = true;
fgzGuard.beforeX = 800;
fgzGuard.beforeY = SHEET.centreY;
fgzGuard.removed = true;
fgzGuard.x = 1200;
const striker = makeStone("you", 1010, SHEET.centreY);
striker.delivered = true;
striker.crossedHog = true;
fgz.stones.push(fgzGuard, striker);
settleDelivery(fgz, striker, [fgzGuard]);
check("free guard is restored and striker removed",
  !fgzGuard.removed && fgzGuard.x === 800 && striker.removed);

// The AI calls a takeout when the player sits exposed on the button,
// and its planned throw is a legal delivery.
const aiState = newMatch();
aiState.hammer = "ai";
aiState.thrown = { you: 3, ai: 2 };
const exposed = makeStone("you", SHEET.house.x, SHEET.house.y);
exposed.delivered = true;
aiState.stones.push(exposed);
const plan = planAiShot(aiState);
check("AI calls the takeout", plan.call === "takeout");
check("AI plan is a sane throw", plan.speed > 300 && plan.speed < 720 && Math.abs(plan.angle) < 0.4);
const aiResult = simulateThrow(aiState.stones, "ai", plan.angle, plan.speed, plan.spin);
const exposedAfter = aiResult.stones.find((stone) => stone.id === exposed.id);
check("AI takeout shifts the shot stone", exposedAfter.removed || !isInHouse(exposedAfter)
  || Math.hypot(exposedAfter.x - SHEET.house.x, exposedAfter.y - SHEET.house.y) > 40);

// The AI guards when it is lying shot late in the end.
const guardState = newMatch();
guardState.thrown = { you: 3, ai: 3 };
const aiShot = makeStone("ai", SHEET.house.x - 8, SHEET.house.y);
aiShot.delivered = true;
guardState.stones.push(aiShot);
const guardPlan = planAiShot(guardState);
check("AI protects its shot stone", guardPlan.call === "guard" || guardPlan.call === "draw");

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;
