// Serve the editable game with consistent media types on all platforms.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT ?? 8000);
const host = process.env.AETHER_HOST ?? '127.0.0.1';
const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml'
};

createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
    }
    try {
        const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const relative = normalize(path === '/' ? 'index.html' : path.slice(1));
        const directory = relative.split(sep)[0];
        const type = types[extname(relative)];
        if (!type || (relative !== 'index.html' && !['src', 'styles', 'assets', 'dist'].includes(directory))) {
            res.writeHead(404).end();
            return;
        }
        const file = join(root, relative);
        const info = await stat(file);
        if (!info.isFile()) {
            res.writeHead(404).end();
            return;
        }
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': 'no-cache' });
        if (req.method === 'HEAD')
            res.end();
        else
            createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch {
        res.writeHead(404).end();
    }
}).listen(port, host, () => console.log(`Aether Frontier is running at http://${host}:${port}/`));
