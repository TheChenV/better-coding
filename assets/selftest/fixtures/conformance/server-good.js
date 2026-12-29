const http = require('http');
const port = parseInt(process.argv[2] || '8199', 10);
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id: 1, name: 'alice' }));
}).listen(port, () => console.log('READY'));