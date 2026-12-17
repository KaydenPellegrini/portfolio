// Keep the scorecard independent of the portfolio layout and reuse its CSP nonce.
export function GET(request: Request) {
  const nonce = request.headers.get('x-nonce') ?? ''
  if (!/^[A-Za-z0-9+/=]+$/.test(nonce)) {
    return new Response('Reload the scorecard to continue.', { status: 503 })
  }
  return new Response(`<!doctype html>
<html lang="en-ZA">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#123e32">
<title>Fairway · Golf scorecard & planner</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f6f6ef;color:#123e32;font:16px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums}
header,main,footer{max-width:740px;padding:18px 20px;margin:auto}
header,.row,nav{display:flex;align-items:center;justify-content:space-between;gap:10px}
header{border-bottom:1px solid #ced9ce}
a,button{color:inherit;touch-action:manipulation}
button,select,input,textarea{background:white;border:1px solid #bccdc1;border-radius:12px;padding:11px 14px;font:inherit;color:inherit;min-height:48px;max-width:100%}
button{cursor:pointer;font-weight:600}
button:hover{border-color:#123e32}
button:active{transform:scale(.98)}
:focus-visible{outline:3px solid #508569;outline-offset:3px}
button:disabled{opacity:.45;cursor:default}
#brand,h1,h2,.amount{font:normal 42px/1.12 Georgia,serif;letter-spacing:-.035em;margin:8px 0 18px}
#brand{font-size:28px;margin:0;background:none;border:0;padding:0}
h2{font-size:26px;margin:24px 0 12px}
small,footer,header a{font-size:14px;color:#52685d}
small{display:block}
label{display:block;font-size:14px;font-weight:600;margin:14px 0}
label>input:not([type=checkbox]),select,textarea{display:block;width:100%;margin-top:6px;font-size:16px;font-weight:400}
input[type=checkbox]{width:21px;height:21px;min-height:0;accent-color:#123e32;vertical-align:middle}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.primary,[aria-pressed=true],.hero{background:#123e32;color:#fafbf2;border-color:#123e32}
.primary,.wide{width:100%;margin:9px 0;min-height:54px}
.hero{position:relative;isolation:isolate;border-radius:23px;overflow:hidden;padding:30px 24px 110px;margin:6px 0 16px}
.hero svg{position:absolute;bottom:0;right:0;z-index:-1;width:100%;height:100%}
.hero h1{font-size:clamp(40px,7vw,62px);max-width:70%}
.hero button{background:#e1efcf;color:#123e32;padding:14px 22px;border:0}
.eyebrow{text-transform:uppercase;font-size:12px;font-weight:700;letter-spacing:.13em}
.panel,.item{border:1px solid #d4ddd2;background:#fff;border-radius:18px;padding:18px;margin:10px 0;overflow-wrap:anywhere}
.item{text-align:left;width:100%;margin:5px 0}
.item small{font-weight:400;margin-top:4px}
.item:after{content:'↗';font-size:20px}
.link{background:none;border:0;text-decoration:underline;padding:4px}
.step button{font-size:22px;width:48px;height:48px;padding:0}
.step b{font-size:23px;min-width:30px;text-align:center}
.line{border-bottom:1px solid #dce4dc;padding:12px 0;overflow-wrap:anywhere}
.line>div:first-child{min-width:0}
nav button{flex:1;padding:10px 3px}
.amount{font-size:34px;margin:0}
footer{text-align:center}
@media(prefers-reduced-motion:no-preference){button{transition:transform .12s}}
@media(max-width:420px){main,header{padding:14px}.panel{padding:13px}.step{gap:5px}.hero{padding:24px 18px 110px}}
</style>
<header><button id="brand" data-a="home">⚐ Fairway</button><a href="/showcase" target="_top">Build Lab ↗</a></header>
<main style="outline:none" tabindex="-1"></main>
<footer role="status">Saved in this browser only</footer>
<script nonce="${nonce}" src="/golf/app.js"></script>
</html>
`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  })
}
