// ---------- updates from inside the app (app-standards updates/UPDATES.md, kit 1) ----------
// The main process does the work (app/app-updater.js, copied from the kit unchanged). Here: asking first,
// the download as a job with the full progress display and Stop, then "Restart now" or "When I quit".
const UPD = { info: null, rel: null, checking: false, msg: '', job: null, ready: null, waiting: false, afterExport: false, told: null, hidden: null };
const vnum = (v) => String(v || '').replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
const vNewer = (a, b) => { const x = vnum(a), y = vnum(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const updErr = (e) => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

async function updCheck(manual) {
  if (UPD.checking || UPD.job) return;
  UPD.checking = true; updDraw();
  try {
    const r = await api.update.check();
    UPD.rel = r;
    UPD.msg = r.newer ? `Version ${r.version} is out (you have ${INFO.version}).` : `You have the newest version (${INFO.version}).`;
    if (r.newer && UPD.told !== r.version) {
      UPD.told = r.version;
      log(`Batch Image Merger ${r.version} is out.`);
      if (!manual) toast(`Batch Image Merger ${r.version} is out. Press Update in the status bar to get it.`);
    }
    if (manual && !r.newer) toast(UPD.msg, 'ok');
  } catch (e) {
    UPD.msg = `Couldn’t check for updates: ${updErr(e)}`;
    log(UPD.msg, 'w');
    if (manual) toast(UPD.msg, 'err');
  }
  UPD.checking = false;
  updDraw();
}
function updNotes(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/^#+\s*|\*\*/g, '').trim()).filter(Boolean).slice(0, 10);
  return lines.length ? `<div class="flist" style="font-family:var(--font);white-space:pre-wrap">${esc(lines.join('\n'))}</div>` : '';
}
async function updStart() {
  const r = UPD.rel;
  if (!r || !r.newer || UPD.job) return;
  if (UPD.ready) return updReadyAsk();
  if (r.cant) {
    if (await dialog({ title: 'This copy can’t update itself', text: esc(r.cant), ok: 'Open the release page', cancel: 'Close' })) window.open(r.page || 'https://github.com/Sezekai/batch-image-merger/releases/latest');
    return;
  }
  const ok = await dialog({ title: `Update to ${r.version}?`, text: `You have ${esc(INFO.version)}. The download is ${fmtSize(r.size)}. What’s new:`, extra: updNotes(r.notes), ok: `Download ${fmtSize(r.size)}` });
  if (!ok) return;
  const job = UPD.job = jobStart({ label: `Downloading Batch Image Merger ${r.version}`, short: 'Update', total: r.size, unit: 'bytes', prio: 8, stop: () => api.update.cancel() });
  updDraw();
  try {
    await api.update.download(r);
    job.update({ done: r.size });
    job.finish({ message: `${r.version} downloaded and checked` });
    UPD.job = null; UPD.ready = r.version;
    updDraw();
    updReadyAsk();
  } catch (e) {
    const m = updErr(e);
    job.finish({ state: /^Stopped/.test(m) ? 'stopped' : 'error', message: m });
    UPD.job = null; updDraw();
    if (!/^Stopped/.test(m)) toast(m, 'err');
  }
}
api.onUpdateProgress((s) => { if (UPD.job) UPD.job.update({ done: s.received, total: s.total || UPD.job.total }); });
async function updReadyAsk() {
  const now = await dialog({ title: `Version ${UPD.ready} is ready`, text: 'The app closes, the new version goes in place of the old one, and the app opens again. Your sets, settings and look aren’t touched.', ok: 'Restart now', cancel: 'When I quit' });
  if (now) return updRestart();
  await api.update.install({ restart: false });
  UPD.waiting = true; updDraw();
  toast(`Version ${UPD.ready} goes in when you close the app.`, 'ok');
}
async function updRestart() {
  if (EXQ.job) {
    const stop = await dialog({ title: 'An export is running', text: 'Stop it now (finished files are kept), or restart as soon as it’s done?', ok: 'Stop it and restart', cancel: 'Restart when it’s done' });
    if (!stop) { UPD.afterExport = true; toast('The app restarts to update when the export finishes.'); return; }
  }
  await prepareQuit();
  const r = await api.update.install({ restart: true });
  if (r && !r.ok) toast(`The update couldn’t start: ${r.error}`, 'err');
}
function updAfterQueue() { if (UPD.afterExport && UPD.ready) { UPD.afterExport = false; updRestart(); } }

// Before closing (to update, or when asked with --quit): stop jobs the normal way and save everything.
async function prepareQuit() {
  closeModal();
  if (EXQ.job) await stopExport();
  for (const j of busyJobs()) if (j.stop && j !== UPD.job) { try { j.stop(); } catch {} }
  const until = Date.now() + 8000;
  while (busyJobs().some((j) => j !== UPD.job && j.stop) && Date.now() < until) await new Promise((r) => setTimeout(r, 200));
  await Promise.all([saveProject.flush(), saveUIP.flush(), persistLook.flush(), saveBrush.flush(), saveSettings()].map((p) => Promise.resolve(p).catch(() => {})));
}
api.onQuitRequest(async () => { try { await prepareQuit(); } finally { api.quitReady(); } });

// the chip in the status bar, the row in Settings → About, the banner
function updDraw() {
  const chip = $('#s-upd');
  if (chip) {
    const r = UPD.rel;
    const show = !UPD.job && (UPD.ready || (r && r.newer));
    chip.classList.toggle('hidden', !show);
    chip.innerHTML = UPD.waiting ? `${ic('save')}${esc(UPD.ready)} goes in when you quit` : UPD.ready ? `${ic('refresh')}Restart to update` : r && r.newer ? `${ic('save')}Update: ${esc(r.version)}` : '';
  }
  const row = $('#updRow');
  if (row) {
    const r = UPD.rel;
    const cant = UPD.info && UPD.info.cant;
    row.innerHTML = `<span class="faint">${esc(UPD.checking ? 'Checking…' : UPD.job ? 'Downloading… (the status bar shows how far)' : UPD.waiting ? `${UPD.ready} goes in when you close the app.` : UPD.ready ? `${UPD.ready} is downloaded and ready.` : UPD.msg || (cant ? cant : 'Not checked yet.'))}</span>
      <button class="sm" id="updCheckBtn" ${UPD.checking || UPD.job ? 'disabled' : ''}>${ic('refresh')}Check for updates</button>
      ${UPD.ready && !UPD.waiting ? `<button class="sm primary" id="updGoBtn">Restart now to update</button>` : r && r.newer && !UPD.job && !UPD.ready ? `<button class="sm primary" id="updGoBtn">${ic('save')}Update to ${esc(r.version)}</button>` : ''}`;
    $('#updCheckBtn').onclick = () => updCheck(true);
    const go = $('#updGoBtn'); if (go) go.onclick = () => (UPD.ready ? updRestart() : updStart());
  }
  if (typeof drawBanners === 'function' && UI.screen === 'work') drawBanners();
}
function updBanner() {
  const r = UPD.rel;
  if (!r || !r.newer || UPD.job || UPD.ready || UPD.hidden === r.version) return '';
  return `<div class="banner">${ic('save')}<div class="t"><b>Batch Image Merger ${esc(r.version)} is out.</b> <span>You have ${esc(INFO.version)}. ${fmtSize(r.size)} download.</span></div><button class="sm primary" data-b="upd">Update…</button><button class="quiet icon sm" data-b="upd-later" title="Later">${ic('x')}</button></div>`;
}

async function updOnStart() {
  try { UPD.info = await api.update.info(); } catch { return; }
  // "Updated to X" once, the first time a newer version runs
  const last = SETTINGS.lastVersion;
  if (last && vNewer(INFO.version, last)) { toast(`Updated to ${INFO.version}`, 'ok'); log(`Updated from ${last} to ${INFO.version}`, 'ok'); }
  if (last !== INFO.version) { SETTINGS.lastVersion = INFO.version; saveSettings(); }
  if (UPD.info.last && !UPD.info.last.ok) { toast(`The last update didn’t go in: ${UPD.info.last.message}`, 'err'); }
  $('#s-upd').onclick = () => (UPD.ready && !UPD.waiting ? updRestart() : UPD.waiting ? null : updStart());
  updDraw();
  setTimeout(() => api.update.finish().catch(() => {}), 60 * 1000); // tidy up after a minute: the swap may still need App.old
  if (UPD.info.current === 'dev') { UPD.msg = UPD.info.cant || ''; updDraw(); return; }
  setTimeout(() => updCheck(false), 5000);
  setInterval(() => updCheck(false), 12 * 3600 * 1000);
}
