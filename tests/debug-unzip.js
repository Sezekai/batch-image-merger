const { spawnSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const zip = process.argv[2], out = process.argv[3];
const t = Date.now();
const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${out}' -Force`], { windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
console.log('status', r.status, 'signal', r.signal, 'error', r.error && r.error.message, 'ms', Date.now() - t);
console.log('stderr', String(r.stderr).slice(0, 3000));
console.log('stdout length', String(r.stdout).length, String(r.stdout).slice(0, 300));
let n = 0; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : n++; }; try { walk(out); } catch (e) { console.log('walk', e.message); }
console.log('files', n);
