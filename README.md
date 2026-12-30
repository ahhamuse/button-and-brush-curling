# button-and-brush-curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/ahhamuse/button-and-brush-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/ahhamuse/button-and-brush-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Button & Brush** — a four-end curling match against North Club. Call a
draw, takeout or guard, choose your turn, drag from the stone to set line
and weight, then sweep it home: brushing visibly holds the line straighter
and carries the stone farther, leaving a polished trail on the ice. The
hammer throws last, scoring an end hands the hammer over, early guards
are protected by the free-guard rule, and North Club's skip plans real
throws through the same physics before it plays them.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Headless checks for the physics, scoring, hammer order, free-guard rule
and AI planning:

```sh
node test.mjs
```

Hand the entry in (copies `game/` and `screenshots/` to the output folder
and writes the judge's dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

- **1 / 2 / 3** or the buttons: call a **draw**, **takeout** or **guard**.
  The weight meter shades the band that shot wants.
- **Q / E**: in-turn or out-turn — the dotted line previews the curl.
- **Drag from the stone** toward the house and release to deliver.
- **Hold Space** (or the sweep button, or hold the mouse) while your
  stone slides to sweep. Sweeping bends the line less and adds distance,
  so timing it is a real decision.
- Six stones a side, four ends, extra end if tied. Closest stone scores,
  and every stone of yours closer than their best counts.

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
