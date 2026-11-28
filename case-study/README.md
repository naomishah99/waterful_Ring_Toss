# Case study captures

Screenshots and short videos of the game at each stage, for a design case study.

- `captures/step-NN-…/`: one folder per step (or per before/after change)
  - `01-start.png` … `08-rings-on-pegs.png`: the same moments every time, at iPhone 14 size (390×844, 2× pixels)
  - `play.mp4`: the same scripted play-through as a video
  - `info.json`: which commit it shows and when it was captured
- `timeline.png`: Steps 1–9 side by side (the "left jet" moment from each)

## Making new captures

```bash
npm run capture -- --label step-09-after-ring-changes
```

Captures the game as it is in the project folder right now.

```bash
npm run capture -- --ref ad4c7d7 --label step-09
```

Captures any earlier commit.

```bash
npm run capture -- --history
```

Re-captures every "Step N:" commit.

The script plays the same round every time: start, pump the left jet, pump the right jet, tilt right, shake, then finish the round. Tilt and shake are simulated with the keyboard, so real-phone moments (tilting in your hand, shaking) are best recorded with the phone's own screen recording.
