// Fairway Labs: an isolated swing analysis prototype. Served as plain HTML like the
// scorecard. It has no inline scripts, so src/proxy.ts gives it a same-origin policy.
const page = `<!doctype html>
<html lang="en-ZA">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b0d10">
<meta name="robots" content="noindex">
<link rel="manifest" href="/golf/fairway.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="/golf/icon-180.png">
<link rel="icon" type="image/png" href="/golf/icon-192.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Fairway">
<title>Swing Labs · Fairway</title>
<link rel="stylesheet" href="/golf/fairway.css">
<link rel="stylesheet" href="/golf/labs/labs.css">
<body data-stage="start">
<div id="say" class="sr" role="status" aria-atomic="true"></div>

<main id="start">
  <a class="back" href="/golf">Fairway</a>
  <h1>Swing Labs</h1>
  <p>Record a swing and see how your body moves. Video stays on this phone.</p>
  <h2>Where is the phone?</h2>
  <div class="views">
    <button data-view="face-on"><b>Face-on</b><small>Facing your chest</small></button>
    <button data-view="down-the-line"><b>Down the line</b><small>Behind your hands, looking at the target</small></button>
  </div>
  <p id="startError" class="notice" role="alert" hidden></p>
  <p class="quiet">Experimental. Body positions are estimates from a computer vision model, not measurements from sensors.</p>
</main>

<section id="camera" aria-label="Camera">
  <div id="frame">
  <video id="preview" autoplay muted playsinline></video>
  <svg id="guide" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path d="M12 10H88M12 88H88M50 10V88" vector-effect="non-scaling-stroke"/>
  </svg>
  <span class="mark head" aria-hidden="true">Head and hands stay below this line</span>
  <span class="mark feet" aria-hidden="true">Feet above this line</span>
  </div>
  <div class="bar top">
    <button id="leave">Close</button>
    <span id="delivered">Starting camera</span>
    <button id="openSettings">Settings</button>
  </div>
  <p id="tip"></p>
  <p id="count" aria-hidden="true" hidden></p>
  <div class="bar bottom">
    <label class="file">Open video<input id="file" class="sr" type="file" accept="video/*"></label>
    <button id="shutter" aria-label="Start recording"><i></i></button>
    <span id="level" role="status"></span>
  </div>
</section>

<main id="clip">
  <div class="clipbar">
    <button id="retake">Retake</button>
    <b id="clipTitle">Your swing</b>
    <button id="export" hidden>Export</button>
  </div>
  <div id="screen">
    <video id="playback" muted playsinline preload="auto"></video>
    <canvas id="overlay" aria-hidden="true"></canvas>
  </div>
  <div id="transport">
    <input id="scrub" type="range" min="0" max="1" step="any" value="0" aria-label="Position in the video">
    <div class="keys">
      <button id="prev" aria-label="Previous frame">−1</button>
      <button id="play">Play</button>
      <button id="next" aria-label="Next frame">+1</button>
      <select id="rate" aria-label="Playback speed">
        <option value="1">1×</option><option value="0.5">½×</option><option value="0.25" selected>¼×</option><option value="0.125">⅛×</option>
      </select>
    </div>
    <p id="where"></p>
  </div>

  <section id="before">
    <p id="captured"></p>
    <h2>Keep only the swing</h2>
    <p class="quiet">Less video is quicker to analyse. Leave a second of stillness before you start.</p>
    <label>Start <output id="fromOut"></output><input id="from" type="range" min="0" max="1" step="any" value="0"></label>
    <label>End <output id="toOut"></output><input id="to" type="range" min="0" max="1" step="any" value="1"></label>
    <button id="analyse" class="primary">Analyse swing</button>
    <div id="working" hidden>
      <p id="workingText" role="status">Preparing</p>
      <progress id="progress" max="1"></progress>
      <button id="cancel" class="wide">Cancel</button>
    </div>
    <p id="clipError" class="notice" role="alert" hidden></p>
  </section>

  <section id="after" hidden>
    <ul id="warnings" class="notice"></ul>
    <h2>Swing positions</h2>
    <div id="phases"></div>
    <div id="phaseCard" class="panel"></div>
    <h2>Timing</h2>
    <div id="timing"></div>
    <h2>At this frame</h2>
    <div id="metrics"></div>
    <details><summary>Overlay</summary>
      <label class="check"><input type="checkbox" data-show="skeleton" checked>Skeleton</label>
      <label class="check"><input type="checkbox" data-show="joints" checked>Joints</label>
      <label class="check"><input type="checkbox" data-show="trails" checked>Hand paths</label>
      <label class="check"><input type="checkbox" data-show="guides" checked>Address lines</label>
      <label class="check"><input type="checkbox" data-show="raw">Raw positions, before smoothing</label>
      <p class="quiet">Solid ivory is where the model is confident. Dashed gold is less certain. Hidden joints are not drawn.</p>
    </details>
    <details id="diagnostics"><summary>Diagnostics</summary><div id="diagBody"></div></details>
  </section>
  <details id="setup"><summary>View and golfer</summary>
    <label>Camera view<select id="viewSelect"><option value="face-on">Face-on</option><option value="down-the-line">Down the line</option></select></label>
    <label>Golfer<select id="handSelect"><option value="right">Right-handed</option><option value="left">Left-handed</option></select></label>
    <label class="check"><input id="mirrored" type="checkbox">This video is mirrored</label>
  </details>
</main>

<dialog id="settings" aria-labelledby="settingsTitle">
  <h2 id="settingsTitle">Settings</h2>
  <label>Golfer<select id="hand"><option value="right">Right-handed</option><option value="left">Left-handed</option></select></label>
  <label>Countdown<select id="countdown"><option value="3">3 seconds</option><option value="5">5 seconds</option><option value="10">10 seconds</option><option value="15">15 seconds</option></select></label>
  <label>Stop recording<select id="stopAfter"><option value="0">When I tap stop</option><option value="5">After 5 seconds</option><option value="8">After 8 seconds</option><option value="12">After 12 seconds</option></select></label>
  <label>Camera priority<select id="priority"><option value="rate">Frame rate</option><option value="detail">Detail</option></select></label>
  <label>Camera<select id="device"></select></label>
  <label>Pose model<select id="model"><option value="full">Full</option><option value="lite">Lite, faster</option></select></label>
  <label>Processor<select id="delegate"><option value="GPU">Graphics, if it works</option><option value="CPU">Main processor</option></select></label>
  <button id="levelButton" class="wide">Check phone is level</button>
  <h3>What this camera offers</h3>
  <p id="offers" class="quiet"></p>
  <button id="closeSettings" class="primary">Done</button>
</dialog>
<script type="module" src="/golf/labs/main.js"></script>
</html>
`

export function GET() {
  return new Response(page, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'private, no-store',
    },
  })
}
