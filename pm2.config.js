module.exports = {
  apps: [{
    name: 'signage',
    script: 'server/server.js',
    cwd: '/home/dev/signage',
    env: { NODE_ENV: 'production', PORT: 3000 },
    restart_delay: 3000,
    max_restarts: 10,
    watch: false
  }]
};
