const { spawn } = require('child_process'); const path = require('path');
const [mode, wait] = [process.argv[2], process.argv[3] === 'wait'];
const tag = `${mode}-${wait ? 'wait' : 'exit'}`, out = path.join(process.env.RUNNER_TEMP, `spawn-${tag}.txt`);
const opts = { detached: mode === 'detached', stdio: 'ignore', windowsHide: true, cwd: process.env.RUNNER_TEMP };
const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command',
  `Start-Sleep 3; Set-Content -LiteralPath '${out}' -Value 'ran'`], opts);
child.on('error', (e) => console.log(tag, 'error', e.message));
child.on('exit', (c) => console.log(tag, 'child exit', c));
if (!wait) { child.unref(); setTimeout(() => process.exit(0), 200); }
