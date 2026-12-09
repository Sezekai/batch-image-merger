(function (root) {
  'use strict';
  // Overlay masks: which parts of a close-up show. Shared word for word by the preview (in the window)
  // and the export (in the engine), so what you see erased is exactly what gets saved.
  //
  // A mask is a Float32Array (w × h, 0 = hidden, 1 = shown) for the close-up drawn at `sc` × its
  // source size. Ops are kept in source pixels:
  //   brush:  { t:'brush', m:'erase'|'restore', r, h (hardness 0–1), o (opacity 0–1), f (flow 0–1), pts }
  //   area:   { t:'poly',  m:'cut'|'restore', pts, s (soft edge, source px), o (opacity 0–1) }
  // Brushes work like Photoshop's: each dab is solid out to hardness × radius and fades to nothing at the
  // radius; flow is how much each dab adds; opacity is the most one stroke can do.

  // soft edges round the close-up (feather in px at this size)
  function edgeMask(w, h, f) {
    const m = new Float32Array(w * h);
    if (!(f > 0.5)) { m.fill(1); return m; }
    for (let y = 0; y < h; y++) {
      const dy = Math.min(y + 0.5, h - y - 0.5);
      for (let x = 0; x < w; x++) {
        const d = Math.min(x + 0.5, w - x - 0.5, dy);
        m[y * w + x] = d >= f ? 1 : d / f;
      }
    }
    return m;
  }

  // dab centres along a stroke, in source px. Spacing depends only on the brush size, so the preview
  // and the full-size export put down the same dabs.
  function dabs(op) {
    const pts = op.pts || [];
    if (!pts.length) return [];
    const sp = Math.max(0.25, op.r * 0.12);
    const out = [pts[0]];
    let carry = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const len = Math.hypot(bx - ax, by - ay);
      if (!len) continue;
      let t = sp - carry;
      while (t <= len) { out.push([ax + ((bx - ax) * t) / len, ay + ((by - ay) * t) / len]); t += sp; }
      carry = len - (t - sp);
    }
    if (pts.length > 1) out.push(pts[pts.length - 1]);
    return out;
  }
  const smooth = (t) => t * t * (3 - 2 * t);

  // the stroke's own coverage (0–1) into acc, inside its box; returns the box
  function brushCoverage(op, sc, w, h, acc) { return addDabs(acc, dabs(op), op, sc, w, h); }
  // add some of a stroke's dabs (in order) to acc; returns the box they touched
  function addDabs(acc, list, op, sc, w, h) {
    const hard = op.h == null ? 0.7 : Math.max(0, Math.min(1, op.h));
    const flow = op.f == null ? 1 : Math.max(0.01, Math.min(1, op.f));
    let R = op.r * sc, gain = 1;
    if (R < 0.7) { gain = (R / 0.7) * (R / 0.7); R = 0.7; } // tiny brushes at preview size: same total amount
    const inner = R * hard, span = Math.max(1e-6, R - inner);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (const [sx, sy] of list) {
      const cx = sx * sc, cy = sy * sc;
      const ax = Math.max(0, Math.floor(cx - R)), bx = Math.min(w - 1, Math.ceil(cx + R));
      const ay = Math.max(0, Math.floor(cy - R)), by = Math.min(h - 1, Math.ceil(cy + R));
      if (ax > bx || ay > by) continue;
      if (ax < x0) x0 = ax; if (ay < y0) y0 = ay; if (bx > x1) x1 = bx; if (by > y1) y1 = by;
      for (let y = ay; y <= by; y++) {
        const dy = y + 0.5 - cy, row = y * w, R2 = R * R;
        for (let x = ax; x <= bx; x++) {
          const dx = x + 0.5 - cx, d2 = dx * dx + dy * dy;
          if (d2 >= R2) continue;
          const d = Math.sqrt(d2);
          const a = (d <= inner ? 1 : smooth((R - d) / span)) * flow * gain;
          const i = row + x;
          acc[i] += a * (1 - acc[i]);
        }
      }
    }
    return x1 < 0 ? null : [x0, y0, x1, y1];
  }

  // an area: filled with 4 × 4 samples per pixel, then softened
  function polyCoverage(op, sc, w, h, acc) {
    const P = (op.pts || []).map(([x, y]) => [x * sc, y * sc]);
    if (P.length < 3) return null;
    let x0 = Math.max(0, Math.floor(Math.min(...P.map((p) => p[0])))), x1 = Math.min(w - 1, Math.ceil(Math.max(...P.map((p) => p[0]))));
    let y0 = Math.max(0, Math.floor(Math.min(...P.map((p) => p[1])))), y1 = Math.min(h - 1, Math.ceil(Math.max(...P.map((p) => p[1]))));
    if (x0 > x1 || y0 > y1) return null;
    const S = 4, xs = [];
    for (let y = y0; y <= y1; y++) {
      for (let s = 0; s < S; s++) {
        const yy = y + (s + 0.5) / S;
        xs.length = 0;
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          const [ax, ay] = P[j], [bx, by] = P[i];
          if ((ay <= yy) !== (by <= yy)) xs.push(ax + ((yy - ay) * (bx - ax)) / (by - ay));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          for (let s2 = 0; s2 < S; s2++) {
            const off = (s2 + 0.5) / S;
            const from = Math.max(x0, Math.ceil(xs[k] - off)), to = Math.min(x1, Math.floor(xs[k + 1] - off));
            for (let x = from; x <= to; x++) acc[y * w + x] += 1 / (S * S);
          }
        }
      }
    }
    const soft = (op.s || 0) * sc;
    if (soft > 0.5) {
      const r = Math.max(1, Math.round(soft / 2));
      x0 = Math.max(0, x0 - soft * 1.6 | 0); y0 = Math.max(0, y0 - soft * 1.6 | 0); x1 = Math.min(w - 1, (x1 + soft * 1.6) | 0); y1 = Math.min(h - 1, (y1 + soft * 1.6) | 0);
      for (let pass = 0; pass < 3; pass++) boxBlur(acc, w, x0, y0, x1, y1, r);
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x; if (acc[i] > 1) acc[i] = 1; }
    return [x0, y0, x1, y1];
  }
  function boxBlur(a, w, x0, y0, x1, y1, r) {
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, tmp = new Float32Array(Math.max(bw, bh)), n = 2 * r + 1;
    for (let y = y0; y <= y1; y++) {
      let s = 0; const row = y * w;
      for (let k = -r; k <= r; k++) { const x = Math.min(x1, Math.max(x0, x0 + k)); s += a[row + x]; }
      for (let x = x0; x <= x1; x++) {
        tmp[x - x0] = s / n;
        const add = Math.min(x1, x + r + 1), sub = Math.max(x0, x - r);
        s += a[row + add] - a[row + sub];
      }
      for (let x = x0; x <= x1; x++) a[row + x] = tmp[x - x0];
    }
    for (let x = x0; x <= x1; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) { const y = Math.min(y1, Math.max(y0, y0 + k)); s += a[y * w + x]; }
      for (let y = y0; y <= y1; y++) {
        tmp[y - y0] = s / n;
        const add = Math.min(y1, y + r + 1), sub = Math.max(y0, y - r);
        s += a[add * w + x] - a[sub * w + x];
      }
      for (let y = y0; y <= y1; y++) a[y * w + x] = tmp[y - y0];
    }
  }

  // apply one op to a mask. scratch: a zeroed Float32Array of the same size (left zeroed again)
  function applyOp(mask, op, w, h, sc, scratch) {
    const acc = scratch || new Float32Array(w * h);
    const box = op.t === 'poly' ? polyCoverage(op, sc, w, h, acc) : brushCoverage(op, sc, w, h, acc);
    if (!box) return;
    const o = op.o == null ? 1 : Math.max(0, Math.min(1, op.o));
    const restore = op.m === 'restore';
    const [x0, y0, x1, y1] = box;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x, a = acc[i] * o;
      acc[i] = 0;
      if (!a) continue;
      mask[i] = restore ? mask[i] + (1 - mask[i]) * a : mask[i] * (1 - a);
    }
  }
  // while painting: the mask inside box = the mask before the stroke, with the stroke so far
  function mixStroke(mask, before, acc, box, op, w) {
    const o = op.o == null ? 1 : Math.max(0, Math.min(1, op.o));
    const restore = op.m === 'restore';
    const [x0, y0, x1, y1] = box;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x, a = acc[i] * o, b = before[i];
      mask[i] = restore ? b + (1 - b) * a : b * (1 - a);
    }
  }
  function layerMask(ops, w, h, sc, feather) {
    const mask = edgeMask(w, h, feather), scratch = new Float32Array(w * h);
    for (const op of ops || []) applyOp(mask, op, w, h, sc, scratch);
    return mask;
  }

  const api = { edgeMask, applyOp, layerMask, dabs, addDabs, mixStroke };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OVM = api;
})(typeof window !== 'undefined' ? window : globalThis);
