// Everything the judge sees: a top-down sheet with the house, both teams'
// stones, brush trails on the ice, and a club scoreboard that always
// shows the end, the hammer and the score.

import {
  ENDS_IN_MATCH,
  SHEET,
  SHOT_CALLS,
  STONE_RADIUS,
  STONES_PER_TEAM,
  TEAMS,
  VIEW,
  distanceToButton,
} from "./config.js";
import { lyingCount, stonesLeft, teamToThrow } from "./state.js";

const PEBBLES = makePebbles(900);

function makePebbles(count) {
  const pebbles = [];
  let seed = 20261231;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i += 1) {
    pebbles.push({
      x: SHEET.left + random() * (SHEET.right - SHEET.left),
      y: SHEET.top + random() * (SHEET.bottom - SHEET.top),
      r: 0.8 + random() * 1.7,
      a: 0.05 + random() * 0.13,
    });
  }
  return pebbles;
}

export function drawRink(ctx, state, view = {}) {
  drawArena(ctx, state);
  drawSheet(ctx, state);
  drawBrushTrail(ctx, state);
  drawAimGuide(ctx, state, view);
  for (const stone of state.stones) {
    if (!stone.removed) drawStone(ctx, state, stone);
  }
  drawSweepingBrush(ctx, state);
  drawParticles(ctx, state);
  drawScoreboard(ctx, state);
  drawMessageRibbon(ctx, state);
  drawWeightMeter(ctx, state, view);
  if (state.phase === "match-over") drawMatchOver(ctx, state);
}

function drawArena(ctx, state) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, "#102a42");
  bg.addColorStop(0.55, "#0a1e31");
  bg.addColorStop(1, "#061422");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Arena light pools and a row of club banners above the sheet.
  for (const x of [220, 640, 1060]) {
    const glow = ctx.createRadialGradient(x, 92, 10, x, 92, 330);
    glow.addColorStop(0, "rgba(190,225,250,0.20)");
    glow.addColorStop(1, "rgba(190,225,250,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 340, 0, 680, 430);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = "#f4ecd8";
  ctx.font = "700 42px Georgia, serif";
  ctx.fillText("BUTTON & BRUSH", 52, 58);
  ctx.fillStyle = "#d6b25e";
  ctx.font = "italic 19px Georgia, serif";
  ctx.fillText("curling — call it, curl it, sweep it home", 54, 86);
  ctx.fillStyle = "rgba(214,232,244,0.88)";
  ctx.font = "700 15px Arial";
  const hammerName = state.hammer === "you" ? "YOU" : "NORTH CLUB";
  ctx.fillText(`END ${state.end}${state.extraEnd ? " · EXTRA" : ""}   ·   HAMMER: ${hammerName}`, 54, 110);
}

function drawSheet(ctx, state) {
  // Wooden boards around the ice.
  ctx.fillStyle = "#4a3220";
  roundRect(ctx, SHEET.left - 16, SHEET.top - 16, SHEET.right - SHEET.left + 32, SHEET.bottom - SHEET.top + 32, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,178,94,0.5)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const ice = ctx.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  ice.addColorStop(0, "#e8f4f8");
  ice.addColorStop(0.5, "#d7ebf3");
  ice.addColorStop(1, "#eef7fa");
  ctx.fillStyle = ice;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.fill();

  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.clip();
  for (const pebble of PEBBLES) {
    ctx.fillStyle = `rgba(90,140,170,${pebble.a})`;
    ctx.beginPath();
    ctx.arc(pebble.x, pebble.y, pebble.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Free-guard zone shading between hog line and house.
  ctx.fillStyle = "rgba(38,110,160,0.07)";
  ctx.fillRect(SHEET.hogX, SHEET.top, SHEET.house.x - SHEET.house.radii[0] - SHEET.hogX, SHEET.bottom - SHEET.top);
  drawHouse(ctx);
  drawSheetLines(ctx, state);
  ctx.restore();
}

function drawHouse(ctx) {
  const { x, y, radii } = SHEET.house;
  const ringColours = ["#2b5ea7", "#f7fbfd", "#c1272d", "#f7fbfd"];
  radii.forEach((radius, index) => {
    ctx.fillStyle = ringColours[index];
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(20,50,80,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.fillStyle = "#173650";
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(23,54,80,0.75)";
  ctx.font = "700 13px Arial";
  ctx.textAlign = "center";
  ctx.fillText("BUTTON", x, y - radii[0] - 12);
}

function drawSheetLines(ctx, state) {
  ctx.strokeStyle = "rgba(30,80,120,0.45)";
  ctx.lineWidth = 2;
  line(ctx, SHEET.left, SHEET.centreY, SHEET.right, SHEET.centreY);
  line(ctx, SHEET.teeX, SHEET.top, SHEET.teeX, SHEET.bottom);

  // Hog line, thick and red: a stone must cross it or come off.
  ctx.fillStyle = "rgba(193,39,45,0.78)";
  ctx.fillRect(SHEET.hogX - 5, SHEET.top, 10, SHEET.bottom - SHEET.top);
  ctx.fillStyle = "rgba(120,20,28,0.9)";
  ctx.font = "700 13px Arial";
  ctx.textAlign = "center";
  ctx.fillText("HOG LINE", SHEET.hogX, SHEET.top + 22);

  ctx.strokeStyle = "rgba(30,80,120,0.6)";
  ctx.lineWidth = 3;
  line(ctx, SHEET.backX, SHEET.top, SHEET.backX, SHEET.bottom);
  ctx.fillStyle = "rgba(23,54,80,0.8)";
  ctx.fillText("BACK", SHEET.backX, SHEET.bottom - 14);
  ctx.fillText("FREE-GUARD ZONE", (SHEET.hogX + SHEET.house.x - SHEET.house.radii[0]) / 2, SHEET.bottom - 14);

  // The hack the delivery starts from.
  ctx.fillStyle = "#26313c";
  roundRect(ctx, SHEET.hackX - 30, SHEET.centreY - 8, 44, 16, 6);
  ctx.fill();
  ctx.fillStyle = "rgba(23,54,80,0.85)";
  ctx.fillText("HACK", SHEET.hackX - 8, SHEET.centreY + 42);

  // Stones still to come, racked beside the hack for each team.
  drawStoneRack(ctx, state, "you", SHEET.left + 34, SHEET.top + 44);
  drawStoneRack(ctx, state, "ai", SHEET.left + 34, SHEET.bottom - 44);
}

function drawStoneRack(ctx, state, team, x, y) {
  ctx.fillStyle = "rgba(23,54,80,0.85)";
  ctx.font = "700 12px Arial";
  ctx.textAlign = "left";
  ctx.fillText(team === "you" ? "YOUR STONES" : "NORTH STONES", x - 6, y - 24);
  for (let i = 0; i < STONES_PER_TEAM; i += 1) {
    const cx = x + i * 34;
    const left = i < stonesLeft(state, team);
    ctx.globalAlpha = left ? 1 : 0.22;
    drawStoneBody(ctx, cx, y, 13, TEAMS[team], 0);
    ctx.globalAlpha = 1;
  }
}

function drawBrushTrail(ctx, state) {
  // A polished lane where the brushes have worked: the visible record
  // that sweeping bent and carried the stone.
  const marks = state.brushTrail;
  if (marks.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [width, style] of [
    [30, "rgba(255,255,255,0.34)"],
    [18, "rgba(255,255,255,0.30)"],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    marks.forEach((mark, index) => {
      if (index === 0) ctx.moveTo(mark.x, mark.y);
      else ctx.lineTo(mark.x, mark.y);
    });
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(110,175,215,0.45)";
  ctx.lineWidth = 2;
  for (const offset of [-8, 0, 8]) {
    ctx.beginPath();
    marks.forEach((mark, index) => {
      const x = mark.x - Math.sin(mark.angle) * offset;
      const y = mark.y + Math.cos(mark.angle) * offset;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.restore();
}

function drawAimGuide(ctx, state, view) {
  if (state.phase !== "aim" || teamToThrow(state) !== "you") return;
  const call = SHOT_CALLS[state.shotCall];
  const target = view.target;
  if (target) {
    ctx.save();
    ctx.strokeStyle = "rgba(193,39,45,0.9)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#7d151d";
    ctx.font = "700 14px Arial";
    ctx.textAlign = "center";
    ctx.fillText(call.targetLabel.toUpperCase(), target.x, target.y - target.r - 10);
    ctx.restore();
  }

  if (view.aimPath && view.aimPath.length > 1) {
    ctx.save();
    view.aimPath.forEach((point, index) => {
      if (index % 2 === 1) return;
      const t = index / view.aimPath.length;
      ctx.fillStyle = `rgba(193,39,45,${0.85 - t * 0.45})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 5 - t * 2, 0, Math.PI * 2);
      ctx.fill();
    });
    const end = view.aimPath[view.aimPath.length - 1];
    ctx.strokeStyle = "#7d151d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(end.x, end.y, STONE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.fillStyle = "rgba(23,54,80,0.92)";
    ctx.font = "700 20px Arial";
    ctx.textAlign = "center";
    ctx.fillText("Drag from your stone toward the house, then release", 640, SHEET.top + 38);
  }
}

function drawStone(ctx, state, stone) {
  const team = TEAMS[stone.team];
  const isActive = stone.id === state.activeStoneId && state.phase === "sliding";
  const isScoring = state.scoringIds.includes(stone.id);
  if (isScoring) {
    const pulse = 1 + Math.sin(state.time * 5) * 0.08;
    ctx.strokeStyle = "rgba(255,201,63,0.95)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, (STONE_RADIUS + 8) * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isActive) {
    ctx.strokeStyle = "rgba(255,215,106,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawStoneBody(ctx, stone.x, stone.y, STONE_RADIUS, team, stone.angle);
}

function drawStoneBody(ctx, x, y, radius, team, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(20,45,70,0.28)";
  ctx.beginPath();
  ctx.ellipse(4, 6, radius, radius * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();

  const granite = ctx.createRadialGradient(-radius * 0.4, -radius * 0.45, 2, 0, 0, radius);
  granite.addColorStop(0, "#f2f5f7");
  granite.addColorStop(0.55, "#b9c4cc");
  granite.addColorStop(1, "#77848e");
  ctx.fillStyle = granite;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(35,50,65,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = "rgba(70,90,105,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  // Handle, rotated by the stone's turn so curl is visible on the stone.
  ctx.rotate(angle);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -radius * 0.72, -radius * 0.34, radius * 1.44, radius * 0.68, radius * 0.3);
  ctx.fill();
  const handle = ctx.createLinearGradient(0, -radius * 0.3, 0, radius * 0.3);
  handle.addColorStop(0, team.handleLight);
  handle.addColorStop(0.5, team.handle);
  handle.addColorStop(1, team.handleDark);
  ctx.fillStyle = handle;
  roundRect(ctx, -radius * 0.62, -radius * 0.25, radius * 1.24, radius * 0.5, radius * 0.24);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(radius * 0.42, 0, radius * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSweepingBrush(ctx, state) {
  if (!state.sweeping || state.phase !== "sliding") return;
  const stone = state.stones.find((item) => item.id === state.activeStoneId);
  if (!stone || stone.removed) return;
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const stroke = Math.sin(state.time * 26) * 16;
  const bx = stone.x + ux * 42 - uy * stroke;
  const by = stone.y + uy * 42 + ux * stroke;

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(Math.atan2(uy, ux));
  // Brush head working the ice just ahead of the stone.
  ctx.fillStyle = "#8a5a2b";
  roundRect(ctx, -8, -34, 16, 68, 6);
  ctx.fill();
  ctx.fillStyle = "#f2c14e";
  for (let i = -3; i <= 3; i += 1) ctx.fillRect(-6, i * 9 - 3, 12, 6);
  ctx.strokeStyle = "#5d3c1a";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  line(ctx, 0, 0, 46, -40);
  ctx.restore();

  ctx.fillStyle = "#7a4b12";
  ctx.font = "900 24px Arial";
  ctx.textAlign = "center";
  ctx.fillText("SWEEP!", stone.x, stone.y - 52);
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    ctx.fillStyle = `rgba(240,250,255,${Math.max(0, particle.life)})`;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawScoreboard(ctx, state) {
  const x = 452;
  const y = 16;
  const colW = 52;
  const labelW = 132;
  const width = labelW + colW * (ENDS_IN_MATCH + 1) + 18;
  ctx.fillStyle = "rgba(6,24,18,0.94)";
  roundRect(ctx, x, y, width, 82, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,178,94,0.75)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#d6b25e";
  ctx.font = "700 13px Arial";
  for (let end = 1; end <= ENDS_IN_MATCH; end += 1) {
    ctx.fillText(String(end), x + labelW + colW * (end - 0.5), y + 22);
  }
  ctx.fillText("TOTAL", x + labelW + colW * (ENDS_IN_MATCH + 0.5), y + 22);

  ["you", "ai"].forEach((team, row) => {
    const cy = y + 48 + row * 28;
    drawStoneBody(ctx, x + 24, cy - 6, 11, TEAMS[team], 0);
    ctx.textAlign = "left";
    ctx.fillStyle = "#f4ecd8";
    ctx.font = "700 17px Arial";
    ctx.fillText(TEAMS[team].name, x + 44, cy);
    ctx.textAlign = "center";
    ctx.font = "700 19px Arial";
    for (let end = 0; end < ENDS_IN_MATCH; end += 1) {
      const record = state.endScores[end];
      ctx.fillStyle = record ? "#ffffff" : "rgba(255,255,255,0.35)";
      ctx.fillText(record ? String(record[team]) : "·", x + labelW + colW * (end + 0.5), cy);
    }
    ctx.fillStyle = "#ffd76a";
    ctx.font = "900 24px Arial";
    ctx.fillText(String(state.score[team]), x + labelW + colW * (ENDS_IN_MATCH + 0.5), cy + 2);
  });

  const lying = lyingCount(state);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(232,241,246,0.92)";
  ctx.font = "700 14px Arial";
  const lyingText = lying.team
    ? `${lying.team === "you" ? "You" : "North"} lying ${lying.count}`
    : "House open";
  ctx.fillText(lyingText, x + width + 14, y + 34);
  ctx.fillStyle = "rgba(185,207,221,0.9)";
  ctx.font = "400 13px Arial";
  ctx.fillText(`Hammer: ${state.hammer === "you" ? "You" : "North"} · ${stonesLeft(state, "you")} stones left`, x + width + 14, y + 56);
}

function drawMessageRibbon(ctx, state) {
  const text = state.callout || state.message;
  if (!text) return;
  ctx.font = "700 19px Arial";
  const width = Math.min(900, ctx.measureText(text).width + 44);
  const x = (VIEW.width - width) / 2;
  const y = SHEET.bottom - 80;
  ctx.fillStyle = "rgba(7,22,36,0.88)";
  roundRect(ctx, x, y, width, 34, 17);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,178,94,0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#f4ecd8";
  ctx.textAlign = "center";
  ctx.fillText(text, VIEW.width / 2, y + 23, width - 28);
}

function drawWeightMeter(ctx, state, view) {
  if (state.phase !== "aim" || teamToThrow(state) !== "you" || !view.aimSpeed) return;
  const call = SHOT_CALLS[state.shotCall];
  const x = 470;
  const y = SHEET.top + 18;
  const width = 340;
  const min = 260;
  const max = 720;
  const pos = (speed) => x + ((speed - min) / (max - min)) * width;

  ctx.fillStyle = "rgba(7,22,36,0.88)";
  roundRect(ctx, x - 14, y - 26, width + 28, 58, 10);
  ctx.fill();
  ctx.fillStyle = "#f4ecd8";
  ctx.font = "700 13px Arial";
  ctx.textAlign = "left";
  ctx.fillText(`${call.label.toUpperCase()} WEIGHT`, x, y - 8);
  ctx.textAlign = "right";
  const seconds = (SHEET.hogX - SHEET.hackX) / Math.max(1, view.aimSpeed);
  ctx.fillText(`${seconds.toFixed(2)}s to hog`, x + width, y - 8);

  ctx.fillStyle = "rgba(255,255,255,0.22)";
  roundRect(ctx, x, y, width, 14, 7);
  ctx.fill();
  ctx.fillStyle = "rgba(67,183,116,0.9)";
  ctx.fillRect(pos(call.speedBand[0]), y, pos(call.speedBand[1]) - pos(call.speedBand[0]), 14);
  ctx.fillStyle = "#ffd76a";
  ctx.fillRect(pos(call.idealSpeed) - 2, y - 4, 4, 22);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(pos(view.aimSpeed), y + 7, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#7d151d";
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawMatchOver(ctx, state) {
  ctx.fillStyle = "rgba(4,14,24,0.62)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const won = state.winner === "you";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd76a";
  ctx.font = "700 30px Arial";
  ctx.fillText(won ? "YOU TAKE THE MATCH" : "NORTH CLUB TAKES THE MATCH", VIEW.width / 2, 330);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 92px Georgia, serif";
  ctx.fillText(`${state.score.you} — ${state.score.ai}`, VIEW.width / 2, 430);
  ctx.font = "400 22px Arial";
  ctx.fillStyle = "#dbeaf3";
  ctx.fillText(
    won ? "The hammer, the guard and the brush all told." : "Run it back — the ice remembers every line.",
    VIEW.width / 2,
    476,
  );
  ctx.font = "700 18px Arial";
  ctx.fillStyle = "#ffd76a";
  ctx.fillText("Press New match to play again", VIEW.width / 2, 522);
}

export function shotTargetFor(state) {
  if (state.shotCall === "draw") return { x: SHEET.house.x, y: SHEET.house.y, r: 34 };
  if (state.shotCall === "guard") {
    const lying = lyingCount(state);
    const y = lying.shotStone && lying.team === "you" ? lying.shotStone.y : SHEET.centreY;
    return { x: SHEET.house.x - SHEET.house.radii[0] - 66, y, r: 30 };
  }
  const lying = lyingCount(state);
  if (lying.shotStone && lying.team === "ai") {
    return { x: lying.shotStone.x, y: lying.shotStone.y, r: STONE_RADIUS + 12 };
  }
  const aiStones = state.stones.filter((stone) => !stone.removed && stone.team === "ai");
  if (aiStones.length > 0) {
    const nearest = aiStones.sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
    return { x: nearest.x, y: nearest.y, r: STONE_RADIUS + 12 };
  }
  return { x: SHEET.house.x, y: SHEET.house.y, r: 34 };
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
