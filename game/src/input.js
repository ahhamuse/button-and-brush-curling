// Player input: call the shot, choose the turn, drag from the stone to
// set line and weight, release to deliver, then hold to sweep.
// Keyboard mirrors every control: 1/2/3 calls, Q/E turn, Space sweep.

import { SHEET, VIEW } from "./config.js";
import { clamp } from "./physics.js";

export const MIN_DRAG = 36;
export const MAX_DRAG = 430;

export function dragToThrow(start, current) {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length < MIN_DRAG) return null;
  const power = clamp((length - MIN_DRAG) / (MAX_DRAG - MIN_DRAG), 0, 1);
  return {
    angle: Math.atan2(dy, dx),
    // 285 px/s barely reaches the guards; 690 is a heavy takeout.
    speed: 285 + power * 405,
    power,
  };
}

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

export function bindInput(canvas, hooks) {
  let dragStart = null;
  let sweepingByPointer = false;

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    const point = canvasPoint(canvas, event);
    if (hooks.canAim()) {
      dragStart = { x: SHEET.hackX, y: SHEET.centreY };
      hooks.onAimMove(dragToThrow(dragStart, point));
    } else if (hooks.canSweep()) {
      sweepingByPointer = true;
      hooks.onSweepChange(true);
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!dragStart) return;
    hooks.onAimMove(dragToThrow(dragStart, canvasPoint(canvas, event)));
  });

  const finishDrag = (event) => {
    if (dragStart) {
      const thrown = dragToThrow(dragStart, canvasPoint(canvas, event));
      dragStart = null;
      hooks.onAimMove(null);
      if (thrown) hooks.onDeliver(thrown);
    }
    if (sweepingByPointer) {
      sweepingByPointer = false;
      hooks.onSweepChange(false);
    }
  };
  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);

  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === "1") hooks.onCallChange("draw");
    else if (key === "2") hooks.onCallChange("takeout");
    else if (key === "3") hooks.onCallChange("guard");
    else if (key === "q") hooks.onTurnChange(1);
    else if (key === "e") hooks.onTurnChange(-1);
    else if (key === " " || key === "s") {
      event.preventDefault();
      hooks.onSweepChange(true);
    }
  });
  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === " " || key === "s") hooks.onSweepChange(false);
  });
}
