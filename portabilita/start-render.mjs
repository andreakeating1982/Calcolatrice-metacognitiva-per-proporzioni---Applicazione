// Server Node per il solo export. Nessun accesso al DB e nessuna migrazione all'avvio.
import http from 'node:http';
import { dirname, join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import entry from '../dist-render/server/server.mjs';
const port = Number(process.env.PORT || 3000);
const configured = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
if (!configured && process.env.RENDER) throw new Error('Configurare PUBLIC_ORIGIN o RENDER_EXTERNAL_URL.');
const publicUrl = new URL(configured || `http://localhost:${port}`);
if (!['https:', 'http:'].includes(publicUrl.protocol) || (process.env.RENDER && publicUrl.protocol !== 'https:') || publicUrl.username || publicUrl.password || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash) throw new Error('PUBLIC_ORIGIN deve essere una origine HTTPS pubblica (HTTP solo in locale).');
const root = join(dirname(fileURLToPath(import.meta.url)), '../dist-render/client');
const assets = new Map();
async function index(dir) {
  for (const f of await readdir(dir, { withFileTypes:true })) {
    if (f.name.startsWith('.') || f.name === '_headers') continue;
    const fn = join(dir, f.name);
    if (f.isDirectory()) await index(fn);
    else if (f.isFile()) assets.set('/' + relative(root, fn).split('\\').join('/'), {fn, size:(await stat(fn)).size});
  }
}
await index(root);
const types = {'.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.xml':'application/xml','.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.pdf':'application/pdf','.wasm':'application/wasm','.woff2':'font/woff2','.woff':'font/woff','.otf':'font/otf','.ttf':'font/ttf','.gz':'application/gzip'};
const stripped = new Set(['connection','transfer-encoding','content-length','keep-alive','upgrade','proxy-connection','x-real-ip','forwarded','host','cf-connecting-ip']);
const server = http.createServer(async (req,res) => {
  res.setHeader('Permissions-Policy','microphone=*'); res.setHeader('X-Content-Type-Options','nosniff');
  try {
    const url = new URL(req.url, publicUrl.origin);
    if (url.origin !== publicUrl.origin) {res.writeHead(400).end(); return;}
    const path = decodeURIComponent(url.pathname);
    if (['GET','HEAD'].includes(req.method)) {
      const asset = assets.get(path);
      if (asset) {
        res.setHeader('Content-Type',types[extname(path)] || 'application/octet-stream');
        res.setHeader('Content-Length',asset.size); res.setHeader('Cache-Control',path.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache');
        if (path.startsWith('/fonts/')) res.setHeader('Access-Control-Allow-Origin','*');
        if (req.method === 'HEAD') res.end(); else await pipeline(createReadStream(asset.fn),res); return;
      }
      if (/^\/(assets|fonts|models|wasm|katex|tess|tessdata)\//.test(path)) {res.writeHead(404).end();return;}
    }
    const headers = new Headers();
    for (const [k,v] of Object.entries(req.headers)) if (v != null && !stripped.has(k) && !k.startsWith('x-forwarded-')) headers.set(k,Array.isArray(v)?v.join(', '):v);
    headers.set('host',publicUrl.host);
    let body;
    if (!['GET','HEAD'].includes(req.method)) {
      const limit = path === '/api/upload' ? 27*1024*1024 : path === '/api/share-pdf' ? 3_200_000 : path.startsWith('/api/ai/') ? 6_000_000 : 1_000_000;
      let n=0; const chunks=[];
      if (Number(req.headers['content-length'] || 0)>limit) {res.writeHead(413).end();return;}
      for await (const chunk of req) {n+=chunk.length; if(n>limit) {res.writeHead(413).end();return;} chunks.push(chunk);}
      body=Buffer.concat(chunks);
    }
    const r = await entry.fetch(new Request(url, {method:req.method, headers, ...(body?{body}:{})}));
    for (const [k,v] of r.headers) if (k !== 'set-cookie' && !['transfer-encoding','connection'].includes(k)) res.setHeader(k,v);
    const cookies=r.headers.getSetCookie(); if(cookies.length) res.setHeader('Set-Cookie',cookies);
    res.statusCode=r.status; if(req.method==='HEAD'||!r.body) res.end(); else await pipeline(Readable.fromWeb(r.body),res);
  } catch { if (!res.headersSent) res.writeHead(500); res.end(); }
});
server.requestTimeout = 90000;
server.listen(port,'0.0.0.0',()=>console.log('App Node in ascolto sulla porta',server.address().port));
