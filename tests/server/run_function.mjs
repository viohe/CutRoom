// runs the real edge function under Node.  node run_function.mjs <file.ts> <port> <supabase url> <key>
import http from 'node:http';
import { pathToFileURL } from 'node:url';
const [file, port, url, key] = process.argv.slice(2);
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key })[k] }, serve: (fn) => http.createServer(async (req, res) => {
  const parts = []; for await (const c of req) parts.push(c);
  const r = await fn(new Request('http://x' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(parts) }));
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(+port, '127.0.0.1') };
await import(pathToFileURL(file));
