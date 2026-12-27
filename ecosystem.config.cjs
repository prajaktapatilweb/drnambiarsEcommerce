/**
 * PM2 ecosystem configuration for DrNambiarECommerce (native Ubuntu LTS VPS).
 *
 * Production workflow:
 *   git pull -> npm ci -> npm run build -> pm2 reload ecosystem.config.cjs
 *   pm2 save
 *   pm2 startup
 */
module.exports = {
  apps: [
    {
      name: "drnambiar-web",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000 -H 127.0.0.1",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
        HOSTNAME: "127.0.0.1",
      },
    },
    {
      name: "drnambiar-worker",
      script: "node_modules/tsx/dist/cli.mjs",
      args: "src/workers/index.ts",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
