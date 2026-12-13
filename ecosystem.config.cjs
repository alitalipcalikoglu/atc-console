// PM2 process file for this service. CommonJS on purpose: PM2 loads config files with require().
//   pm2 start ecosystem.config.cjs
//   pm2 save && pm2 startup     # persist across reboots
// Environment comes from ./.env via Node's --env-file, so secrets never sit in this file.
const path = require('node:path');

module.exports = {
  apps: [
    {
      name: 'atc-console',
      cwd: __dirname,
      script: 'server.mjs',
      node_args: ['--disable-warning=ExperimentalWarning', `--env-file=${path.join(__dirname, '.env')}`],
      exec_mode: 'fork',
      instances: 1,             // one process per SQLite file (sessions, admins, audit)
      autorestart: true,
      exp_backoff_restart_delay: 200,
      max_restarts: 20,
      max_memory_restart: '300M',
      wait_ready: true,         // process.send('ready') after listen()
      listen_timeout: 10000,
      // SIGTERM → stop accepting, finish in-flight requests, drain the console log to the audit
      // service, close the database → exit. Must exceed the process's own force-exit budget
      // (Config.forceExitMs = longest in-flight service call 600 000 (payments reconciliation,
      // audit export) + AUDIT_DRAIN_MS 5 000 + 5 000 margin = 610 000 ms with the default .env).
      kill_timeout: 615000,
      merge_logs: true,
      env: { NODE_ENV: 'production' },
    },
  ],
};
