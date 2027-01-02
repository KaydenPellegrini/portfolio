'use strict';

// Render only the selected columns. The preview and exported PNG use the same pixels.
window.fairwayCardImage = function (round, game) {
  const { names, holes } = round;
  const dialog = document.createElement('dialog');
  dialog.className = 'card-image';
  dialog.setAttribute('aria-label', 'Scorecard image');
  dialog.innerHTML = `
    <div class="row">
      <select aria-label="Players on scorecard"></select>
      <button type="button">Close</button>
    </div>
    <button class="preview" aria-label="Show scorecard without controls"><img alt=""></button>
    <small>Tap the card to hide or show controls.</small>
    <div class="actions">
      <a>Save image</a>
      <button class="primary" hidden>Share</button>
    </div>
    <small role="status"></small>`;
  const select = dialog.querySelector('select');
  const preview = dialog.querySelector('.preview');
  const image = preview.querySelector('img');
  const save = dialog.querySelector('a');
  const share = dialog.querySelector('.primary');
  const status = dialog.querySelector('[role=status]');
  const choices = [];
  function choice(label, players) {
    select.add(new Option(label, String(choices.length)));
    choices.push(players);
  }
  if (names.length === 2) choice('Both players', [0, 1]);
  names.forEach((name, i) => choice(name, [i]));
  if (names.length > 2) {
    names.forEach((name, i) => {
      for (let j = i + 1; j < names.length; j++) choice(name + ' & ' + names[j], [i, j]);
    });
  }
  select.disabled = names.length === 1;

  let file, url;
  function render() {
    const players = choices[select.selectedIndex];
    const label = players.map(i => names[i]).join(' & ');
    const canvas = drawCard(players);
    status.textContent = '';
    share.hidden = true;
    save.removeAttribute('href');
    image.removeAttribute('src');
    canvas.toBlob(blob => {
      if (!dialog.open || players !== choices[select.selectedIndex]) return;
      if (!blob) {
        status.textContent = 'Could not create the image. Try again.';
        return;
      }
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      image.src = save.href = url;
      image.alt = round.venue + ' scorecard for ' + label;
      save.download = ['Fairway', label, round.date].filter(Boolean).join('-').replace(/[^\p{L}\p{N}-]+/gu, '-') + '.png';
      file = new File([blob], save.download, { type: 'image/png' });
      share.hidden = !navigator.share || !navigator.canShare?.({ files: [file] });
    });
  }
  share.onclick = async () => {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Sharing unavailable. Use Save image instead.';
    }
  };
  select.onchange = render;
  preview.onclick = () => {
    const clean = dialog.classList.toggle('clean');
    preview.setAttribute('aria-label', clean ? 'Show controls' : 'Show scorecard without controls');
  };
  dialog.querySelector('.row button').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (url) URL.revokeObjectURL(url);
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
  render();

  function drawCard(players) {
    const canvas = document.createElement('canvas');
    const row = holes.length === 9 ? 36 : 24;
    const bottom = 150 + holes.length * row;
    canvas.width = 360 * 3;
    canvas.height = (bottom + 82) * 3;
    const ctx = canvas.getContext('2d');
    ctx.scale(3, 3);
    const cream = '#fff4da', gold = '#f1c485', muted = '#b5c9bf';
    function text(value, x, y, size, color = cream, max = 90, font = '600 system-ui', align = 'center') {
      const [weight, family] = font.split(' ');
      ctx.font = weight + ' ' + size + 'px ' + family;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, max);
    }
    // A sunset green, echoing the Fairway home screen.
    const sky = ctx.createLinearGradient(0, 0, 0, 118);
    sky.addColorStop(0, '#101f21');
    sky.addColorStop(0.7, '#305349');
    sky.addColorStop(1, '#bd895b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 360, 118);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(300, 80, 27, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#214b3c';
    ctx.fill(new Path2D('M0 93 Q90 112 178 98 T360 74 V118 H0Z'));
    ctx.fillStyle = '#102a24';
    ctx.fill(new Path2D('M0 111 Q80 94 165 108 T360 87 V118 H0Z'));
    ctx.fillStyle = cream;
    ctx.fillRect(315, 25, 1.5, 72);
    ctx.fillStyle = gold;
    ctx.fill(new Path2D('M315 25 L290 33 L315 41Z'));
    text('F A I R W A Y', 18, 22, 12, gold, 150, '600 serif', 'left');
    text(round.venue, 17, 52, 26, cream, 245, '500 serif', 'left');
    text([game, round.date].filter(Boolean).join('  ·  '), 18, 79, 13, cream, 240, '500 system-ui', 'left');

    const centers = players.length === 1 ? [230] : [163, 285];
    ctx.fillStyle = '#102a24';
    ctx.fillRect(0, 118, 360, 32);
    text('HOLE', 30, 134, 11, muted);
    text('PAR', 80, 134, 11, muted);
    players.forEach((j, k) => text(names[j], centers[k], 134, 16, gold, players.length === 1 ? 226 : 114));
    holes.forEach((hole, i) => {
      const top = 150 + i * row, y = top + row / 2;
      ctx.fillStyle = i % 2 ? '#192627' : '#111d1f';
      ctx.fillRect(0, top, 360, row);
      text(i + 1, 30, y, 14, muted);
      text(hole.par, 80, y, 15, gold);
      players.forEach((j, k) => text(hole.s[j], centers[k], y, 17));
    });
    const sum = values => values.reduce((a, b) => a + b, 0);
    const par = sum(holes.map(h => h.par));
    ctx.fillStyle = '#103b30';
    ctx.fillRect(0, bottom, 360, 82);
    ctx.fillStyle = gold;
    ctx.fillRect(0, bottom, 360, 1);
    text('Total', 30, bottom + 29, 14);
    text(par, 80, bottom + 29, 20, gold);
    text('TO PAR', 52, bottom + 59, 11, muted);
    players.forEach((j, k) => {
      const strokes = sum(holes.map(h => h.s[j]));
      const diff = strokes - par;
      text(strokes, centers[k], bottom + 29, 27);
      text(diff === 0 ? 'E' : diff > 0 ? '+' + diff : diff, centers[k], bottom + 59, 16, gold);
    });
    return canvas;
  }
};
