'use strict';
const main = document.querySelector('main'),
  key = 'fairway.v1';
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const money = (c) => 'R' + (c / 100).toFixed(2);
const venues = ['Huddle Park', 'Golf Village Gilloolys', 'Glendower Golf Club'];
const games = [
  'Mashie · 9 holes',
  'Golf · 9 holes',
  'Golf · 18 holes',
  'Driving range',
  'Putting practice',
  'Chipping practice',
];
const fresh = () => ({
  rounds: [],
  prices: {},
  plan: { venue: venues[0], game: 0, n: 4, weekend: false, riders: 0, cart: '', names: [] },
});
let db = fresh();
let storageOK = true;
function warning() {
  storageOK = false;
  document.querySelector('footer').textContent = 'Storage unavailable. Changes may be lost on reload.';
}
try {
  db = JSON.parse(localStorage.getItem(key)) || db;
} catch {
  warning();
}
function save() {
  if (profile.save(db)) return;
  try {
    localStorage.setItem(key, JSON.stringify(db));
  } catch {
    warning();
  }
}
let guest = db;
let p = db.plan;
let round, screen, setup;
const btn = (a, t, c = '') => `<button class="${c}" data-a="${a}">${t}</button>`;
const item = (a, t, s) => btn(a, `<div>${esc(t)}<small>${esc(s)}</small></div>`, 'item row');
function show(html, move = true) {
  document.querySelector('.glide')?.remove();
  byId('announcement').textContent = '';
  const focus = document.activeElement?.dataset.a;
  main.onclick = null;
  document.body.dataset.screen = screen;
  byId('identity').hidden = screen !== 'home';
  main.innerHTML = html;
  if (byId('venue')) bindVenue();
  if (move) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  } else if (focus) main.querySelector('[data-a="' + focus + '"]')?.focus({ preventScroll: true });
}
const hero = `<svg class="course" viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs>
 <linearGradient id="sky" x2="0" y2="1">
  <stop stop-color="#0b0d10"/><stop offset=".32" stop-color="#10161c"/>
  <stop offset=".55" stop-color="#544941"/><stop offset=".72" stop-color="#d39155"/>
 </linearGradient>
 <radialGradient id="sunset"><stop stop-color="#ffdf9b" stop-opacity=".95"/><stop offset="1" stop-color="#edb276" stop-opacity="0"/></radialGradient>
 <linearGradient id="ridge" x2=".2" y2="1"><stop stop-color="#282627"/><stop offset="1" stop-color="#101519"/></linearGradient>
 <linearGradient id="turf" x2=".8" y2=".6"><stop stop-color="#0b1112"/><stop offset=".65" stop-color="#46422a"/><stop offset="1" stop-color="#101917"/></linearGradient>
 <linearGradient id="edge"><stop stop-color="#70552d"/><stop offset=".63" stop-color="#ffdb86"/><stop offset="1" stop-color="#675326"/></linearGradient>
</defs>
<path fill="url(#sky)" d="M0 0h800v400H0z"/>
<g class="hills">
 <ellipse cx="421" cy="254" rx="250" ry="148" fill="url(#sunset)"/>
 <circle cx="421" cy="254" r="41" fill="#ffdda0"/>
 <path fill="#52453b" d="M-15 240L155 215 247 247 312 230 425 275 512 254 550 265 606 279 736 243 830 255V410H-15Z"/>
 <path fill="url(#ridge)" stroke="#947650" d="M-15 190L60 220 97 211 138 206 205 179 250 203 274 201 332 243 400 268 438 270 505 255 563 278 630 288 720 264 764 260 830 234V420H-15Z"/>
 <path fill="#15191c" d="M-15 210L80 232 205 179 139 222 195 208 153 231 298 272 355 291 405 322H-15Z"/>
 <path fill="#0c1115" stroke="#524331" d="M-15 171Q136 260 338 293L457 324 605 298 726 264 830 275V420H-15Z"/>
 <path fill="none" stroke="#896639" opacity=".55" d="M0 190Q105 253 278 291M0 200Q141 273 255 289M516 313Q686 294 802 277"/>
</g>
<path fill="#101715" d="M0 319Q175 344 417 325T800 309V400H0Z"/>
<path fill="url(#turf)" stroke="url(#edge)" stroke-width="2" d="M36 395Q438 298 827 308L829 402H36Z"/>
<ellipse cx="567" cy="336" rx="119" ry="6" fill="#ac9954" opacity=".28"/>
<path stroke="#0b0d10" stroke-width="8" d="M568 336V253"/>
<path stroke="#f8e2b6" stroke-width="4" d="M568 336V253"/>
<path fill="#ffedc9" stroke="#0b0d10" stroke-width="3" stroke-linejoin="round"
 d="M566 251C587 236 602 266 624 258Q610 282 566 274Z"/>
<g class="rough">
 <path fill="#0b1111" d="M-10 311Q125 330 411 370Q581 360 835 317V420H-10Z"/>
 <path stroke="#6a542f" fill="#0b0d10" d="M-10 396Q220 322 457 374T836 349V430H-10Z"/>
</g></svg>`;

const symbols = {
  new: 'M7 29V4m0 1c7-5 11 5 20 1-5 11-12 3-20 8M3 29h9',
  plan: 'M16 30C12 23 6 18 6 12a10 10 0 1 1 20 0c0 6-6 11-10 18ZM19 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  history: 'M2 10 16 3 30 10 16 17ZM2 16l14 7 14-7M2 22l14 7 14-7',
  account: 'M30 16a14 14 0 1 1-28 0 14 14 0 1 1 28 0ZM21 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM6 25q10-12 20 0',
};
function tile(action, label, detail) {
  return btn(action, `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${symbols[action]}"/></svg>
    <span>${label}</span><small>${detail}</small>`, 'tile');
}

function beginSetup() {
  const scene = main.querySelector('.course');
  const bounds = scene?.parentElement.getBoundingClientRect();
  prepare();
  if (!scene || motion.matches || !scene.animate) return;
  const wrap = document.createElement('div');
  wrap.className = 'glide';
  wrap.style.cssText = `left:${bounds.left}px;top:${bounds.top}px;width:${bounds.width}px;height:${bounds.height}px`;
  wrap.append(scene);
  document.body.append(wrap);
  const zoom = wrap.animate([{ opacity: 0.65 }, { opacity: 0, transform: 'scale(1.08)' }], {
    duration: 320,
    easing: 'ease-out',
  });
  animate(
    scene.querySelector('.hills'),
    [{ transform: 'translateX(0)' }, { transform: 'translateX(6px)' }],
    320,
  );
  animate(
    scene.querySelector('.rough'),
    [{ transform: 'none' }, { transform: 'translate(-16px,8px)' }],
    320,
  );
  zoom.onfinish = zoom.oncancel = () => wrap.remove();
}

function home() {
  screen = 'home';
  byId('identity').textContent = profile.active() ? 'Private profile' : 'Guest · this browser';
  const active = db.rounds.findIndex((r) => !r.done);
  show(`<section class="hero">${hero}
    <h1><span aria-hidden="true"></span>Fairway</h1>
  </section>
  ${active < 0 ? '' : btn('open:' + active, 'Resume · Hole ' + (db.rounds[active].i + 1), 'primary')}
  <div class="actions">
    ${tile('new', 'New Game', 'Play a round')}
    ${tile('plan', 'Plan a Game', 'Venues &amp; pricing')}
    ${tile('history', 'Scorecards', 'Rounds &amp; history')}
    ${tile('account', 'Account', profile.active() ? 'Private profile' : 'Sign in or sign up')}
  </div>
  <h2 id="history" tabindex="-1">Scorecards</h2>${db.rounds.map((r, i) => item('open:' + i, r.venue, [r.date, games[r.game], r.done ? 'Finished' : 'Hole ' + (r.i + 1)].join(' · '))).join('') || '<small>Your first round will appear here.</small>'}`);
}
function kmBetween(lat, lon, [y, x]) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat - y) * rad) / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(y * rad) * Math.sin(((lon - x) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

function bindVenue() {
  const input = byId('venue'),
    list = byId('suggestions'),
    status = byId('geoStatus'),
    near = byId('near');
  let active = -1,
    options = [],
    distances,
    query = '',
    open = false;
  const render = () => {
    if (!input.isConnected || !open) return;
    const needle = normal(query);
    const directory = catalogue?.venues || [];
    const names = new Set(directory.map((v) => v.name.toLowerCase()));
    const extras = [...new Set(input.dataset.recent ? JSON.parse(input.dataset.recent) : [])]
      .filter((n) => n && !names.has(n.toLowerCase()))
      .map((name) => ({ name, search: normal(name), town: 'Recent or saved' }));
    const matches = [...extras, ...directory].filter(
      (v) => v.search.includes(needle) && (!distances || distances.has(v.id)),
    );
    matches.sort((a, b) =>
      distances
        ? distances.get(a.id) - distances.get(b.id)
        : Number(normal(b.name).startsWith(needle)) - Number(normal(a.name).startsWith(needle)) ||
          gradeFor(a) - gradeFor(b),
    );
    options = matches.slice(0, 12);
    active = -1;
    input.removeAttribute('aria-activedescendant');
    list.replaceChildren();
    options.forEach((v, i) => {
      const item = document.createElement('div');
      item.id = 'venue-' + i;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');
      item.innerHTML = `<b>${esc(v.name)}</b><small>${esc([distances ? distances.get(v.id).toFixed(1) + ' km' : '', v.town, v.province].filter(Boolean).join(' · '))}</small>`;
      item.onmousedown = (e) => e.preventDefault();
      item.onclick = () => select(i);
      list.append(item);
    });
    if (!options.length) list.textContent = 'No match yet. Keep typing or use your own name.';
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
  };
  function gradeFor(v) {
    return v.id ? grade(v) : -1;
  }
  function close() {
    open = false;
    active = -1;
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function select(i) {
    input.value = options[i].name;
    input.blur();
    close();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function search(text) {
    query = text;
    open = true;
    render();
    if (!catalogue) fetchVenues().then(render);
  }
  input.onfocus = () => {
    input.select();
    search('');
  };
  input.onclick = () => {
    if (!open) search('');
  };
  input.addEventListener('input', () => {
    if (open || document.activeElement === input) {
      distances = null;
      status.textContent = '';
      byId('credit').hidden = true;
      search(input.value);
    }
  });
  input.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (active >= 0) select(active);
      else close();
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    if (!open) search('');
    if (!options.length) return;
    active = clamp(active + (e.key === 'ArrowDown' ? 1 : -1), options.length - 1);
    Array.from(list.children).forEach((el, i) =>
      el.setAttribute('aria-selected', i === active ? 'true' : 'false'),
    );
    const current = list.children[active];
    input.setAttribute('aria-activedescendant', current.id);
    current.scrollIntoView({ block: 'nearest' });
  };
  const box = input.closest('.venueField');
  box.onfocusout = (e) => {
    if (e.relatedTarget && !box.contains(e.relatedTarget)) close();
  };
  box.onkeydown = (e) => {
    if (e.key === 'Escape') close();
    if (e.target === near && open && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key))
      input.onkeydown(e);
  };
  main.onclick = (e) => {
    if (!box.contains(e.target)) close();
  };
  near.onclick = async () => {
    if (near.hasAttribute('aria-busy')) return;
    if (!navigator.geolocation) {
      status.textContent = 'Location unavailable. Search by name or town.';
      return;
    }
    close();
    near.focus({ preventScroll: true });
    status.textContent = 'Finding nearby courses…';
    near.setAttribute('aria-busy', 'true');
    try {
      const [position, geo, data] = await Promise.all([
        new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 10000,
            maximumAge: 60000,
          }),
        ),
        fetch('/golf/locations.json').then((r) => r.json()),
        fetchVenues(),
      ]);
      if (!input.isConnected || !data) throw Error();
      if (document.activeElement !== near) {
        status.textContent = '';
        return;
      }
      const { latitude, longitude } = position.coords;
      distances = new Map(
        Object.entries(geo.points).map(([id, pt]) => [id, kmBetween(latitude, longitude, pt)]),
      );
      status.textContent =
        'Straight-line distances · ' + distances.size + ' mapped venues. Type to search all.';
      byId('credit').hidden = false;
      search('');
    } catch (error) {
      status.textContent =
        (error.code === 1 ? 'Location denied. ' : 'Location unavailable. ') + 'Search by venue or town.';
    } finally {
      near.removeAttribute('aria-busy');
    }
  };
}

function field(d, plan) {
  const savedNames = Object.keys(db.prices)
    .filter((k) => k.startsWith('[') || k.startsWith('cart:'))
    .map((k) => JSON.parse(k.slice(k.indexOf('[')))[0]);
  const places = [...new Set([...venues, ...savedNames, ...db.rounds.map((r) => r.venue), p.venue])];
  return `<div class="venueRow"><label for="venue">Venue</label>${btn('browse', 'Find a venue', 'link')}</div><div class="venueField">
 <div class="row"><input id="venue" role="combobox" aria-expanded="false" aria-controls="suggestions" aria-autocomplete="list" autocomplete="off" required maxlength="100" data-recent="${esc(JSON.stringify(places))}" value="${esc(d.venue)}" placeholder="Venue or town">
 <button id="near" aria-controls="suggestions">Near me</button></div>
 <small id="geoStatus" role="status"></small>
 <div id="suggestions" role="listbox" aria-label="Venues" hidden></div>
 <small id="credit" hidden>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · ODbL</small>
 </div>
 <label>Game<select id="game">${games
   .slice(0, plan ? 6 : 3)
   .map((g, i) => `<option value="${i}" ${i === d.game ? 'selected' : ''}>${g}</option>`)
   .join('')}</select></label>`;
}
const step = (id, n, label) =>
  `<div class="row step"><button aria-label="Decrease ${esc(label)}" data-a="${id}:-1">−</button><b>${n}</b><button aria-label="Increase ${esc(label)}" data-a="${id}:1">+</button></div>`;
const back = btn('home', '← Home', 'link');
const clamp = (n, max, min = 0) => Math.max(min, Math.min(n, max));
function prepare(move = true) {
  screen = 'setup';
  show(
    back +
      '<h1>New Game</h1>' +
      field(setup, false) +
      `<div class="row">Players ${step('count', setup.n, 'players')}</div>
 ${Array.from({ length: setup.n }, (_, i) => `<label>Player ${i + 1}<input autocomplete="off" id="name${i}" maxlength="30" value="${esc(setup.names[i] || '')}" placeholder="Player ${i + 1}"></label>`).join('')}` +
      btn('start', 'Start round →', 'primary'),
    move,
  );
}
const dayKey = (day) => JSON.stringify([p.venue.trim().toLowerCase(), p.game, day]);
const flatKey = () => dayKey('everyday');
const flatMode = () => flatKey() in db.prices;
const priceKey = () => (flatMode() ? flatKey() : dayKey(p.weekend));
// The research snapshot is read-only. Only the planner's local prices are editable.
let catalogue, loading;
const normal = (value) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const grade = (v) =>
  v.rates.length ? 0 : v.observations?.length || v.offers?.length ? 1 : v.archive.length ? 2 : 3;
const grades = [
  'Itemised prices',
  'Booking examples',
  'Archive only · confirm pricing',
  'Confirm pricing',
];
const cartKey = () => 'cart:' + dayKey(p.weekend);
const termKey = () => 'terms:' + priceKey();
function sourceLink(url, label) {
  return /^https:\/\//i.test(url || '')
    ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`
    : esc(label);
}
function fetchVenues() {
  if (!loading)
    loading = fetch('/golf/SA-Golf.json')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        catalogue = data;
        data.venues.sort((a, b) => grade(a) - grade(b) || a.name.localeCompare(b.name));
        for (const v of data.venues)
          v.search = normal(
            [v.name, v.town, v.province, ...(v.offers || []).map((o) => o.course)].join(' '),
          );
        if (screen === 'plan') references();
        return data;
      })
      .catch(() => {
        loading = null;
        if (byId('references'))
          byId('references').textContent = 'Directory unavailable. You can still enter a quote.';
      });
  return loading;
}
async function browse() {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'Find a South African venue');
  dialog.innerHTML = `<div class="row"><h2>Find a venue</h2><button id="closeSearch">Close</button></div>
 <label>Venue or town<input type="search" id="query" autofocus placeholder="Search South Africa"></label>
 <label>Province<select id="province"><option value="">All provinces</option></select></label>
 <label>Prices<select id="quality"><option value="strong">Itemised and booking</option><option value="all">All venues</option><option value="saved">My saved quotes</option></select></label>
 <small id="found" role="status">Loading venues…</small><div id="results"></div>`;
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  byId('closeSearch').onclick = () => dialog.close();
  dialog.showModal();
  const data = await fetchVenues();
  if (!dialog.open) return;
  if (!data) {
    byId('found').textContent = 'Unable to load venues. Close and type your venue instead.';
    return;
  }
  const province = byId('province'),
    quality = byId('quality'),
    query = byId('query'),
    results = byId('results');
  for (const name of [...new Set(data.venues.map((v) => v.province))].sort())
    province.add(new Option(name, name));
  let limit = 20;
  function render() {
    const q = normal(query.value);
    const matches = data.venues.filter(
      (v) =>
        (!province.value || province.value === v.province) &&
        v.search.includes(q) &&
        (quality.value === 'all' ||
          (quality.value === 'strong' && grade(v) < 2) ||
          (quality.value === 'saved' && savedAt(v.name))),
    );
    byId('found').textContent = matches.length + ' of ' + data.venues.length + ' venues · ' + data.asOf;
    results.replaceChildren();
    for (const v of matches.slice(0, limit)) {
      const button = document.createElement('button');
      button.className = 'item row';
      button.innerHTML = `<span>${esc(v.name)}<small>${esc(v.town)} · ${esc(v.province)}</small><small>${grades[grade(v)]}${savedAt(v.name) ? ' · Saved quote' : ''}</small></span>`;
      button.onclick = () => {
        dialog.close();
        const venue = byId('venue');
        venue.value = v.name;
        venue.dispatchEvent(new Event('input', { bubbles: true }));
        byId('game').focus();
      };
      results.append(button);
    }
    if (!matches.length)
      results.textContent = 'Try another name or province, or enter the venue manually.';
    if (matches.length > limit) {
      const more = document.createElement('button');
      more.textContent = 'Show more';
      more.className = 'wide';
      more.onclick = () => {
        const start = limit;
        limit += 20;
        render();
        results.children[start].focus();
      };
      results.append(more);
    }
  }
  dialog.oninput = (e) => {
    if (e.target === query && quality.value === 'strong') quality.value = 'all';
    limit = 20;
    render();
  };
  render();
}
function savedAt(name) {
  const prefix = JSON.stringify([name.trim().toLowerCase()]).slice(0, -1) + ',';
  return Object.keys(db.prices).some((k) => k.startsWith(prefix) || k.startsWith('cart:' + prefix));
}
function venueRecord() {
  return catalogue?.venues.find((v) => v.name.toLowerCase() === p.venue.trim().toLowerCase());
}
function candidate(rate) {
  // Do not turn group packages, unspecified rounds or cart quotes into green fees.
  const terms = rate.terms || '';
  if ((p.weekend && /weekday/i.test(terms)) || (!p.weekend && /weekend/i.test(terms))) return;
  if (p.game === 3 && rate.unit === 'Range') return rate.price;
  if (p.game === 0 && rate.unit === 'Mashie' && !/\b18\b/.test(terms)) return rate.price;
  if (!rate.unit) return p.game === 1 ? rate.nine : p.game === 2 ? rate.eighteen : undefined;
}
function references() {
  const area = byId('references');
  if (!area || !catalogue) return;
  const v = venueRecord();
  if (!v) {
    area.replaceChildren();
    return;
  }
  const prices = v.rates
    .map((r, i) => {
      const fees = r.unit
        ? [r.unit + ' R' + r.price]
        : [
            ['9 holes', r.nine],
            ['18 holes', r.eighteen],
            ['Cart 9', r.cart9],
            ['Cart 18', r.cart18],
          ]
            .filter(([, n]) => n != null)
            .map(([l, n]) => l + ' R' + n);
      const amount = candidate(r);
      return `<div class="offer"><b>${esc(fees.join(' · '))}</b><small>${esc(r.terms)} · ${sourceLink(r.url, r.tier)}</small>
   ${amount != null ? btn('apply:' + i, 'Save R' + amount + ' per player', 'wide') : ''}</div>`;
    })
    .join('');
  const quotes = [
    ...(v.offers || []).map(
      (o) => sourceLink(o.url, o.course) + ' · from R' + esc(o.from) + ' · confirm holes',
    ),
    ...(v.observations || []).map(
      (o) =>
        sourceLink(o.url, o.course) +
        ' · 18 holes · ' +
        esc(o.date) +
        ' · weekdays ' +
        esc(o.weekday) +
        ' · weekends ' +
        esc(o.weekend || 'unknown'),
    ),
  ];
  const archive = v.archive.map(
    (a) =>
      sourceLink(a.url, a.section) +
      ' · ' +
      esc(a.unit) +
      ' · ' +
      a.prices.map(([k, n]) => esc(k) + ' R' + esc(n)).join(' / '),
  );
  area.innerHTML = `<details><summary>${grades[grade(v)]} · View rates</summary>
 <small>${esc(v.town)} · ${esc(v.province)} · ${esc(catalogue.asOf)}</small>
 <p>Check dates, eligibility and cart units before saving. Only use a per-cart quote for shared hire.</p>
 ${v.note ? '<p>' + esc(v.note) + ' ' + sourceLink(v.check, 'Check club') + '</p>' : ''}
 ${prices}
 ${quotes.length ? '<b>Booking examples · confirm pricing</b><p>' + quotes.join('</p><p>') + '</p>' : ''}
 ${archive.length ? '<b>Undated archive · confirm pricing</b><p>' + archive.join('</p><p>') + '</p>' : ''}
 ${v.directory ? sourceLink(v.directory, 'Directory listing') : ''}
 ${v.phone ? '<a href="tel:' + v.phone.replace(/[^+0-9]/g, '') + '">' + esc(v.phone) + '</a>' : ''}
 </details>`;
}

function rate() {
  const place = p.venue.trim().toLowerCase();
  if (place === 'huddle park')
    return [
      [p.weekend ? 60 : 50, null, null, 30, 0, 0][p.game],
      p.game >= 4
        ? 'Player reported · confirm access'
        : '<a href="https://huddlepark.com/golf.html" target="_blank" rel="noopener">Huddle Park rates</a> · checked 17 Dec 2026. Confirm before booking.' +
          (p.game === 3 ? ' Per bucket.' : ''),
    ];
  if (place === venues[1].toLowerCase() && p.game === 3)
    return [
      269,
      'Adult day pass · operator snapshot 18 Dec 2026. See rates for age discounts. Earlier player report R250.',
    ];
  return [null, 'Enter a quote from the venue.'];
}
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const byId = (id) => document.getElementById(id);
function animate(el, frames, duration = 160) {
  if (!motion.matches) el?.animate?.(frames, { duration, easing: 'ease-out' });
}
function cents(value) {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(String(value).trim());
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : null;
}
function split(n, r, fee, quote) {
  const carts = Math.ceil(r / 2),
    hire = carts * quote;
  const share = r ? Math.floor(hire / r) : 0,
    extra = r ? hire % r : 0;
  return { carts, hire, extra, each: fee + share, total: n * fee + hire };
}
const walker =
  '<svg width="21" height="32" viewBox="0 0 24 36"><circle cx="14" cy="5" r="4" fill="currentColor"/><path d="M4 18l3-6 6-2 4 7 5 1M13 10l-3 11 7 5 1 7M10 21l-3 7-5 5" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
function cartIcon(count) {
  const seat = (
    x,
  ) => `<g transform="translate(${x} 0)"><rect x="-8" y="13" width="16" height="17" rx="4" stroke="currentColor" stroke-dasharray="2 2" fill="none"/>
 <g class="occupant"><circle cy="17" r="4"/><path d="M-7 29v-2a7 6 0 0114 0v2Z"/></g></g>`;
  return `<svg width="57" height="48" viewBox="0 0 58 49" fill="currentColor" class="cart" data-count="${count}">
 <path d="M2 9Q2 3 9 3H49Q56 3 56 9ZM6 9h3v23H6zm43 0h3v23h-3zM7 38h9v9H7zm35 0h9v9h-9z"/>
 ${seat(19)}${seat(39)}
 <rect x="3" y="31" width="52" height="11" rx="4"/><path d="M8 35h7m28 0h7" stroke="var(--base)" stroke-width="3"/></svg>`;
}
function updateFleet() {
  const fleet = byId('fleet'),
    r = p.riders,
    c = Math.ceil(r / 2),
    w = p.n - r;
  const previous = Number(fleet.dataset.riders ?? r);
  const carts = byId('carts');
  while (carts.childElementCount > c) {
    const removed = carts.lastElementChild;
    // Keep the departing icon out of layout and the accessible seat count.
    const box = removed.getBoundingClientRect();
    removed.remove();
    if (!motion.matches && removed.animate && box.width) {
      removed.setAttribute('aria-hidden', 'true');
      removed.classList.remove('cart');
      removed.style.cssText = `position:absolute;pointer-events:none;left:${box.left + scrollX}px;top:${box.top + scrollY}px`;
      document.body.append(removed);
      const fade = removed.animate([{ opacity: 0.5 }, { opacity: 0, transform: 'translateY(3px)' }], {
        duration: 120,
      });
      fade.onfinish = fade.oncancel = () => removed.remove();
    }
  }
  for (let i = 0; i < c; i++) {
    const count = Math.min(2, r - i * 2);
    let cart = carts.children[i];
    if (!cart) {
      carts.insertAdjacentHTML('beforeend', cartIcon(count));
      cart = carts.lastElementChild;
      if (previous !== r)
        animate(cart, [
          { opacity: 0.3, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'none' },
        ]);
    } else if (+cart.dataset.count !== count) {
      cart.dataset.count = count;
      animate(cart.querySelectorAll('.occupant')[1], [{ opacity: 2 - count }, { opacity: count - 1 }]);
    }
  }
  fleet.dataset.riders = r;
  byId('walkers').innerHTML = w ? walker + ' × ' + w : '';
  byId('fleetText').textContent = [plural(r, 'rider'), plural(c, 'cart'), plural(w, 'walker')].join(
    ' · ',
  );
  byId('quote').hidden = !r;
}
function planner() {
  screen = 'plan';
  show(
    back +
      '<h1>Plan a Game</h1>' +
      field(p, true) +
      `
 <label class="check"><input type="checkbox" id="weekend" ${p.weekend ? 'checked' : ''}> Weekend or public holiday</label>
 <div id="references"></div>
 <div class="row line">Players ${step('people', p.n, 'players')}</div>
 <label class="check"><input id="everyday" type="checkbox"> Same player fee every day</label>
 <small id="feeHint"></small>
 <label>Fee per player (R)<input inputmode="decimal" id="fee" aria-describedby="source override"></label>
 <small id="source"></small><small id="override" role="status"></small>
 <section id="travel">
 <div class="row line">Cart riders ${step('riders', p.riders, 'cart riders')}</div>
 <div id="fleet" aria-hidden="true"><div id="carts"></div><div id="walkers"></div></div>
 <b id="fleetText"></b>
 <label id="quote">Price per two-seat cart (R)<input inputmode="decimal" id="cart" placeholder="Enter quote" value="${esc(p.cart)}"></label>
 </section>
 <small id="cartStatus"></small>
 ${btn('resetRate', 'Reset saved prices for this game', 'link')}
 <section class="panel" id="bill"  aria-live="polite"></section>` +
      btn('use', 'Set up this round →', 'primary'),
  );
  if (p.venue.trim() && cents(p.cart) !== null && !(cartKey() in db.prices))
    db.prices[cartKey()] = p.cart;
  loadRate();
  fetchVenues();
}
function loadRate() {
  references();
  byId('cart').value = p.cart = db.prices[cartKey()] ?? '';
  const [fee, note] = rate();
  byId('everyday').checked = flatMode();
  byId('everyday').disabled = !p.venue.trim();
  byId('feeHint').textContent = flatMode()
    ? 'One fee for weekdays, weekends and holidays. Turn off to restore separate fees. Cart hire stays day-specific.'
    : 'Edits apply to ' + (p.weekend ? 'weekends and public holidays.' : 'weekdays.');
  byId('fee').value = db.prices[priceKey()] ?? fee ?? '';
  byId('fee').placeholder = 'Enter fee';
  byId('source').innerHTML = priceKey() in db.prices ? '' : note;
  byId('travel').hidden = main.querySelector('[data-a=use]').hidden = p.game >= 3;
  if (p.game < 3) updateFleet();
  bill();
}
let breakdown = '';
function bill() {
  const r = p.game < 3 ? p.riders : 0,
    fee = cents(byId('fee').value),
    quote = r ? cents(p.cart) : 0;
  const saved = storageOK ? 'Saved on this device' : 'For this session only';
  byId('override').textContent =
    cents(db.prices[priceKey()]) !== null && fee !== null
      ? [saved, db.prices[termKey()]].filter(Boolean).join(' · ')
      : '';
  byId('cartStatus').textContent =
    r && cartKey() in db.prices && quote !== null ? 'Cart · ' + saved : '';
  main.querySelector('[data-a=resetRate]').hidden = !(priceKey() in db.prices || cartKey() in db.prices);
  const el = byId('bill');
  if (!p.venue.trim() || fee === null || quote === null) {
    el.textContent = !p.venue.trim()
      ? 'Choose or enter a venue.'
      : fee === null
        ? 'Enter a fee per player, including 0 for free.'
        : 'Enter the price per cart to split the hire.';
    return;
  }
  const { carts, hire, extra, each, total } = split(p.n, r, fee, quote);
  const rows = [];
  if (r)
    rows.push(
      [plural(carts, 'cart') + ' × ' + money(quote), hire],
      [plural(r - extra, 'rider') + ' · each', each],
    );
  if (extra) rows.push([plural(extra, 'rider') + ' · each', each + 1]);
  if (p.n > r) rows.push([plural(p.n - r, p.game < 3 ? 'walker' : 'player') + ' · each', fee]);
  const note = extra
    ? plural(extra, 'rider') +
      (extra === 1 ? ' pays' : ' pay') +
      ' 1c more so the split matches the exact hire.'
    : '';
  breakdown = [
    p.venue.trim(),
    games[p.game],
    p.weekend ? 'Weekend / holiday' : 'Weekday',
    flatMode() ? 'Same player fee every day' : '',
    db.prices[termKey()],
    plural(p.n, 'player') + ' × ' + money(fee),
    'Group total ' + money(total),
    ...rows.map(([l, v]) => l + '  ' + money(v)),
    note,
  ]
    .filter(Boolean)
    .join('\n');
  el.innerHTML =
    `<small>Group total · ${plural(p.n, 'player')}</small><div class="amount">${money(total)}</div>` +
    rows.map(([l, v]) => `<div class="row line"><span>${l}</span><b>${money(v)}</b></div>`).join('') +
    `<small>${note}</small>` +
    btn('copy', 'Copy breakdown', 'wide');
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const total = (j) => sum(round.holes.map((h) => h.s[j] || 0));
// Only the round cursor persists. A correction never replaces the resume point.
let cursor, editing;
const recorded = (h) => h.s.every((v) => v != null);
function play(index = round.i, correction = false) {
  cursor = index;
  editing = correction;
  screen = 'play';
  const { holes, names } = round;
  show(`<div class="row">${back}${btn('card', 'Scorecard', 'link')}</div>
 <div class="eyebrow">${esc(round.venue)} · ${games[round.game]}</div>
 <div class="row"><h1 id="title"></h1>${btn('distance', 'Distance · Map', 'link')}</div>
 <div id="strip" role="img">${holes.map((_, i) => `<span>${i + 1}</span>`).join('')}</div>
 <nav aria-label="Par">${[3, 4, 5, 6].map((v) => `<button data-a="par:${v}">Par ${v}</button>`).join('')}</nav>
 <section class="panel scores">${names.map((n, j) => `<div class="row line"><div><b>${esc(n)}</b><small></small></div>${step('score:' + j, 0, n + ' score')}</div>`).join('')}</section>
 <small>Suggested scores follow par until you confirm.</small>
 ${btn('next', '', 'primary')}
 ${btn('previous', '← Previous hole', 'link')}`);
  updateScores();
}
function updateScores(from) {
  const { holes } = round,
    h = holes[cursor],
    strip = byId('strip');
  const title = 'Hole ' + (cursor + 1) + ' of ' + holes.length;
  byId('title').textContent = title;
  const filled = [];
  holes.forEach((hole, i) => {
    const mark = strip.children[i];
    const done = recorded(hole);
    if (done) filled.push(i + 1);
    mark.classList.toggle('filled', done);
    mark.classList.toggle('current', cursor === i);
  });
  strip.setAttribute(
    'aria-label',
    title + '. Recorded holes ' + (filled.join(', ') || 'none') + '. Others unplayed.',
  );
  main
    .querySelectorAll('nav button')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.a === 'par:' + h.par));
  main.querySelectorAll('.scores .line').forEach((row, j) => {
    row.querySelector('small').textContent =
      (h.s[j] == null ? 'Suggested' : 'Saved') + ' · Total ' + total(j);
    row.querySelector('.step b').textContent = h.s[j] ?? h.par;
  });
  main.querySelector('[data-a=next]').textContent = editing
    ? 'Confirm & return'
    : cursor === holes.length - 1
      ? 'Confirm & review'
      : 'Confirm & next →';
  main.querySelector('[data-a=previous]').hidden = !cursor || editing;
  if (from !== undefined) {
    const old = strip.children[from],
      now = strip.children[cursor];
    animate(old, [{ opacity: 0.45 }, { opacity: 1 }]);
    animate(now, [{ transform: 'translateX(-5px)' }, { transform: 'none' }]);
    byId('announcement').textContent = title + ', par ' + h.par;
  }
}

function card() {
  screen = 'card';
  const { names, holes } = round,
    missing = holes.findIndex((h) => h.s.some((v) => v == null));
  const resume = recorded(holes[round.i]) ? missing : round.i;
  show(
    back +
      `<h1>Scorecard</h1><p>${esc(round.venue)} · ${esc(round.date)} · ${games[round.game]}</p>
 <section class="panel">${names.map((n, j) => `<div class="row line">${esc(n)} <b>${total(j)} strokes</b></div>`).join('')}</section>
 ${round.done ? '<p>Round complete</p>' : missing < 0 ? btn('finish', 'Finish round', 'primary') : btn('continue:' + resume, 'Continue at hole ' + (resume + 1), 'primary')}
 <small>Tap a hole to edit · scores in player order</small>
 ${holes.map((h, i) => btn('hole:' + i, `<span>Hole ${i + 1} · Par ${h.par}</span><span>${h.s.map((v) => v ?? '–').join(' / ')}</span>`, 'item row')).join('')}`,
  );
}
main.oninput = ({ target: t }) => {
  const d = screen === 'plan' ? p : setup;
  if (t.id === 'venue') d.venue = t.value;
  if (t.id.startsWith('name')) d.names[+t.id.slice(4)] = t.value;
  if (screen !== 'plan') return;
  if (t.id === 'fee' && p.venue.trim()) {
    byId('source').textContent = '';
    if (t.value === '' || cents(t.value) !== null) delete db.prices[termKey()];
    if (t.value === '' && flatMode()) db.prices[flatKey()] = '';
    else if (t.value === '') delete db.prices[priceKey()];
    else if (cents(t.value) !== null) db.prices[priceKey()] = t.value;
  }
  if (t.id === 'cart') {
    p.cart = t.value;
    if (p.venue.trim()) {
      if (!t.value) delete db.prices[cartKey()];
      else if (cents(t.value) !== null) db.prices[cartKey()] = t.value;
    }
  }
  if (t.id === 'venue') {
    byId('cart').value = p.cart = '';
    loadRate();
  }
  save();
  if (t.id !== 'venue') bill();
};
main.onchange = ({ target: t }) => {
  const d = screen === 'plan' ? p : setup;
  if (t.id === 'everyday') {
    if (t.checked) {
      db.prices[flatKey()] = cents(byId('fee').value) === null ? '' : byId('fee').value;
    } else {
      delete db.prices['terms:' + flatKey()];
      delete db.prices[flatKey()];
    }
    save();
    loadRate();
    return;
  }
  if (t.id === 'game') d.game = +t.value;
  if (screen === 'plan' && ['weekend', 'game'].includes(t.id)) {
    if (t.id === 'weekend') p.weekend = t.checked;
    byId('cart').value = p.cart = '';
    save();
    loadRate();
  }
  if (t.id === 'fee' && !t.value) loadRate();
};

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const [a, x, y] = b.dataset.a.split(':'),
    n = Number(x);
  const h = round?.holes[cursor];
  switch (a) {
    case 'history':
      byId('history').focus({preventScroll:true});
      return byId('history').scrollIntoView({block:'start'});
    case 'account':
      return profile.open();
    case 'distance':
      return window.fairwayDistance({venue: round.venue, hole: cursor + 1, game: round.game, catalogue: fetchVenues, distance: kmBetween});
    case 'browse':
      return browse();
    case 'apply': {
      const row = venueRecord().rates[n];
      const price = candidate(row);
      if (price == null) return;
      db.prices[priceKey()] = String(price);
      db.prices[termKey()] = row.terms + ' · ' + row.tier + ' · ' + catalogue.asOf;
      save();
      loadRate();
      byId('fee').focus();
      return;
    }
    case 'resetRate':
      for (const k of [priceKey(), termKey(), cartKey()]) delete db.prices[k];
      p.cart = '';
      save();
      loadRate();
      return;
    case 'home':
      return home();
    case 'new':
    case 'use':
      setup =
        a === 'use'
          ? { ...p, names: [] }
          : { venue: db.rounds[0]?.venue || venues[0], game: db.rounds[0]?.game ?? 0, n: 1, names: [] };
      return a === 'new' ? beginSetup() : prepare();
    case 'count':
      setup.n = clamp(setup.n + n, 12, 1);
      return prepare(false);
    case 'plan':
      return planner();
    case 'people':
    case 'riders':
      if (a === 'people') p.n = clamp(p.n + n, 12, 1);
      p.riders = clamp(p.riders + (a === 'riders' ? n : 0), p.n);
      main.querySelector('[data-a="people:1"]').previousElementSibling.textContent = p.n;
      main.querySelector('[data-a="riders:1"]').previousElementSibling.textContent = p.riders;
      save();
      updateFleet();
      return bill();
    case 'copy': {
      try {
        await navigator.clipboard.writeText(breakdown);
        b.textContent = 'Copied';
      } catch {
        window.prompt('Copy outing details', breakdown);
      }
      return;
    }

    case 'start': {
      if (!setup.venue.trim()) {
        byId('venue').value = '';
        byId('venue').reportValidity();
        return;
      }
      const names = Array.from(
        { length: setup.n },
        (_, j) => setup.names[j]?.trim() || 'Player ' + (j + 1),
      );
      round = {
        names,
        venue: setup.venue.trim(),
        game: setup.game,
        date: new Date().toLocaleDateString('en-ZA'),
        i: 0,
        holes: Array.from({ length: setup.game === 2 ? 18 : 9 }, () => ({
          par: setup.game === 0 ? 3 : 4,
          s: names.map(() => null),
        })),
      };
      db.rounds.unshift(round);
      save();
      return play();
    }
    case 'open':
      round = db.rounds[n];
      return round.done ? card() : play();
    case 'card':
      return card();
    case 'continue':
      round.i = n;
      save();
      return play();
    case 'hole':
      if (round.done || n < round.i) return play(n, true);
      round.i = n;
      save();
      return play();
    case 'previous':
      return play(cursor - 1, true);
    case 'score':
      h.s[n] = clamp((h.s[n] ?? h.par) + Number(y), 99, 1);
      save();
      return updateScores();
    case 'par':
      h.par = n;
      save();
      return updateScores();
    case 'next': {
      h.s = h.s.map((v) => v ?? h.par);
      if (editing || cursor === round.holes.length - 1) {
        save();
        return editing && !round.done ? play() : card();
      }
      const from = cursor++;
      round.i = cursor;
      save();
      return updateScores(from);
    }
    case 'finish':
      round.done = true;
      save();
      return card();
  }
});
const profile = window.fairwayProfile({
  snapshot: () => db,
  empty: fresh,
  status: (message) => {document.querySelector('footer').textContent = message;},
  apply: (data) => {
    db = data || guest;
    p = db.plan;
    round = undefined;
    if (!data) document.querySelector('footer').textContent = storageOK ? 'Saved in this browser only' : 'Storage unavailable. Changes may be lost on reload.';
    home();
  },
});
if (profile.returning()) {
  show('<p role="status">Opening your profile…</p>');
  profile.restore().finally(() => {if (!profile.active()) home();});
} else home();
