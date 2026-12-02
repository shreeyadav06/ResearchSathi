const { spawn, execSync, execFileSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const readline = require("readline");

const rootDir = __dirname;
const backendDir = path.join(rootDir, "backend");
const frontendDir = path.join(rootDir, "apps", "web");

const backendPort = String(process.env.BACKEND_PORT || "8000").trim();
const frontendPort = String(process.env.FRONTEND_PORT || "3000").trim();
const disableReload = process.env.DEV_NO_RELOAD === "1";

console.log("\x1b[36m%s\x1b[0m", "======================================================");
console.log("\x1b[36m%s\x1b[0m", "  ResearchSathi - Starting Frontend & Backend Together");
console.log("\x1b[36m%s\x1b[0m", "======================================================\n");

// 1. Determine Backend runner
let backendCmd = process.platform === "win32" ? "python" : "python3";
const reloadFlags = disableReload ? [] : ["--reload"];
let backendArgs = ["-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", backendPort, ...reloadFlags];

const venvPath = path.join(backendDir, "venv");
const venvPythonWin = path.join(venvPath, "Scripts", "python.exe");
const venvPythonUnix = path.join(venvPath, "bin", "python");

let uvAvailable = false;
try {
  execSync("uv --version", { stdio: "ignore" });
  uvAvailable = true;
} catch {
  uvAvailable = false;
}

if (fs.existsSync(venvPythonWin)) {
  backendCmd = venvPythonWin;
  console.log(`\x1b[34m[RUNNER]\x1b[0m Using Python: ${backendCmd}`);
} else if (fs.existsSync(venvPythonUnix)) {
  backendCmd = venvPythonUnix;
  console.log(`\x1b[34m[RUNNER]\x1b[0m Using Python: ${backendCmd}`);
} else if (uvAvailable && fs.existsSync(venvPath)) {
  backendCmd = process.platform === "win32" ? "uv.exe" : "uv";
  backendArgs = ["run", "--python", venvPath, "python", ...backendArgs];
  console.log(`\x1b[34m[RUNNER]\x1b[0m Runner Strategy: 'uv run' with backend/venv`);
} else {
  console.log(`\x1b[34m[RUNNER]\x1b[0m Using System Python: ${backendCmd}`);
}

console.log(`\x1b[34m[RUNNER]\x1b[0m Starting Backend on port ${backendPort}...`);
console.log(`\x1b[34m[RUNNER]\x1b[0m Starting Frontend on port ${frontendPort}...\n`);

function logPrefixedLines(prefix, data) {
  const lines = data.toString().split(/\r?\n/);
  for (const line of lines) {
    if (line.trim()) {
      console.log(`${prefix} ${line}`);
    }
  }
}

const isWin = process.platform === "win32";
const children = [];
let shuttingDown = false;

function killProcessTree(proc, label) {
  if (!proc || !proc.pid) return;
  const pid = proc.pid;
  try {
    if (isWin) {
      execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      try {
        process.kill(-pid, "SIGTERM");
      } catch {
        proc.kill("SIGTERM");
      }
      setTimeout(() => {
        try {
          process.kill(-pid, "SIGKILL");
        } catch {
          // Already exited
        }
      }, 1500).unref();
    }
  } catch {
    // Process already exited
  }
  if (label) {
    console.log(`\x1b[34m[RUNNER]\x1b[0m Stopped ${label} (PID ${pid})`);
  }
}

function shutdown(exitCode = 0, reason = "") {
  if (shuttingDown) return;
  shuttingDown = true;
  if (reason) {
    console.log(`\n\x1b[34m[RUNNER]\x1b[0m ${reason}`);
  } else {
    console.log("\n\x1b[34m[RUNNER]\x1b[0m Shutting down all servers cleanly...");
  }
  for (const { proc, label } of children) {
    killProcessTree(proc, label);
  }
  process.exit(exitCode);
}

// 2. Spawn Backend process (direct executable on Windows avoids stray shell wrapper)
const backendProcess = spawn(backendCmd, backendArgs, {
  cwd: backendDir,
  shell: false,
  detached: !isWin,
  stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env,
    PYTHONUNBUFFERED: "1",
  },
});
children.push({ proc: backendProcess, label: "Backend" });

backendProcess.stdout.on("data", (data) => logPrefixedLines("\x1b[36m[BACKEND]\x1b[0m", data));
backendProcess.stderr.on("data", (data) => logPrefixedLines("\x1b[33m[BACKEND-LOG]\x1b[0m", data));
backendProcess.on("error", (err) => {
  console.error(`\x1b[31m[BACKEND-ERR]\x1b[0m Failed to start backend: ${err.message}`);
  shutdown(1, "Backend failed to start; terminating all processes.");
});
backendProcess.on("exit", (code, signal) => {
  console.log(`\x1b[31m[BACKEND]\x1b[0m Process exited (code=${code}, signal=${signal})`);
  if (!shuttingDown) {
    shutdown(code ?? 1, "Backend exited unexpectedly; stopping frontend too.");
  }
});

// 3. Spawn Frontend Next.js dev server directly via Node CLI (no cmd.exe orphan lag)
const nextBin = path.join(frontendDir, "node_modules", "next", "dist", "bin", "next");
const frontendCmd = fs.existsSync(nextBin) ? process.execPath : isWin ? "npm.cmd" : "npm";
const frontendArgs = fs.existsSync(nextBin)
  ? [nextBin, "dev", "--turbopack", "-p", frontendPort]
  : ["run", "dev", "--", "-p", frontendPort];

const frontendProcess = spawn(frontendCmd, frontendArgs, {
  cwd: frontendDir,
  shell: !fs.existsSync(nextBin) && isWin,
  detached: !isWin,
  stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env,
    BACKEND_API_URL: process.env.BACKEND_API_URL || `http://127.0.0.1:${backendPort}`,
  },
});
children.push({ proc: frontendProcess, label: "Frontend" });

frontendProcess.stdout.on("data", (data) => logPrefixedLines("\x1b[32m[FRONTEND]\x1b[0m", data));
frontendProcess.stderr.on("data", (data) => logPrefixedLines("\x1b[35m[FRONTEND-LOG]\x1b[0m", data));
frontendProcess.on("error", (err) => {
  console.error(`\x1b[31m[FRONTEND-ERR]\x1b[0m Failed to start frontend: ${err.message}`);
  shutdown(1, "Frontend failed to start; terminating all processes.");
});
frontendProcess.on("exit", (code, signal) => {
  console.log(`\x1b[31m[FRONTEND]\x1b[0m Process exited (code=${code}, signal=${signal})`);
  if (!shuttingDown) {
    shutdown(code ?? 1, "Frontend exited unexpectedly; stopping backend too.");
  }
});

// 4. Synchronous signal & exit cleanup handlers (ensures zero orphaned child trees)
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
  try {
    process.on(sig, () => shutdown(0, `Received ${sig}; stopping all processes...`));
  } catch {
    // Signal unsupported on current OS
  }
}

if (isWin && process.stdin.isTTY) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.on("SIGINT", () => shutdown(0, "Received Ctrl+C (SIGINT); stopping all processes..."));
}

process.on("uncaughtException", (err) => {
  console.error("\x1b[31m[RUNNER-ERR]\x1b[0m Uncaught exception:", err);
  shutdown(1);
});

process.on("unhandledRejection", (err) => {
  console.error("\x1b[31m[RUNNER-ERR]\x1b[0m Unhandled rejection:", err);
  shutdown(1);
});

process.on("exit", () => {
  if (!shuttingDown) {
    shuttingDown = true;
    for (const { proc } of children) {
      killProcessTree(proc, "");
    }
  }
});
