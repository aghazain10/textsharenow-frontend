/**
 * PM2 process definition for TextShareNow.
 *
 * The app runs as the existing `deploy` user, alongside the other Nuxt sites,
 * but as its own process on its own loopback port. Never use `pm2 restart all`
 * or `pm2 reload all` on this server — target `textsharenow` explicitly.
 *
 * `--env-file` makes Node load the production secrets at runtime, so values
 * such as CONTENT_ENCRYPTION_KEY (read directly from process.env) are always
 * present even after a reboot.
 */
module.exports = {
    apps: [
        {
            name: "textsharenow",
            cwd: "/var/www/textsharenow/current",
            script: ".output/server/index.mjs",
            interpreter: "/home/deploy/.nvm/versions/node/v24.18.0/bin/node",
            node_args: "--env-file=/var/www/textsharenow/.env",
            exec_mode: "fork",
            instances: 1,
            autorestart: true,
            max_memory_restart: "700M",
            time: true,
            out_file: "/var/www/textsharenow/logs/out.log",
            error_file: "/var/www/textsharenow/logs/error.log",
            env: {
                NODE_ENV: "production",
                HOST: "127.0.0.1",
                PORT: "3100",
            },
        },
    ],
};
