// Sheet geometry and match shape for Button & Brush.
// The sheet runs left to right: hack, hog line, free-guard zone, house.
// All distances are canvas pixels in the fixed 1280 x 800 logical rink.

export const VIEW = { width: 1280, height: 800 };

export const SHEET = {
  left: 64,
  right: 1216,
  top: 132,
  bottom: 668,
  centreY: 400,
  hackX: 168,
  hogX: 438,
  teeX: 1008,
  backX: 1162,
  house: { x: 1008, y: 400, radii: [152, 102, 56, 20] },
};

export const STONE_RADIUS = 17;
export const STONES_PER_TEAM = 6;
export const ENDS_IN_MATCH = 4;

export const TEAMS = {
  you: {
    id: "you",
    name: "You",
    club: "Crimson",
    handle: "#c1272d",
    handleDark: "#7d151d",
    handleLight: "#ef6a5e",
  },
  ai: {
    id: "ai",
    name: "North Club",
    club: "North",
    handle: "#167a7f",
    handleDark: "#0b4a50",
    handleLight: "#43b7b4",
  },
};

export const SHOT_CALLS = {
  draw: {
    id: "draw",
    label: "Draw",
    targetLabel: "button",
    idealSpeed: 392,
    speedBand: [356, 428],
    note: "Draw weight: let it curl in and settle in the house.",
  },
  takeout: {
    id: "takeout",
    label: "Takeout",
    targetLabel: "shot stone",
    idealSpeed: 585,
    speedBand: [515, 665],
    note: "Takeout weight: hit it square and roll to safety.",
  },
  guard: {
    id: "guard",
    label: "Guard",
    targetLabel: "guard line",
    idealSpeed: 332,
    speedBand: [302, 362],
    note: "Guard weight: stop in front of the house, on the line.",
  },
};

export const PHYSICS = {
  // Ice friction as a steady deceleration. A draw thrown at 392 px/s
  // travels about 850 px, from the hack to the button, in roughly 4.3 s.
  friction: 90,
  // Sweeping warms and polishes the pebble: less friction, less curl.
  sweptFrictionFactor: 0.58,
  sweptCurlFactor: 0.3,
  // Lateral curl grows as the stone slows, the way a real stone bends
  // most in the last part of its run.
  curlAtRest: 17,
  curlAtSpeed: 4,
  curlSpeedScale: 620,
  restitution: 0.93,
  stopSpeed: 7,
};

export function otherTeam(teamId) {
  return teamId === "you" ? "ai" : "you";
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.house.x, stone.y - SHEET.house.y);
}

export function isInHouse(stone) {
  return distanceToButton(stone) <= SHEET.house.radii[0] + STONE_RADIUS;
}

export function isGuardStone(stone) {
  return stone.x > SHEET.hogX && stone.x < SHEET.house.x - SHEET.house.radii[0]
    && Math.abs(stone.y - SHEET.centreY) < 190;
}
