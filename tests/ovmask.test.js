// Overlay masks: the export uses the same code as the preview, so an erased area is erased in the file,
// and a stroke looks the same at preview size as at full size. Also: saved pictures are marked as ours.
const assert = require('assert'); const path = require('path'); const fs = require('fs'); const os = require('os');
const { Worker } = require('worker_threads'); const sharp = require('sharp');
const OVM = require('../engine/ovmask');
const G = require('../engine/geom');
(async () => {
  // scale: a soft brush and a soft area at 1× and 0.25× cover the same amount
  const ops = [
    { t: 'brush', m: 'erase', r: 40, h: 0.3, o: 0.8, f: 0.6, pts: [[50, 150], [350, 160], [380, 260]] },
    { t: 'brush', m: 'restore', r: 15, h: 1, o: 1, f: 1, pts: [[200, 155]] },
    { t: 'poly', m: 'cut', pts: [[20, 20], [140, 30], [100, 110], [30, 90]], s: 12, o: 1 },
  ];
  const big = OVM.layerMask(ops, 400, 300, 1, 0), small = OVM.layerMask(ops, 100, 75, 0.25, 0);
  let diff = 0;
  for (let y = 0; y < 75; y++) for (let x = 0; x < 100; x++) {
    let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += big[(y * 4 + j) * 400 + x * 4 + i];
    diff += Math.abs(s / 16 - small[y * 100 + x]);
  }
  diff /= 7500;
  assert.ok(diff < 0.02, 'preview-size mask differs from full size by ' + diff.toFixed(4));
  // opacity caps a stroke; restoring brings it back
  const m = OVM.layerMask([{ t: 'brush', m: 'erase', r: 30, h: 1, o: 0.5, f: 1, pts: [[100, 100], [200, 100]] }], 300, 200, 1, 0);
  assert.ok(Math.abs(m[100 * 300 + 150] - 0.5) < 0.01, 'opacity 50% leaves half: ' + m[100 * 300 + 150]);
  // painting live, dab by dab, ends up exactly like the saved stroke
  const op = { t: 'brush', m: 'erase', r: 20, h: 0.5, o: 0.9, f: 0.4, pts: [[10, 10], [60, 40], [120, 30]] };
  const ref = OVM.layerMask([op], 160, 80, 1, 0);
  const live = new Float32Array(160 * 80).fill(1), before = live.slice(), acc = new Float32Array(160 * 80);
  const all = OVM.dabs(op);
  for (let i = 0; i < all.length; i += 3) { const box = OVM.addDabs(acc, all.slice(i, i + 3), op, 1, 160, 80); if (box) OVM.mixStroke(live, before, acc, box, op, 160); }
  let md = 0; for (let i = 0; i < ref.length; i++) md = Math.max(md, Math.abs(ref[i] - live[i]));
  assert.ok(md < 1e-5, 'live painting differs: ' + md);
  console.log('mask maths ok');

  // the export: an erased close-up shows the wide shot through the hole
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-ov-'));
  const base = path.join(dir, 'base.png'), close = path.join(dir, 'close.png'), out = path.join(dir, 'out.png');
  await sharp({ create: { width: 800, height: 600, channels: 3, background: '#ffffff' } }).png().toFile(base);
  await sharp({ create: { width: 400, height: 300, channels: 3, background: '#ff0000' } }).png().toFile(close);
  const w = new Worker(path.join(__dirname, '../engine/worker.js'), { workerData: { cacheDir: path.join(dir, 'cache') } });
  let n = 0; const pend = new Map();
  w.on('message', (msg) => { if (msg.progress) return; const p = pend.get(msg.id); pend.delete(msg.id); msg.ok ? p.res(msg.result) : p.rej(new Error(msg.error)); });
  const call = (o, args) => new Promise((res, rej) => { const id = ++n; pend.set(id, { res, rej }); w.postMessage({ id, op: o, args }); });
  const L = { file: close, w: 400, h: 300, mtime: 1, m: G.Tr(200, 150), opacity: 1, gains: null, feather: 0,
    ops: [{ t: 'brush', m: 'erase', r: 50, h: 1, o: 1, f: 1, pts: [[100, 150], [300, 150]] }, { t: 'poly', m: 'cut', pts: [[0, 0], [60, 0], [60, 60], [0, 60]], o: 1 }] };
  await call('renderOverlay', { base: { file: base, w: 800, h: 600 }, layers: [L], k: 1, out: { path: out, format: 'png', pngLevel: 1 } });
  const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => [...data.slice((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
  assert.deepEqual(px(400, 300), [255, 255, 255], 'the brushed line is erased in the file');
  assert.deepEqual(px(220, 170), [255, 255, 255], 'the erased area is erased in the file');
  assert.deepEqual(px(400, 400), [255, 0, 0], 'the rest of the close-up is still there');
  // saved pictures carry the mark, so a scan of their folder leaves them out
  fs.copyFileSync(base, path.join(dir, 'a.png')); fs.copyFileSync(close, path.join(dir, 'b.png'));
  const sc = await call('scan', { dir, exclude: [], excludeRe: ['^close\\.png$'] });
  const names = sc.files.map((f) => f.file).sort();
  assert.deepEqual(names, ['a.png', 'b.png', 'base.png'], 'scan left out our own picture and the name pattern: ' + names);
  await w.terminate();
  console.log('overlay export ok');
})().catch((e) => { console.error(e); process.exit(1); });
