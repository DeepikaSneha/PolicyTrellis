import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const [site, expectedVector] = process.argv.slice(2);
if (!site || (expectedVector && !['qdrant', 'pgvector'].includes(expectedVector))) {
  throw new Error('Usage: node qa/check-live.mjs https://YOUR-PUBLIC-SITE [qdrant|pgvector]');
}
const endpoint = new URL('/api/chat', site);
if (endpoint.protocol !== 'https:' &&
    !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(endpoint.hostname))) {
  throw new Error('Use an HTTPS deployment or a localhost URL.');
}

const reply = await fetch(endpoint, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    session: randomUUID(),
    account: 'pro-active',
    scenario: 'normal',
    message: 'Where can I download my billing invoices?',
  }),
  signal: AbortSignal.timeout(25000),
});
assert.equal(reply.status, 200, 'Chat endpoint did not respond successfully');
assert.match(reply.headers.get('content-type') ?? '', /^text\/event-stream/);
const events = new Map();
for (const frame of (await reply.text()).trim().split(/\r?\n\r?\n/)) {
  const lines = frame.split(/\r?\n/);
  const event = lines.find(line => line.startsWith('event: '));
  const data = lines.find(line => line.startsWith('data: '));
  if (event && data) events.set(event.slice(7), JSON.parse(data.slice(6)));
}
const evidence = events.get('evidence');
const metrics = events.get('metrics');
assert.ok(evidence && metrics, 'Chat did not finish streaming its trace');
console.log(JSON.stringify({
  provider: evidence.provider,
  vector: evidence.engine,
  modelStatus: metrics.modelStatus,
  inputTokens: metrics.input,
  outputTokens: metrics.output,
  estimatedCost: metrics.cost,
  firstResponseMs: metrics.first,
  totalMs: metrics.total,
}, null, 2));
assert.equal(evidence.outcome, 'Grounded', evidence.fallback ?? evidence.outcome);
assert.equal(evidence.source?.href, '/#billing');
assert.ok(Number.isSafeInteger(metrics.input) && Number.isSafeInteger(metrics.output),
  'No provider usage received. Check the host’s OPENAI_API_KEY and model access.');
assert.ok(Number.isFinite(metrics.cost), 'The selected model needs a known generation rate.');
if (expectedVector) assert.equal(evidence.engine?.toLowerCase(), expectedVector);
