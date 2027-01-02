// Keep the scorecard independent of the portfolio layout and reuse its CSP nonce.
export function GET(request: Request) {
  const nonce = request.headers.get('x-nonce') ?? ''
  if (!/^[A-Za-z0-9+/=]+$/.test(nonce)) {
    return new Response('Reload the scorecard to continue.', { status: 503 })
  }
  return new Response(`<!doctype html>
<html lang="en-ZA">
<meta charset="utf-8">
<script nonce="${nonce}">
  // Discard legacy auth redirects before any assets or app scripts run.
  (() => {
    function clearAuthRedirect() {
      const url = new URL(location.href)
      const fragment = new URLSearchParams(url.hash.slice(1))
      const keys = ['access_token', 'refresh_token', 'provider_token', 'provider_refresh_token', 'token_hash', 'token', 'code']
      if (!keys.some(key => fragment.has(key) || url.searchParams.has(key))) return
      history.replaceState(history.state, '', url.pathname)
    }
    clearAuthRedirect()
    addEventListener('hashchange', clearAuthRedirect)
    addEventListener('pageshow', clearAuthRedirect)
  })()
</script>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b0d10">
<link rel="manifest" href="/golf/fairway.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="/golf/icon-180.png">
<link rel="icon" type="image/png" href="/golf/icon-192.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Fairway">
<title>Fairway · Golf scorecard & planner</title>
<link rel="stylesheet" href="/golf/fairway.css">
<header><small id="identity" hidden></small><button id="brand" data-a="home">Fairway</button><a href="/showcase" target="_top">Build Lab</a></header>
<main style="outline:none" tabindex="-1"></main>
<div id="announcement" class="sr" role="status" aria-atomic="true"></div>
<footer role="status">Saved in this browser only</footer>
<script nonce="${nonce}" src="/golf/distance.js"></script>
<script nonce="${nonce}" src="/golf/profile.js"></script>
<script nonce="${nonce}" src="/golf/outing.js"></script>
<script nonce="${nonce}" src="/golf/planner.js"></script>
<script nonce="${nonce}" src="/golf/card-image.js"></script>
<script nonce="${nonce}" src="/golf/app.js"></script>
</html>
`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'private, no-store',
    },
  })
}
