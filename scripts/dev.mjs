// Development launcher: compiles the desktop code, starts the Vite dev server
// for the frontend, waits until it answers, then starts Electron.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV_SERVER_URL = 'http://127.0.0.1:5173';

function compileDesktopCode() {
  const tscBin = require.resolve('typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tscBin, '-p', 'tsconfig.node.json'], {
    cwd: projectRoot,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    console.error('[dev] Desktop code compilation failed.');
    process.exit(result.status ?? 1);
  }
}

async function waitForServer(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // Server not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Dev server did not answer at ${url} within ${timeoutMs} ms.`);
}

compileDesktopCode();

// Vite does not export its bin path, so resolve it from the project folder.
const viteBin = path.join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
const vite = spawn(process.execPath, [viteBin], { cwd: projectRoot, stdio: 'inherit' });

let viteStopped = false;
function stopVite() {
  if (!viteStopped) {
    viteStopped = true;
    vite.kill();
  }
}

process.on('SIGINT', () => {
  stopVite();
  process.exit(0);
});

try {
  await waitForServer(DEV_SERVER_URL);
  const electronPath = require('electron');
  const electron = spawn(electronPath, ['.'], {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, MAU_CUBE_DEV_SERVER_URL: DEV_SERVER_URL },
  });
  electron.on('exit', (code) => {
    stopVite();
    process.exit(code ?? 0);
  });
} catch (error) {
  console.error(`[dev] ${error instanceof Error ? error.message : String(error)}`);
  stopVite();
  process.exit(1);
}
