const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rootDir = __dirname;
const backendDir = path.join(rootDir, 'backend');
const frontendDir = path.join(rootDir, 'apps', 'web');

console.log('\x1b[36m%s\x1b[0m', '======================================================');
console.log('\x1b[36m%s\x1b[0m', '  ResearchSathi - Starting Frontend & Backend Together');
console.log('\x1b[36m%s\x1b[0m', '======================================================\n');

// 1. Determine Backend runner (prefer uv to avoid Windows Device Guard blocks on venv shims)
let backendCmd = 'python';
let backendArgs = ['-m', 'uvicorn', 'app.main:app', '--host', '0.0.0.0', '--port', '8000', '--reload'];

const venvPath = path.join(backendDir, 'venv');
const venvPythonWin = path.join(venvPath, 'Scripts', 'python.exe');
const venvPythonUnix = path.join(venvPath, 'bin', 'python');

let uvAvailable = false;
try {
  execSync('uv --version', { stdio: 'ignore' });
  uvAvailable = true;
} catch (err) {
  uvAvailable = false;
}

if (uvAvailable && fs.existsSync(venvPath)) {
  backendCmd = process.platform === 'win32' ? 'uv.exe' : 'uv';
  backendArgs = ['run', '--python', venvPath, 'python', '-m', 'uvicorn', 'app.main:app', '--host', '0.0.0.0', '--port', '8000', '--reload'];
  console.log(`\x1b[34m[RUNNER]\x1b[0m Runner Strategy: 'uv run' with backend/venv (Device Guard safe)`);
} else if (fs.existsSync(venvPythonWin)) {
  backendCmd = venvPythonWin;
  console.log(`\x1b[34m[RUNNER]\x1b[0m Using Python: ${backendCmd}`);
} else if (fs.existsSync(venvPythonUnix)) {
  backendCmd = venvPythonUnix;
  console.log(`\x1b[34m[RUNNER]\x1b[0m Using Python: ${backendCmd}`);
} else {
  console.log(`\x1b[34m[RUNNER]\x1b[0m Using System Python: ${backendCmd}`);
}

console.log(`\x1b[34m[RUNNER]\x1b[0m Starting Backend on port 8000...`);
console.log(`\x1b[34m[RUNNER]\x1b[0m Starting Frontend on port 3000...\n`);

// 2. Spawn Backend process
const backendProcess = spawn(backendCmd, backendArgs, {
  cwd: backendDir,
  shell: process.platform === 'win32',
  env: { ...process.env, PYTHONUNBUFFERED: '1' }
});

backendProcess.stdout.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.log(`\x1b[36m[BACKEND]\x1b[0m ${line}`);
  });
});

backendProcess.stderr.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.log(`\x1b[33m[BACKEND-WARN]\x1b[0m ${line}`);
  });
});

backendProcess.on('close', (code) => {
  console.log(`\x1b[31m[BACKEND]\x1b[0m Process exited with code ${code}`);
});

// 3. Spawn Frontend process
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const frontendProcess = spawn(npmCmd, ['run', 'dev'], {
  cwd: frontendDir,
  shell: true,
  env: { ...process.env }
});

frontendProcess.stdout.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.log(`\x1b[32m[FRONTEND]\x1b[0m ${line}`);
  });
});

frontendProcess.stderr.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.log(`\x1b[35m[FRONTEND-LOG]\x1b[0m ${line}`);
  });
});

frontendProcess.on('close', (code) => {
  console.log(`\x1b[31m[FRONTEND]\x1b[0m Process exited with code ${code}`);
});

// 4. Handle clean termination
function shutdown() {
  console.log('\n\x1b[34m[RUNNER]\x1b[0m Shutting down servers gracefully...');
  try {
    if (process.platform === 'win32') {
      if (backendProcess.pid) spawn('taskkill', ['/pid', backendProcess.pid, '/f', '/t']);
      if (frontendProcess.pid) spawn('taskkill', ['/pid', frontendProcess.pid, '/f', '/t']);
    } else {
      backendProcess.kill('SIGINT');
      frontendProcess.kill('SIGINT');
    }
  } catch (err) {
    // ignore on exit
  }
  process.exit();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
