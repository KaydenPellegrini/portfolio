# Fairway Labs · swing analysis prototype

`/golf/labs` records a golf swing on a phone, finds the body in every frame and works out what one camera can honestly support. It is a Phase 1 experiment. There is no ball or club tracking, coaching, grading, storage or upload.

## How it fits together

| File | Job |
|---|---|
| `src/app/golf/labs/route.ts` | The page, as plain HTML like the scorecard |
| `public/golf/labs/main.js` | Interface and workflow |
| `public/golf/labs/camera.js` | Camera, recording, countdown sounds, level |
| `public/golf/labs/worker.js` | Frame decoding and the pose model, off the main thread |
| `public/golf/labs/mp4.js` | Reads frame timestamps, codec setup and rotation from MP4 and MOV |
| `public/golf/labs/sampler.js` | Slower fallback that seeks through the clip |
| `public/golf/labs/analysis.js` | Builds a session from landmarks, plus warnings and export. No page access |
| `public/golf/labs/player.js` | Playback and overlay |
| `public/golf/labs/maths/` | Geometry, landmarks, filter, metrics, phases. Pure functions |
| `scripts/labs/` | Tests, the library copy step and an independent recalculation |

Later work has clear places to attach. A club or ball tracker would add its own tracks beside `raw` and `processed`, and fill P2, P6, P7 and P8 through the same `marks` structure manual entries use.

**Pose library.** `@mediapipe/tasks-vision` is pinned in `package.json` and copied to `public/golf/labs/vendor` before each dev run or build. Update the version in `worker.js` at the same time; the copy step fails if they differ. The Full and Lite models (Apache 2.0) are in `public/golf/labs/models`. First use downloads about 23 MB before compression, then the browser keeps it.

**Privacy.** Video and results stay in memory on the device. The library's own privacy notice says it reports usage to Google. Labs answers such calls locally, and the page policy (`connect-src 'self'`) blocks them as well. The browser checks fail if any request leaves the site.

**Policy.** `src/proxy.ts` allows the camera, WebAssembly and local video on `/golf/labs` only. Every other page keeps its policy.

## From video to numbers

1. **Decode.** WebCodecs decodes each stored frame. Times come from the file, not from an assumed frame rate. If that fails, the clip is read by seeking and results are labelled.
2. **Landmarks.** The model runs in `IMAGE` mode, so each frame is judged on its own. `VIDEO` mode smooths inside the library: in a test it moved address 66 ms later, so its output is not raw data. The export keeps the untouched output.
3. **Pixels.** Normalised x and y are multiplied by width and height before any angle. x and y are divided by different lengths, so angles taken from normalised values are wrong.
4. **Mirrored video.** x is flipped and left and right are swapped back.
5. **Smoothing.** For frame *i*, fit `a + b·d + c·d²` to its neighbours, where `d` is the time from *i*, with tricube weights `(1 − |d/h|³)³`, and keep `a`. The half window `h` is 2.6 frame intervals, at least 45 ms. It adds no lag, copes with uneven intervals and keeps constant acceleration exactly. Gaps are never filled. A frame with fewer than four usable neighbours stays empty.

   On a synthetic 250 ms downswing the worst smoothing error was 1.6% of arm length at 30 fps and 0.1% at 60 fps.

A landmark is used when its visibility is at least 0.5 and it is inside the picture. From 0.8 the model is called confident. Visibility is the model's own opinion. It is not a calibrated probability, and a confident landmark can be wrong.

## What each number is

- **Observed:** frame times. Nothing about the body is directly observed, because every landmark is a model estimate.
- **Projected:** 2D angles and lengths in the picture. Depth is dropped before they are calculated.
- **Inferred:** uses the model's guess at depth. Never a verified measurement.
- **Unavailable:** not shown as a number, with the reason.

T is the median torso length in pixels, mid-hips to mid-shoulders. "Target side" is image right for a right-handed golfer face-on. Down the line, image right is the ball side. Both flip for left-handers.

| Measurement | Calculation | View | Main limits |
|---|---|---|---|
| Spine inclination | `atan2(dx, up)` from mid-hips to mid-shoulders | Both: side bend face-on, forward bend down the line | A straight line between hips and shoulders, not spinal curve. Phone tilt adds directly |
| Knee flexion, 2D | `180° − angle(hip, knee, ankle)`, angle by `atan2(length of u×v, u·v)` | Down the line | Face-on, the knee bends towards the camera. The lead leg is usually hidden |
| Elbow flexion, 2D | Same, shoulder, elbow, wrist | Both | Right only when the arm lies flat to the picture. Withheld when either section is under 0.35 T |
| Shoulder and hip tilt | Elevation of the line between the two joints | Face-on | Withheld when the line is under 0.2 T, as it then points at the camera |
| Head movement | Ear midpoint minus its address position, ÷ T | Both | Both ears must be visible. The torso ruler changes with distance from the camera |
| Pelvis movement | Mid-hips minus address position, ÷ T | Both | Hip landmarks shift as the hips turn |
| Shoulder and hip width | Horizontal gap ÷ T | Face-on | Narrows with turn. No direction, and little change in the first 20° |
| Knee and elbow flexion, 3D | Same angle from world landmarks | Both | Model depth |
| Shoulder and hip turn, 3D | Change in `atan2(dz, dx)` since address | Both | Model depth. Size only |
| Hand paths | Smoothed wrist positions | Both | Lines break at missing frames |
| Backswing, downswing, swing | Differences between marked frame times | Both | Depends on the marked frames |
| Tempo | `(P4 − P1) / (P7 − P4)` | Both | Needs P7, which is always set by hand |

No distance is given in centimetres, because nothing in the picture has a known size.

**Timing bounds.** Each marked frame may be one interval out. Duration errors are added. Tempo bounds move P4 in both parts at once: low is `(B − e1 − e4) / (D + e4 + e7)`, high is `(B + e1 + e4) / (D − e4 − e7)`. A true 3 to 1 tempo at 60 fps reads as 2.6 to 3.6 at worst, so small tempo differences between swings mean nothing.

**Scatter while standing still** is the spread of raw values about a straight line in the 400 ms before address. It shows repeatability, not accuracy.

## Swing positions

| Position | Source |
|---|---|
| P1 Address | Last frame with hands slower than 0.25 T a second before the backswing |
| P3, P5, P9 | Lead wrist level with lead shoulder. Heights survive projection from a level camera, so this works from both views |
| P4 Top | Highest hands before their fastest movement. The club may still be moving |
| P10 Finish | Hands slower than 0.6 T a second for 150 ms after the follow-through |
| P2, P6, P7, P8 | By hand only. They need the club or ball |

These are suggestions and every one can be changed. If the hands are hidden around the top, nothing is proposed. "Go to lowest hands" for P7 only helps you find the area. It is not impact.

## What has been tested

**Tested on Windows, desktop Chrome**
- `npm run test:labs`: angles, normalisation, mirrored and left-handed views, rotation, missing and low-confidence landmarks, uneven intervals, filtering, phases, timing bounds, and the MP4 reader against ffprobe.
- `npm run check:labs`: type checks.
- `scripts/labs/browser`: records from a fake camera, analyses, steps frames, sets positions and exports. Runs with exact decoding, seeking, graphics and main processor.
- `scripts/labs/recompute.py`: recalculates an export with separate code. It has already caught one real fault, depth leaking into the 2D angles.

**Tested on a drawn figure only.** A 3D mannequin with known joints, 60 fps, no blur, Full model on graphics:

| | Usual error | 95th percentile |
|---|---|---|
| Hip and knee position | 3 to 7% of torso | 5 to 12% |
| Shoulder and wrist position | 6 to 14% | 8 to 26% |
| Elbow position | 5 to 12% | 17 to 39% |
| Spine inclination | 0 to 2° | 2 to 5° |
| Trail knee, down the line | 3° | 7° |
| Lead elbow, face-on | 2° | 26° |
| Trail elbow, face-on | 7° | 65° |
| Trail elbow, down the line | 20° | 23° |

This shows the chain works and where it is weak. It is not evidence of accuracy on people. Treat elbow angles during the fast part of the swing as unreliable.

**Not tested: anything on an iPhone.** Use `docs/fairway-labs-iphone.md`.

**Theoretical.** Rates above 60 fps are requested if Safari reports them. Opening a slow motion clip from Photos may give 240 real frames a second, or iPhone may convert it first. Check the frame rate in Diagnostics.

## Running the checks

```
npm run test:labs
npm run check:labs
npm run build
npx next start -p 3105
node scripts/labs/browser/render.mjs <folder>
node scripts/labs/browser/check.mjs <folder>
python scripts/labs/recompute.py <export.json>
```

The browser checks need Chrome, ffmpeg and Python.
