// @ts-check
// Minimal MP4/MOV reader: finds the video track, its decoder configuration and every
// frame's real timestamp. Handles ordinary files and the fragmented files MediaRecorder
// writes. Media data is not loaded here, so long clips do not fill memory.
// Anything it does not understand throws, and the caller uses the slower fallback.

/** @typedef {{offset:number,size:number,time:number,key:boolean}} Sample time in milliseconds */

const text = (/** @type {DataView} */ v, /** @type {number} */ o) =>
  String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));

/** @param {DataView} v @param {number} from @param {number} to */
function boxes(v, from, to) {
  const list = [];
  for (let o = from; o + 8 <= to;) {
    let size = v.getUint32(o), head = 8;
    if (size === 1) { size = Number(v.getBigUint64(o + 8)); head = 16; }
    if (size === 0) size = to - o;
    if (size < head || o + size > to) throw new Error('Damaged MP4 structure');
    list.push({ type: text(v, o + 4), start: o + head, end: o + size });
    o += size;
  }
  return list;
}

/** @param {DataView} v @param {{start:number,end:number}} parent @param {string[]} path */
function find(v, parent, ...path) {
  let at = parent;
  for (const type of path) {
    const next = boxes(v, at.start, at.end).find((b) => b.type === type);
    if (!next) return null;
    at = next;
  }
  return at;
}

const hex = (/** @type {number} */ n) => n.toString(16).padStart(2, '0');

/** @param {DataView} v @param {{start:number,end:number}} stsd */
function decoderConfig(v, stsd) {
  const entry = boxes(v, stsd.start + 8, stsd.end)[0];
  if (!entry) throw new Error('No video description');
  const inner = boxes(v, entry.start + 78, entry.end);
  const wanted = { avc1: 'avcC', avc3: 'avcC', hvc1: 'hvcC', hev1: 'hvcC' }[entry.type];
  const box = inner.find((b) => b.type === wanted);
  if (!box) throw new Error(`Unsupported video format: ${entry.type}`);
  const description = new Uint8Array(v.buffer.slice(v.byteOffset + box.start, v.byteOffset + box.end));
  let codec;
  if (wanted === 'avcC') {
    codec = `${entry.type}.${hex(description[1])}${hex(description[2])}${hex(description[3])}`;
  } else {
    const profile = description[1];
    let compat = 0;
    for (let i = 0; i < 32; i++) if ((v.getUint32(box.start + 2) >>> i) & 1) compat |= 1 << (31 - i);
    const limits = Array.from(description.subarray(6, 12));
    while (limits.length && limits[limits.length - 1] === 0) limits.pop();
    codec = [entry.type, ['', 'A', 'B', 'C'][profile >> 6] + (profile & 31), (compat >>> 0).toString(16),
      (profile & 32 ? 'H' : 'L') + description[12], ...limits.map((n) => n.toString(16))].join('.');
  }
  return { codec, description, codedWidth: v.getUint16(entry.start + 24), codedHeight: v.getUint16(entry.start + 26) };
}

/** Clockwise turn from the track matrix. @param {DataView} v @param {number} o */
function rotation(v, o) {
  const a = v.getInt32(o) / 65536, b = v.getInt32(o + 4) / 65536;
  const c = v.getInt32(o + 12) / 65536, d = v.getInt32(o + 16) / 65536;
  const turn = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]]
    .findIndex((m) => [a, b, c, d].every((x, i) => Math.abs(x - m[i]) < 0.01));
  if (turn < 0) throw new Error('Unsupported video transform');
  return turn * 90;
}

/** @param {Blob} blob */
export async function readMp4(blob) {
  /** @type {{type:string,offset:number,view:DataView}[]} */
  const top = [];
  for (let o = 0; o + 8 <= blob.size;) {
    const head = new DataView(await blob.slice(o, o + 16).arrayBuffer());
    let size = head.getUint32(0);
    const type = text(head, 4);
    if (o === 0 && !['ftyp', 'styp', 'moov', 'wide', 'free', 'skip', 'mdat'].includes(type)) throw new Error('Not an MP4 file');
    if (size === 1) size = Number(head.getBigUint64(8));
    if (size === 0) size = blob.size - o;
    if (size < 8) throw new Error('Damaged MP4 structure');
    if (type === 'moov' || type === 'moof') {
      top.push({ type, offset: o, view: new DataView(await blob.slice(o, o + size).arrayBuffer()) });
    }
    o += size;
  }
  const moov = top.find((b) => b.type === 'moov');
  if (!moov) throw new Error('No movie header');
  const v = moov.view, root = { start: 8, end: v.byteLength };

  const trak = boxes(v, root.start, root.end).filter((b) => b.type === 'trak').find((t) => {
    const h = find(v, t, 'mdia', 'hdlr');
    return h && text(v, h.start + 8) === 'vide';
  });
  if (!trak) throw new Error('No video track');
  const need = (/** @type {string[]} */ ...path) => {
    const b = find(v, trak, ...path);
    if (!b) throw new Error(`Missing ${path.at(-1)}`);
    return b;
  };
  const tkhd = need('tkhd'), long = v.getUint8(tkhd.start) === 1;
  const trackId = v.getUint32(tkhd.start + (long ? 20 : 12));
  const turn = rotation(v, tkhd.start + (long ? 52 : 40));
  const mdhd = need('mdia', 'mdhd');
  const timescale = v.getUint32(mdhd.start + (v.getUint8(mdhd.start) === 1 ? 20 : 12));
  const stbl = need('mdia', 'minf', 'stbl');
  const config = decoderConfig(v, need('mdia', 'minf', 'stbl', 'stsd'));

  // Edit list: one plain edit, optionally after an empty one. Retimed clips are refused,
  // because their stored timestamps are not the times the player shows.
  let shift = 0;
  const elst = find(v, trak, 'edts', 'elst');
  if (elst) {
    const mvhd = find(v, root, 'mvhd');
    const movieScale = mvhd ? v.getUint32(mvhd.start + (v.getUint8(mvhd.start) === 1 ? 20 : 12)) : timescale;
    const wide = v.getUint8(elst.start) === 1, count = v.getUint32(elst.start + 4);
    let real = 0;
    for (let i = 0, o = elst.start + 8; i < count; i++, o += wide ? 20 : 12) {
      const length = wide ? Number(v.getBigUint64(o)) : v.getUint32(o);
      const media = wide ? Number(v.getBigInt64(o + 8)) : v.getInt32(o + 4);
      const rate = v.getInt32(o + (wide ? 16 : 8));
      if (media === -1 && !real) { shift += (length / movieScale) * 1000; continue; }
      if (++real > 1 || rate !== 65536) throw new Error('This clip has been retimed or edited');
      shift -= (media / timescale) * 1000;
    }
  }

  /** @type {Sample[]} */
  const samples = [];
  const push = (/** @type {number} */ offset, /** @type {number} */ size, /** @type {number} */ dts, /** @type {number} */ cts, /** @type {boolean} */ key) =>
    samples.push({ offset, size, time: ((dts + cts) / timescale) * 1000 + shift, key });

  // Ordinary sample tables.
  const table = (/** @type {string} */ type) => find(v, stbl, type);
  const stsz = table('stsz');
  const count = stsz ? v.getUint32(stsz.start + 8) : 0;
  if (stsz && count) {
    const stts = table('stts'), stsc = table('stsc'), stco = table('stco'), co64 = table('co64');
    const chunks = stco ?? co64;
    if (!stts || !stsc || !chunks) throw new Error('Incomplete sample tables');
    const fixed = v.getUint32(stsz.start + 4);
    const ctts = table('ctts'), stss = table('stss');
    const keys = stss ? new Set(Array.from({ length: v.getUint32(stss.start + 4) }, (_, i) => v.getUint32(stss.start + 8 + i * 4) - 1)) : null;
    const signed = ctts && v.getUint8(ctts.start) === 1;
    let i = 0, dts = 0, ti = 0, tLeft = v.getUint32(stts.start + 8), ci = 0, cLeft = ctts ? v.getUint32(ctts.start + 8) : 0, run = 0;
    const runs = v.getUint32(stsc.start + 4), chunkCount = v.getUint32(chunks.start + 4);
    for (let chunk = 0; chunk < chunkCount && i < count; chunk++) {
      while (run + 1 < runs && v.getUint32(stsc.start + 8 + (run + 1) * 12) <= chunk + 1) run++;
      let offset = stco ? v.getUint32(chunks.start + 8 + chunk * 4) : Number(v.getBigUint64(chunks.start + 8 + chunk * 8));
      for (let k = v.getUint32(stsc.start + 12 + run * 12); k > 0 && i < count; k--, i++) {
        const size = fixed || v.getUint32(stsz.start + 12 + i * 4);
        let cts = 0;
        if (ctts) {
          while (cLeft === 0) cLeft = v.getUint32(ctts.start + 8 + ++ci * 8);
          const o = ctts.start + 12 + ci * 8;
          cts = signed ? v.getInt32(o) : v.getUint32(o);
          cLeft--;
        }
        push(offset, size, dts, cts, !keys || keys.has(i));
        while (tLeft === 0) tLeft = v.getUint32(stts.start + 8 + ++ti * 8);
        dts += v.getUint32(stts.start + 12 + ti * 8);
        tLeft--;
        offset += size;
      }
    }
  }

  // Fragments.
  const mvex = find(v, root, 'mvex');
  const trex = mvex && boxes(v, mvex.start, mvex.end).find((b) => b.type === 'trex' && v.getUint32(b.start + 4) === trackId);
  const base = trex ? [8, 12, 16, 20].map((o) => v.getUint32(trex.start + o)) : [1, 0, 0, 0];
  let next = 0;
  for (const { type, offset: moof, view: m } of top) {
    if (type !== 'moof') continue;
    let dataEnd = moof;
    for (const traf of boxes(m, 8, m.byteLength).filter((b) => b.type === 'traf')) {
      const parts = boxes(m, traf.start, traf.end);
      const tfhd = parts.find((b) => b.type === 'tfhd');
      if (!tfhd) throw new Error('Damaged fragment');
      const flags = m.getUint32(tfhd.start) & 0xffffff, ours = m.getUint32(tfhd.start + 4) === trackId;
      let o = tfhd.start + 8, from = flags & 0x20000 ? moof : dataEnd;
      if (flags & 1) { from = Number(m.getBigUint64(o)); o += 8; }
      if (flags & 2) o += 4;
      let [, duration, size, sampleFlags] = base;
      if (flags & 8) { duration = m.getUint32(o); o += 4; }
      if (flags & 16) { size = m.getUint32(o); o += 4; }
      if (flags & 32) sampleFlags = m.getUint32(o);
      const tfdt = parts.find((b) => b.type === 'tfdt');
      if (ours && tfdt) next = m.getUint8(tfdt.start) === 1 ? Number(m.getBigUint64(tfdt.start + 4)) : m.getUint32(tfdt.start + 4);
      let at = from;
      for (const trun of parts.filter((b) => b.type === 'trun')) {
        const version = m.getUint8(trun.start), f = m.getUint32(trun.start) & 0xffffff, n = m.getUint32(trun.start + 4);
        let p = trun.start + 8, first = null;
        if (f & 1) { at = from + m.getInt32(p); p += 4; }
        if (f & 4) { first = m.getUint32(p); p += 4; }
        for (let i = 0; i < n; i++) {
          let d = duration, s = size, fl = i === 0 && first !== null ? first : sampleFlags, c = 0;
          if (f & 0x100) { d = m.getUint32(p); p += 4; }
          if (f & 0x200) { s = m.getUint32(p); p += 4; }
          if (f & 0x400) { fl = m.getUint32(p); p += 4; }
          if (f & 0x800) { c = version ? m.getInt32(p) : m.getUint32(p); p += 4; }
          if (ours) { push(at, s, next, c, !(fl & 0x10000)); next += d; }
          at += s;
        }
      }
      dataEnd = at;
    }
  }
  if (!samples.length) throw new Error('No video frames found');
  if (samples.some((s) => s.offset + s.size > blob.size)) throw new Error('The file is cut short');
  return { config, turn, samples };
}
