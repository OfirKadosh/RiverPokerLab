// Compatibility entry point for the existing RiverPokerLab Render service.
if (process.env.ACCOUNTS_ENABLED !== 'true' && !process.env.APP_DATABASE_NAME?.trim()) {
  throw new Error('Set APP_DATABASE_NAME to an isolated database before starting without accounts.');
}

const path = require('node:path');
const solverBackend = path.resolve(__dirname, '../apps/solver/backend');
const { spawn } = require('node:child_process');
const child = spawn(process.execPath, ['src/server.js'], { cwd: solverBackend, stdio: 'inherit' });
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => child.kill(signal));
}
child.once('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.once('exit', (code, signal) => {
  process.exitCode = code ?? (signal === 'SIGTERM' || signal === 'SIGINT' ? 0 : 1);
});
