'use strict';
// Private, on-demand GPS; only the public venue ID is sent to the map endpoint.
window.fairwayDistance = async function ({venue, hole, game, catalogue, distance}) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'Hole distance');
  dialog.innerHTML = `<div class="row"><h2>Hole ${hole} · Distance</h2><button data-close>Close</button></div>
    <p data-status role="status">Finding mapped hole…</p>
    <div data-choices></div><div data-map></div>
    <small>Approximate straight-line distance to mapped green centre or your selected target. Not a surveyed pin position.</small>
    <small>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> · ODbL</small>`;
  document.body.append(dialog);
  const $ = (s) => dialog.querySelector(s);
  dialog.onclose = () => dialog.remove();
  $('[data-close]').onclick = () => dialog.close();
  dialog.showModal();
  const status = $('[data-status]'), map = $('[data-map]'), choices = $('[data-choices]');
  let paths, gps, selected, target;
  try {
    const data = await catalogue();
    const v = data?.venues.find(v => v.name.trim().toLowerCase() === venue.trim().toLowerCase());
    if (!v) { status.textContent = 'No mapped venue found. Keep scoring as usual.'; return; }
    const response = await fetch('/golf/course-map?venue=' + encodeURIComponent(v.id));
    if (!response.ok) throw Error();
    paths = (await response.json()).holes.filter(h => h.number === hole || (game === 1 && h.number === hole + 9));
    if (!dialog.open) return;
    if (!paths.length) { status.textContent = 'This hole has no mapped layout yet. Keep scoring as usual.'; return; }
  } catch {
    status.textContent = 'Map unavailable right now. Your scorecard still works.';
    return;
  }
  status.textContent = game === 0
    ? 'Check that the mapped hole is the mashie layout, not the full course.'
    : 'Check the mapped layout against the hole you are playing.';
  const label = document.createElement('label');
  label.textContent = 'Mapped hole';
  const select = document.createElement('select');
  select.add(new Option('Choose the layout', ''));
  paths.forEach((p, i) => {
    const length = Math.round(p.points.slice(1).reduce((s, pt, j) => s + distance(...p.points[j], pt)*1000, 0));
    select.add(new Option('Hole ' + p.number + ' · ' + (p.name || 'Layout ' + (i+1)) + ' · ' + length + ' m path', i));
  });
  label.append(select);
  choices.append(label);
  const locate = document.createElement('button');
  locate.className = 'wide';
  locate.textContent = 'Use my GPS';
  locate.disabled = true;
  const centre = document.createElement('button');
  centre.className = 'wide';
  centre.textContent = 'Target green centre';
  centre.disabled = true;
  const result = document.createElement('div');
  result.className = 'distance-result';
  result.setAttribute('role','status');
  map.after(result, locate, centre);
  const svgNS = 'http://www.w3.org/2000/svg';
  function draw() {
    if (!selected) return;
    const points = selected.points, green = points.at(-1);
    const origin = green, scale = Math.cos(origin[0]*Math.PI/180);
    const xy = ([lat, lon]) => [(lon-origin[1])*111195*scale, (origin[0]-lat)*111195];
    const ll = (x,y) => [origin[0]-y/111195, origin[1]+x/(111195*scale)];
    const coords = points.map(xy);
    const nearby = gps && distance(gps.latitude,gps.longitude,green) < 1;
    const here = nearby ? xy([gps.latitude,gps.longitude]) : null;
    const all = here ? [...coords, here] : coords;
    const xs = all.map(p=>p[0]), ys = all.map(p=>p[1]);
    const minX = Math.min(...xs)-25, minY = Math.min(...ys)-25;
    const w = Math.max(...xs)-minX+25, h = Math.max(...ys)-minY+25;
    const svg = document.createElementNS(svgNS,'svg');
    svg.setAttribute('viewBox', `${minX} ${minY} ${w} ${h}`);
    svg.setAttribute('class','hole-map');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label','Schematic mapped tee to green. Tap a location to select a target; use Target green centre for keyboard access.');
    const add = (tag, props) => {
      const el = document.createElementNS(svgNS,tag);
      Object.entries(props).forEach(([k,v]) => el.setAttribute(k,v));
      svg.append(el);
    };
    const line = coords.map(p=>p.join(',')).join(' ');
    add('polyline',{points:line,fill:'none',stroke:'#175846','stroke-width':22,'stroke-linecap':'round','stroke-linejoin':'round'});
    add('polyline',{points:line,fill:'none',stroke:'#a9c4ac','stroke-width':1.5,'stroke-dasharray':'5 5'});
    add('circle',{cx:coords[0][0],cy:coords[0][1],r:5,fill:'#c89041'});
    add('circle',{cx:0,cy:0,r:10,fill:'#eabd72',stroke:'#c89041','stroke-width':2});
    const [tx,ty]=xy(target);
    if(here) {
      add('line',{x1:here[0],y1:here[1],x2:tx,y2:ty,stroke:'#f3d49c','stroke-width':2,'stroke-dasharray':'4 4'});
      add('circle',{cx:here[0],cy:here[1],r:Math.min(gps.accuracy,80),fill:'#eabd7222'});
      add('circle',{cx:here[0],cy:here[1],r:5,fill:'#c89041',stroke:'#fff','stroke-width':2});
    }
    add('circle',{cx:tx,cy:ty,r:5,fill:'#fff',stroke:'#c89041','stroke-width':2});
    svg.onclick = e => {
      const p = svg.createSVGPoint(); p.x=e.clientX; p.y=e.clientY;
      const local = p.matrixTransform(svg.getScreenCTM().inverse());
      if(local.x<minX || local.x>minX+w || local.y<minY || local.y>minY+h) return;
      target=ll(local.x,local.y); draw();
    };
    map.replaceChildren(svg);
    result.textContent = gps
      ? (nearby ? Math.round(distance(gps.latitude,gps.longitude,target)*1000)+' m · GPS accuracy ±'+Math.ceil(gps.accuracy)+' m' : 'You are more than 1 km from the mapped green. Confirm the course.')
      : 'Tap a target, then use GPS for distance.';
  }
  select.onchange=()=>{
    selected=select.value==='' ? null : paths[Number(select.value)];
    locate.disabled=centre.disabled=!selected;
    if(!selected){map.replaceChildren();result.textContent='';return;}
    target=selected.points.at(-1);
    draw();
  };
  centre.onclick=()=>{target=selected.points.at(-1);draw();};
  locate.onclick=()=>{
    if (!navigator.geolocation) {result.textContent='GPS unavailable.';return;}
    locate.disabled=true;
    locate.textContent='Finding GPS…';
    navigator.geolocation.getCurrentPosition(p=>{
      if(!dialog.open)return;
      gps=p.coords; locate.disabled=!selected; locate.textContent='Refresh GPS';
      draw();
    },()=>{
      if(!dialog.open)return;
      locate.disabled=!selected; locate.textContent='Retry GPS';
      result.textContent='GPS unavailable or denied. No distance calculated.';
    },{enableHighAccuracy:true, timeout:12000, maximumAge:10000});
  };
};
