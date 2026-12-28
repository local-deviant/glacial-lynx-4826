# glacial-lynx-4826

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/local-deviant/glacial-lynx-4826/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/local-deviant/glacial-lynx-4826/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**FROSTLINE — Aurora Curling Club.** A complete curling game in the browser:
eight stones each over 4, 6 or 8 ends, hammer and steals, hog line and the
free guard zone. Stones curl as they slow, sweeping holds the line and adds
run, and the Ember skip AI simulates draws, guards, take-outs and
hit-and-rolls on the same physics engine before it throws. Play against the
AI at three strengths or share the sheet with a friend. Original art, names
and synthesised WebAudio sound; no assets, no network requests.

Controls: mouse aims the skip's broom, wheel or ↑/↓ sets weight, A/D sets
the turn, click or Enter delivers, hold mouse or Space to sweep.
1/2/3 call a draw, guard or take-out; P pause, H help, M mute.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand-in check (writes game/, screenshots/ and dossier.json):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node tests/logic.test.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=njrtxptt&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
