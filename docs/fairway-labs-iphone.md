# Swing Labs · iPhone checklist

For an iPhone 12 Pro Max. Labs needs an https address, so test on a deployed preview. Note the iOS version first. Write down what happened, not only pass or fail.

## 1. Camera
- [ ] Safari asks for the camera. Refusing gives a clear message, and allowing it later works.
- [ ] The rear camera opens. Note the size and frame rate at the top of the screen.
- [ ] Try both camera priorities. Note which frame rates you really get.
- [ ] Settings lists what the camera offers. Note whether anything above 60 fps appears.
- [ ] Repeat from the Home Screen app. Labs opens from Fairway and does not jump out to Safari.
- [ ] Portrait and landscape: the picture is the right way up and the guides line up.
- [ ] The countdown is loud enough at four metres. Check with the silent switch on and off.
- [ ] The level reads near zero against a spirit level, in portrait and landscape.
- [ ] Turning the phone while recording stops it with a warning.
- [ ] Closing Labs, locking the phone or taking a call turns off the green camera light.

## 2. Recording and decoding
Record 8 seconds in portrait, analyse, then open Diagnostics.
- [ ] Frame source says Exact decode. If it says Seeking, copy the warning.
- [ ] Frame rate from timestamps matches the rate at the top of the camera screen.
- [ ] Note frames stored, analysed and likely missing.
- [ ] Overlay sync error is under half a frame interval (8 ms at 60 fps).
- [ ] The skeleton sits on the body in portrait and in both landscape directions.
- [ ] +1 and −1 move exactly one frame. Film a running stopwatch to check.

## 3. Speed and memory
- [ ] Note the processor used, processing time and frames a second, for Full and Lite.
- [ ] If Processor says CPU, copy the warning.
- [ ] Analyse five clips in a row. No reload, crash or steady slowing.
- [ ] Note whether the phone gets hot.

## 4. Timing accuracy
- [ ] Film a stopwatch showing hundredths for 5 seconds. Two frames about 3 seconds apart should agree within one frame interval.
- [ ] Mark impact by eye on five swings, twice each. Note how often you pick the same frame.
- [ ] Record the same swing with a second phone at 240 fps. Compare backswing and downswing times with the ± shown.

## 5. Angle accuracy
- [ ] Film a door frame or plumb line. It should look parallel to the picture edge.
- [ ] Hold a known elbow bend flat to the camera, measured with a protractor or goniometer: 0°, 45°, 90°. Note the reading for each.
- [ ] Repeat with the arm turned 45° towards the camera. The 2D angle should be wrong or withheld. That is expected.
- [ ] Stand at address for 5 seconds, five times. Note how much spine and knee readings vary.
- [ ] Bend forward to a measured spine angle, down the line. Compare.

## 6. Real swings, face-on and down the line, five each
- [ ] Do the joints stay on the body through the downswing? Note where they come off.
- [ ] Do hidden joints disappear, not jump?
- [ ] How far is each suggested position from the frame you would choose?
- [ ] Compare indoors, bright sun and shade. More light means less blur.
- [ ] Compare loose and fitted clothing.

## 7. Export
- [ ] The video saves to Photos and has no overlay.
- [ ] The JSON saves to Files. On a computer, `python scripts/labs/recompute.py <file>` says All match.

## Is Phase 1 a success?
Decide these limits before looking at results. Suggested:
- Exact decoding on at least 9 of 10 clips, with under 2% of frames missing.
- P1 and P4 within two frames of your own choice on at least 8 of 10 face-on swings.
- Spine and trail knee within 5° of a measured static pose.
- Wrists usable in at least 80% of downswing frames at 60 fps.

If wrists fail and the body passes, limit Labs to address, top and finish until a higher frame rate is possible.
