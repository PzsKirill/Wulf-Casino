// Optional local preview. Only serve files inside landing/.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const render = require('./build.cjs');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2'
};
const port = Number(process.argv[2] || 8080);
http.createServer((request, response) => {
  const name = request.url.split('?')[0].replace(/^\/(spin|scratch)\/?$/, '/$1/index.html');
  const type = types[path.extname(name)];
  if (!type || !/^\/(spin|scratch|assets|config)\/[a-zA-Z0-9_/-]+\.[a-z0-9]+$/.test(name)) {
    return response.writeHead(404).end();
  }
  if (/^\/(spin|scratch)\/index\.html$/.test(name)) {
    try {
      const html = render(name.split('/')[1]);
      return response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' })
        .end(html);
    } catch (error) {
      console.error(error.message);
      return response.writeHead(500).end();
    }
  }
  fs.readFile(path.join(__dirname, name), (error, data) => {
    if (error) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    response.end(data);
  });
}).listen(port, '127.0.0.1', () => {
  for (const game of ['spin', 'scratch']) console.log('http://127.0.0.1:' + port + '/' + game);
});
