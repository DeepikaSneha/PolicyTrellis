import { index, vocabulary, qdrantCollection } from '../server/policies.mjs';

const base = process.env.QDRANT_URL;
if (!base) throw new Error('Set QDRANT_URL before seeding.');
async function request(path, method, body, accepted) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: { 'content-type': 'application/json', ...(process.env.QDRANT_API_KEY ? { 'api-key': process.env.QDRANT_API_KEY } : {}) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok && !accepted?.includes(response.status)) throw new Error(path + ' returned ' + response.status + ': ' + await response.text());
  return response;
}
const collection = await qdrantCollection();
const path = '/collections/' + collection;
const existing = await request(path, 'GET', null, [404]);
if (existing.status === 404) {
  await request(path, 'PUT', { vectors: { size: vocabulary.length, distance: 'Cosine' } });
}
await request(path + '/index?wait=true', 'PUT', { field_name: 'tier', field_schema: 'keyword' });
await request(path + '/points?wait=true', 'PUT', {
  points: index.map(({ id, vector, policy }) => ({ id, vector, payload: { tier: policy.tier, policyId: policy.id } })),
});
const billing = index.find(({policy}) => policy.id === 'ES-BILLING');
const verified = await request(path + '/points/query', 'POST', {
  query: billing.vector, limit: 1, with_payload: ['policyId'],
});
const {result} = await verified.json();
if (result.points?.[0]?.payload?.policyId !== billing.policy.id) throw new Error('Qdrant read-back returned an unexpected policy.');
console.log('Seeded ' + index.length + ' support policies in ' + collection + ' and verified a search.');
