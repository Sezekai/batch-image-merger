// ---------- sets: adding, scanning, the list on the left ----------
// A folder needs at least two pictures to make anything, so a set always has two or more.
const MIN_IMAGES = 2;
async function addFolders(paths, opts = {}) {
  if (!paths || !paths.length) return;
  const kind = opts.kind || UI.tab;
  const dirs = await api.engine('listDirs', { roots: paths, minImages: MIN_IMAGES });
  // a folder added with folders inside it is remembered, so new folders that appear in it later become sets too
  if (!opts.quiet) {
    P.roots = P.roots || [];
    for (const p of paths) {
      const lp = p.toLowerCase();
      const under = dirs.filter((d) => d.toLowerCase() !== lp && d.toLowerCase().startsWith(lp + (lp.endsWith('\\') || lp.endsWith('/') ? '' : sep(p)))).length;
      if (under && !P.roots.some((r) => r.kind === kind && r.path.toLowerCase() === lp)) P.roots.push({ path: p, kind });
      // adding a folder again puts it back even if it was taken off the list by hand before
      if (P.ignored) P.ignored = P.ignored.filter((x) => !(x.kind === kind && (x.path.toLowerCase() === lp || x.path.toLowerCase().startsWith(lp + sep(p)))));
    }
  }
  const have = new Set(P.sets.filter((s) => kindOf(s) === kind).map((s) => s.path.toLowerCase()));
  const ignored = new Set((P.ignored || []).filter((x) => x.kind === kind).map((x) => x.path.toLowerCase()));
  const fresh = dirs.filter((d) => !have.has(d.toLowerCase()) && !ignored.has(d.toLowerCase())).sort(coll.compare);
  if (!fresh.length) {
    if (!opts.quiet) {
      // the folders are already sets: check them for new pictures now
      const known = P.sets.filter((s) => kindOf(s) === kind && dirs.some((d) => d.toLowerCase() === s.path.toLowerCase()));
      for (const s of known) await scanSet(s);
      toast(dirs.length ? `Those folders are already in the list${known.length ? ', so they were checked for new pictures' : ''}` : 'No folders with two or more pictures found there');
    }
    saveProject();
    return [];
  }
  const made = fresh.map((d) => ({ id: uid(), kind, path: d, name: baseName(d), items: [], overrides: {}, manualName: '', exported: null, missing: false, scanned: false }));
  P.sets.push(...made);
  if (!opts.quiet && (!curSet() || kindOf(curSet()) !== UI.tab) && kind === UI.tab) { P.cur = made[0].id; UI.sel = new Set([P.cur]); }
  saveProject();
  drawSets(); drawAll();
  const job = jobStart({ label: opts.quiet ? 'Adding new folders' : 'Reading the new folders', short: 'Reading', total: made.length });
  let n = 0;
  for (const s of made) { job.update({ done: n, extra: s.name }); await scanSet(s); n++; }
  const kept = made.filter((s) => getSet(s.id)).length;
  job.finish({ message: `${kept} set${kept === 1 ? '' : 's'} added${kind !== UI.tab ? ` to ${TABNAME[kind]}` : ''}` });
  toast(`Added ${kept} set${kept === 1 ? '' : 's'}${opts.quiet ? ` from new folders${kind !== UI.tab ? ` in ${TABNAME[kind]}` : ''}` : ''}`, 'ok');
  watchFolders();
  return made;
}
const sep = (p) => (p.includes('\\') ? '\\' : '/');
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// names this set saves under in its own folder, with or without " (2)" and so on
function ownNamePatterns(set) {
  try {
    const e = eff(set);
    if (e.saveMode !== 'inside') return [];
    const names = new Set([set.manualName, e.nameMode === 'folder' ? set.name : null, set.items.length ? previewName(set) : null].filter(Boolean));
    return [...names].map((n) => `^${escRe(n)}( \\(\\d+\\))?\\.(jpe?g|png)$`);
  } catch { return []; }
}
async function scanSet(set, quiet = true) {
  if (!getSet(set.id)) return;
  const known = {};
  for (const it of set.items) if (!it.blank) known[it.file] = { size: it.size, mtime: it.mtime, w: it.w, h: it.h };
  // never treat a merged result as an input: anything exported before, anything this app saved
  // (marked inside the file), or a name this set saves under
  const r = await api.engine('scan', { dir: set.path, known, exclude: outputsOf(), excludeRe: ownNamePatterns(set) });
  if (!getSet(set.id)) return;
  set.scanned = true;
  dirtyStatus(set.id);
  if (r.missing) {
    // the folder is gone. If its drive is there, the folder was deleted or moved: take the set off.
    const drive = set.path.match(/^([a-z]:[\\/]|\\\\[^\\]+\\[^\\]+\\|\/)/i);
    if (drive && (await api.exists(drive[1]))) return autoRemove(set, 'its folder is gone');
    set.missing = true;
    saveProject(); drawSetRow(set);
    return;
  }
  set.missing = false;
  const byFile = new Map(r.files.map((f) => [f.file, f]));
  const kept = [];
  for (const it of set.items) {
    if (it.blank) { kept.push(it); continue; }
    const f = byFile.get(it.file);
    if (!f) continue; // removed from disk, or one of ours
    byFile.delete(it.file);
    if (f.err) { it.err = f.err; it.w = 0; }
    else { if (f.mtime !== it.mtime) it.bg = null; Object.assign(it, { w: f.w, h: f.h, size: f.size, mtime: f.mtime, err: null }); }
    kept.push(it);
  }
  const added = [...byFile.values()];
  for (const f of added) kept.push({ key: f.file, file: f.file, w: f.err ? 0 : f.w, h: f.err ? 0 : f.h, size: f.size, mtime: f.mtime, ex: false, err: f.err || null });
  const before = set.items.filter((i) => !i.blank).length;
  set.items = kept;
  const nowN = kept.filter((i) => !i.blank).length;
  if (nowN < MIN_IMAGES) return autoRemove(set, nowN ? 'only one picture is left in its folder' : 'its folder has no pictures left');
  if (added.length && before) log(`${set.name}: ${added.length} new picture${added.length === 1 ? '' : 's'} found`);
  if (nowN !== before) dirtyStatus(set.id);
  saveProject();
  if (set.id === P.cur) drawAll(); else { drawSetRow(set); drawExportBar(); drawBadges(); }
  if (!quiet) toast(`${set.name}: ${nowN} images`);
}

// sets whose folder is gone, or has fewer than two pictures, are taken off the list by themselves
const AUTOREM = [];
const autoRemoveToast = debounce(() => {
  const list = AUTOREM.splice(0);
  if (!list.length) return;
  toast(list.length === 1 ? `Took ${list[0].name} off the list: ${list[0].why}` : `Took ${list.length} sets off the list: their folders are gone or have fewer than two pictures. The log has the list.`);
  drawAll();
}, 600);
function autoRemove(set, why) {
  if (EXQ.cur === set.id) return; // never in the middle of saving it
  EXQ.queue = EXQ.queue.filter((x) => x !== set.id);
  P.sets = P.sets.filter((s) => s.id !== set.id);
  UI.sel.delete(set.id);
  if (P.cur === set.id) { const t = tabSets()[0]; P.cur = t ? t.id : null; if (P.cur) UI.sel.add(P.cur); }
  log(`Took ${set.name} off the list: ${why} (${set.path})`, 'w');
  AUTOREM.push({ name: set.name, why });
  saveProject();
  autoRemoveToast();
  watchFolders();
}

// ---------- finding new pictures and folders by themselves ----------
// The folders are watched while the app is open; a change is checked a moment after it settles.
// When the window comes back into focus, everything in this tab is checked too, in case a change was
// missed (network drives don't always say).
async function checkChanged(dirs) {
  const low = dirs.map((d) => d.toLowerCase().replace(/[\\/]+$/, ''));
  const hit = (p) => { const q = p.toLowerCase(); return low.some((d) => d === q || d.startsWith(q + sep(p)) || q.startsWith(d + sep(p))); };
  for (const s of P.sets.slice()) if (hit(s.path)) await scanSet(s);
  for (const r of P.roots || []) if (low.some((d) => d === r.path.toLowerCase() || d.startsWith(r.path.toLowerCase() + sep(r.path)))) await addFolders([r.path], { kind: r.kind, quiet: true });
}
api.onFsChanged((dirs) => { if (!EXQ.cur) checkChanged(dirs); else setTimeout(() => checkChanged(dirs), 3000); });
let lastFocusCheck = 0;
addEventListener('focus', async () => {
  if (Date.now() - lastFocusCheck < 15000 || !P.sets.length || busyJobs().some((j) => /Checking|Reading|Adding/.test(j.label))) return;
  lastFocusCheck = Date.now();
  for (const s of tabSets().slice()) await scanSet(s);
  for (const r of (P.roots || []).filter((x) => x.kind === UI.tab)) await addFolders([r.path], { kind: r.kind, quiet: true });
});
function watchFolders() {
  const roots = (P.roots || []).map((r) => r.path);
  const lr = roots.map((r) => r.toLowerCase());
  const sets = P.sets.map((s) => s.path).filter((p) => !lr.some((r) => p.toLowerCase().startsWith(r + sep(p))));
  api.watch({ recursive: [...new Set(roots)], single: [...new Set(sets)] });
}
// Projects from before 1.3.1 don't know which folders were added as parents. A parent whose every
// folder of pictures is already a set was almost certainly added that way, so it's remembered.
async function inferRoots() {
  if (P.rootsChecked) return;
  P.rootsChecked = true; P.roots = P.roots || [];
  const groups = new Map();
  for (const s of P.sets) { const k = kindOf(s) + '|' + dirName(s.path); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
  for (const [k, list] of groups) {
    if (list.length < 2) continue;
    const [kind, parent] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)];
    const dirs = await api.engine('listDirs', { roots: [parent], minImages: MIN_IMAGES });
    const have = new Set(list.map((s) => s.path.toLowerCase()));
    const direct = dirs.filter((d) => dirName(d).toLowerCase() === parent.toLowerCase());
    if (direct.length && direct.every((d) => have.has(d.toLowerCase()))) { P.roots.push({ path: parent, kind }); log(`Watching ${parent} for new folders (${TABNAME[kind]})`); }
  }
  saveProject();
}

async function rescanAll() {
  if (busyJobs().some((j) => j.label === 'Checking folders')) return toast('Already checking the folders');
  const list = P.sets.slice();
  const job = jobStart({ label: 'Checking folders', short: 'Checking', total: list.length + (P.roots || []).length });
  let n = 0;
  for (const s of list) { job.update({ done: n, extra: s.name }); await scanSet(s); n++; }
  for (const r of (P.roots || []).slice()) { job.update({ done: n, extra: baseName(r.path) }); await addFolders([r.path], { kind: r.kind, quiet: true }); n++; }
  job.finish({ message: `${list.length} folder${list.length === 1 ? '' : 's'}${(P.roots || []).length ? ` and ${P.roots.length} parent folder${P.roots.length === 1 ? '' : 's'}` : ''}`, next: null });
}

function selectSet(id, e) {
  const ids = visibleSets().map((s) => s.id);
  if (e && e.shiftKey && UI.lastSelSet) {
    const a = ids.indexOf(UI.lastSelSet), b = ids.indexOf(id);
    if (a >= 0 && b >= 0) { for (let i = Math.min(a, b); i <= Math.max(a, b); i++) UI.sel.add(ids[i]); }
  } else if (e && (e.ctrlKey || e.metaKey)) {
    if (UI.sel.has(id)) UI.sel.delete(id); else UI.sel.add(id);
    UI.lastSelSet = id;
  } else { UI.sel = new Set([id]); UI.lastSelSet = id; }
  if (!(e && (e.ctrlKey || e.metaKey) && !UI.sel.has(id))) { P.cur = id; UI.stick = statusFilter(); }
  UI.tile = null;
  saveProject();
  drawAll();
}
function stepSet(d) {
  const ids = visibleSets().map((s) => s.id);
  if (!ids.length) return;
  const i = ids.indexOf(P.cur);
  const n = ids[clamp((i < 0 ? 0 : i) + d, 0, ids.length - 1)];
  selectSet(n);
  const row = $(`#setlist [data-id="${n}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
}
const tabSets = () => P.sets.filter((s) => kindOf(s) === UI.tab);
const filteredSets = () => {
  const f = UI.filter.trim().toLowerCase(), sf = statusFilter();
  let l = tabSets();
  // the set you're on stays where it is until you move on, even once it's exported
  if (sf === 'done') l = l.filter((s) => isDone(s) || (s.id === P.cur && UI.stick === 'done'));
  else l = l.filter((s) => !isDone(s) || (s.id === P.cur && UI.stick === 'todo'));
  return f ? l.filter((s) => s.name.toLowerCase().includes(f) || s.path.toLowerCase().includes(f)) : l;
};
// Sets that share a parent folder are listed under it, in a group that can be folded away.
function groupedSets() {
  const list = filteredSets();
  const byParent = new Map();
  for (const s of list) { const p = dirName(s.path); if (!byParent.has(p)) byParent.set(p, []); byParent.get(p).push(s); }
  const out = [], seen = new Set();
  for (const s of list) {
    const p = dirName(s.path), g = byParent.get(p);
    if (g.length < 2) { out.push({ set: s }); continue; }
    if (seen.has(p)) continue;
    seen.add(p);
    out.push({ group: p, sets: g });
  }
  return out;
}
const folded = (p) => !!(UIP.folds && UIP.folds[p]) && !UI.filter.trim();
// the sets as they appear in the list, top to bottom (folded groups left out)
const visibleSets = () => groupedSets().flatMap((x) => (x.set ? [x.set] : folded(x.group) ? x.sets.filter((s) => s.id === P.cur) : x.sets));
function drawBadges() {
  for (const k of ['merge', 'freeform', 'overlay']) {
    const n = P.sets.filter((s) => kindOf(s) === k && s.scanned && !s.missing && setStatus(s) !== 'done').length;
    const b = $('#bdg-' + k); if (b) { b.textContent = n ? String(n) : ''; b.title = n ? `${n} set${n === 1 ? '' : 's'} not exported yet, or changed since` : ''; }
  }
}

async function removeSets(ids) {
  const list = P.sets.filter((s) => ids.includes(s.id));
  if (!list.length) return;
  const ok = await confirmBox(`Remove ${list.length} set${list.length === 1 ? '' : 's'} from the list?`, 'Nothing is deleted from your disk. You can add the folders again any time.', `Remove ${list.length} set${list.length === 1 ? '' : 's'}`);
  if (!ok) return;
  P.sets = P.sets.filter((s) => !ids.includes(s.id));
  // taken off by hand: a watched parent folder won't add these again (adding them yourself does)
  P.ignored = [...(P.ignored || []), ...list.filter((s) => (P.roots || []).some((r) => r.kind === kindOf(s) && s.path.toLowerCase().startsWith(r.path.toLowerCase()))).map((s) => ({ path: s.path, kind: kindOf(s) }))];
  ids.forEach((i) => UI.sel.delete(i));
  if (!getSet(P.cur)) { const t = tabSets()[0]; P.cur = t ? t.id : null; }
  saveProject(); drawAll(); watchFolders();
}

const STATUS = { new: ['', 'Not exported yet'], done: ['ok', 'Exported'], changed: ['warn', 'Changed since it was exported'], missing: ['bad', 'Folder not found'] };
function setRowHtml(s) {
  const st = setStatus(s), k = kindOf(s), xs = exportState(s.id);
  const n = s.items.filter((i) => !i.blank && !i.ex).length;
  const ov = Object.keys(s.overrides).length + (s.manualName ? 1 : 0);
  const extra = k === 'freeform' && s.ff ? ` · ${s.ff.placed.length} placed` : k === 'overlay' && s.ov && s.ov.base ? ` · ${s.ov.layers.length} close-up${s.ov.layers.length === 1 ? '' : 's'}` : '';
  return `<div class="sthumb" data-thumb="${s.id}"></div><div class="sinfo"><div class="sname" title="${esc(s.path)}">${esc(s.name)}</div>
    <div class="smeta">${xs ? `<span class="${xs.k}">${xs.t}</span> · ` : ''}${s.scanned ? `${n} image${n === 1 ? '' : 's'}${extra}` : 'Reading…'}${ov ? ` · <span title="Settings changed just for this set">${ov} own setting${ov === 1 ? '' : 's'}</span>` : ''}</div></div>
    <span class="dot ${STATUS[st][0]}" title="${STATUS[st][1]}"></span>`;
}
function drawSetRow(s) {
  const row = $(`#setlist [data-id="${s.id}"]`);
  if (!row) return;
  const html = setRowHtml(s);
  if (row._html === html) return;
  row.innerHTML = row._html = html;
  loadSetThumb(s, row);
}
function loadSetThumb(s, row) {
  const first = (kindOf(s) === 'overlay' && s.ov && s.ov.base && s.items.find((i) => i.file === s.ov.base)) || (kindOf(s) === 'merge' ? included(s) : s.items).find((i) => !i.blank && i.w);
  const el = $('.sthumb', row);
  if (!first || !el) return;
  thumbUrl(s, first).then((u) => { if (u) el.style.backgroundImage = `url("${u}")`; });
}
function drawSets() {
  const host = $('#setlist');
  const items = groupedSets();
  const all = tabSets();
  const n = all.length;
  $('#setcount').textContent = n ? `${n}` : '';
  drawBadges();
  // two lists: still to do, and exported (a set changed since it was exported goes back to To do)
  const done = all.filter(isDone).length, fv = statusFilter();
  const sf = $('#setstatus');
  sf.innerHTML = [['todo', 'To do', n - done], ['done', 'Exported', done]].map(([k, l, c]) => `<button data-sf="${k}" class="${fv === k ? 'on' : ''}">${l}<em>${c}</em></button>`).join('');
  sf.classList.toggle('hidden', !n);
  $$('[data-sf]', sf).forEach((b) => (b.onclick = () => setListTab(b.dataset.sf)));
  if (!n || !items.length) {
    host.innerHTML = !n ? `<div class="hint">${ic('folders')}${{ merge: 'Each folder becomes one set, which turns into one merged picture.', freeform: 'Each folder becomes one set. Its pictures’ subjects are cut out so you can arrange them freely.', overlay: 'Each folder becomes one set: a wide shot plus its close-ups, which are placed over it.' }[UI.tab]} Drag folders here, or use <b>Add folders</b>.${P.sets.length ? `<br><br><span class="faint">In the other tabs: ${['merge', 'freeform', 'overlay'].filter((k) => k !== UI.tab).map((k) => `${TABNAME[k]} ${P.sets.filter((s) => kindOf(s) === k).length}`).join(', ')}</span>` : ''}</div>`
      : UI.filter.trim() ? `<div class="hint">No ${fv === 'done' ? 'exported' : 'to-do'} sets match “${esc(UI.filter.trim())}”.</div>`
      : fv === 'done' ? `<div class="hint">${ic('check')}Nothing exported yet. Exported sets move here.</div>` : `<div class="hint">${ic('check')}All done: every set in ${TABNAME[UI.tab]} is exported. They’re under Exported.</div>`;
    $('#setsel').textContent = '';
    return;
  }
  // update only the rows that changed
  $$('.hint', host).forEach((h) => h.remove());
  const rows = new Map($$('.setrow', host).map((r) => [r.dataset.id, r]));
  const heads = new Map($$('.ghead', host).map((r) => [r.dataset.g, r]));
  let prev = null;
  const place = (el) => { const want = prev ? prev.nextSibling : host.firstChild; if (want !== el) host.insertBefore(el, want); prev = el; };
  const putRow = (s, depth) => {
    let r = rows.get(s.id);
    const html = setRowHtml(s);
    if (!r) {
      r = document.createElement('div'); r.className = 'setrow'; r.dataset.id = s.id;
      r.onclick = (e) => selectSet(r.dataset.id, e);
      r.oncontextmenu = setRowMenu;
      r.innerHTML = html; r._html = html;
      SETIO.observe(r);
    } else {
      rows.delete(s.id);
      if (r._html !== html) { r.innerHTML = html; r._html = html; if (r._thumbed) loadSetThumb(s, r); }
    }
    r.style.setProperty('--d', depth);
    const cls = `setrow ${s.id === P.cur ? 'cur' : ''} ${UI.sel.has(s.id) ? 'sel' : ''}`;
    if (r.className !== cls) r.className = cls;
    place(r);
  };
  for (const x of items) {
    if (x.set) { putRow(x.set, 0); continue; }
    let h = heads.get(x.group);
    if (!h) { h = document.createElement('div'); h.className = 'ghead'; h.dataset.g = x.group; h.onclick = () => { UIP.folds = Object.assign({}, UIP.folds, { [x.group]: !folded(x.group) }); saveUIP(); drawSets(); }; }
    else heads.delete(x.group);
    const sh = folded(x.group);
    const todo = x.sets.filter((s) => setStatus(s) !== 'done').length;
    const hh = `${ic('chev', 'ic tw')}${ic('folder')}<span class="nm" title="${esc(x.group)}">${esc(baseName(x.group))}</span><span class="n" title="${todo} not exported yet">${x.sets.length}${todo && todo < x.sets.length ? ` · ${todo} to do` : ''}</span>`;
    if (h._html !== hh) { h.innerHTML = hh; h._html = hh; }
    h.classList.toggle('shut', sh);
    place(h);
    for (const s of x.sets) if (!sh || s.id === P.cur) putRow(s, 1);
  }
  for (const r of rows.values()) { SETIO.unobserve(r); r.remove(); }
  for (const h of heads.values()) h.remove();
  $('#setsel').textContent = UI.sel.size > 1 ? `${UI.sel.size} selected` : '';
}
// thumbnails load when a row scrolls into view
const SETIO = new IntersectionObserver((ents) => ents.forEach((en) => {
  if (!en.isIntersecting) return;
  SETIO.unobserve(en.target); en.target._thumbed = true;
  const s = getSet(en.target.dataset.id); if (s) loadSetThumb(s, en.target);
}), { root: document.getElementById('setlist') });
function setRowMenu(e) {
  e.preventDefault();
  const s = getSet(this.dataset.id);
  if (!s) return;
  if (!UI.sel.has(s.id)) selectSet(s.id);
  const ids = [...UI.sel];
  ctxMenu(e.clientX, e.clientY, [
    { label: 'Show folder', run: () => api.openPath(s.path) },
    ...(s.exported ? [{ label: 'Show exported file', run: () => api.showItem(s.exported.path) }, { label: ids.length > 1 ? `Mark ${ids.length} sets as not exported` : 'Mark as not exported', run: () => { ids.forEach((id) => { const t = getSet(id); if (t) t.exported = null; dirtyStatus(id); }); saveProject(); drawAll(); } }] : []),
    { label: 'Check folder for changes', run: () => scanSet(s, false) },
    '-',
    ...['merge', 'freeform', 'overlay'].filter((k) => k !== UI.tab).map((k) => ({ label: `Move ${ids.length > 1 ? ids.length + ' sets' : ''} to ${TABNAME[k]}`.replace('  ', ' '), run: () => moveSets(ids, k) })),
    { label: ids.length > 1 ? `Clear own settings of ${ids.length} sets` : 'Clear this set’s own settings', run: () => ids.forEach((id) => change(id, 'Clear own settings', () => { const t = getSet(id); t.overrides = {}; t.manualName = ''; })) || drawAll() },
    { label: ids.length > 1 ? `Remove ${ids.length} sets from list` : 'Remove from list', run: () => removeSets(ids) },
  ]);
}
const statusFilter = () => { const v = UIP.doneFilter && UIP.doneFilter[UI.tab]; return v === 'done' ? 'done' : 'todo'; };
const isDone = (s) => setStatus(s) === 'done';
function setListTab(k) {
  UIP.doneFilter = Object.assign({}, UIP.doneFilter, { [UI.tab]: k }); saveUIP();
  UI.stick = null;
  const vis = filteredSets();
  if (!vis.some((s) => s.id === P.cur) && vis.length) { P.cur = vis[0].id; UI.sel = new Set([P.cur]); UI.tile = null; saveProject(); }
  drawAll();
}
function moveSets(ids, kind) {
  change(ids.length === 1 ? ids[0] : 'sets:' + ids.join(','), `Move to ${TABNAME[kind]}`, () => ids.forEach((id) => (getSet(id).kind = kind)));
  const left = tabSets()[0];
  P.cur = left ? left.id : null; UI.sel = new Set(P.cur ? [P.cur] : []);
  saveProject(); drawAll();
  toast(`Moved to ${TABNAME[kind]}. Press ${{ merge: 1, freeform: 2, overlay: 3 }[kind]} to go there.`, 'ok');
}
