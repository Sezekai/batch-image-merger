// Start PowerShell the way the kit does, then exit straight away, like the app does after install().
const { spawn } = require('child_process'); const path = require('path');
const mode = process.argv[2], out = path.join(process.env.RUNNER_TEMP, `spawn-${mode}.txt`);
const opts = { detached: mode !== 'attached', stdio: 'ignore', windowsHide: true, cwd: process.env.RUNNER_TEMP };
const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command',
  `Start-Sleep 3; [IO.File]::WriteAllText('${out}', 'ran ' + (Get-Date))`], opts);
child.unref();
console.log(mode, 'started pid', child.pid);
process.exit(0);
