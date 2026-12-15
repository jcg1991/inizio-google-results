// Vercel serverless entry: reuse the same HTTP handler as the Node server.
const { server } = require('../src/server');
module.exports = (req, res) => server.emit('request', req, res);
