const { spawn } = require('child_process'); const path = require('path');
const mode = process.argv[2], out = path.join(process.env.RUNNER_TEMP, `spawn-${mode}.txt`);
const ps = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', `Start-Sleep 4; Set-Content -LiteralPath '${out}' -Value 'ran'`];
let child;
if (mode === 'start') child = spawn('cmd.exe', ['/d', '/c', 'start', 'update', '/min', 'powershell.exe', ...ps], { detached: true, stdio: 'ignore', windowsHide: true, cwd: process.env.RUNNER_TEMP });
if (mode === 'startnodetach') child = spawn('cmd.exe', ['/d', '/c', 'start', 'update', '/min', 'powershell.exe', ...ps], { stdio: 'ignore', windowsHide: true, cwd: process.env.RUNNER_TEMP });
child.on('error', (e) => console.log(mode, 'error', e.message));
child.unref();
setTimeout(() => process.exit(0), 300);
