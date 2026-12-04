import { createServer } from 'node:http';
import { parseArgs } from 'node:util';
import { Readable } from 'node:stream';
import { localDatabase } from './sqlite.mjs';
import worker from '../dist/server/index.js';

const env = { ...process.env, DB: localDatabase(process.env.EVERSURE_DB_PATH || '.eversure.sqlite') };
const { values } = parseArgs({ options: { port: { type: 'string' }, host: { type: 'string' }, strictPort: { type: 'boolean' } } });
const port = Number(values.port || process.env.PORT || 3000);
const host = values.host || '0.0.0.0';
const configuredUrl = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const publicOrigin = configuredUrl ? new URL(configuredUrl) : null;
if (publicOrigin && !['http:', 'https:'].includes(publicOrigin.protocol)) {
  throw new Error('PUBLIC_ORIGIN must use http or https.');
}

const server = createServer(async (req, res) => {
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  try {
    const method = req.method;
    const body = method === 'GET' || method === 'HEAD' ? {} : { body: Readable.toWeb(req), duplex: 'half' };
    const origin = publicOrigin?.origin || 'http://' + (req.headers.host || 'localhost');
    const url = new URL(origin);
    // Keep the configured origin even if the incoming request target is absolute.
    const target = new URL(req.url, origin);
    url.pathname = target.pathname;
    url.search = target.search;
    const request = new Request(url, { method, headers: req.headers, signal: controller.signal, ...body });
    const reply = await worker.fetch(request, env);
    res.writeHead(reply.status, Object.fromEntries(reply.headers));
    if (reply.body) Readable.fromWeb(reply.body).once('error', () => res.destroy()).pipe(res);
    else res.end();
  } catch {
    if (res.headersSent) res.destroy();
    else res.writeHead(500).end('Internal server error');
  }
});
server.listen(port, host, () => console.log('PolicyTrellis is listening on http://localhost:' + server.address().port));
