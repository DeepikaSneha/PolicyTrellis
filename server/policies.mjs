import { embed, semanticEnabled, supabaseRequest } from './semantic.mjs';

import { policies } from './insurance-policies.mjs';
export { policies };

const stop = new Set('a an the is it my me can how do i we our for at with to does this that please and of in you your what about could would should on have get want need tell us where find'.split(' '));
// Controlled insurance-domain synonym expansion improves paraphrase recall in the
// offline sparse-vector fallback. This is lexical retrieval, not a substitute for
// a configured dense-embedding provider.
const synonyms = {
  bill: ['invoice', 'billing'], statement: ['invoice', 'invoices', 'billing', 'receipt'], receipt: ['receipts', 'payment'],
  paid: ['payment', 'payments'], cost: ['premium', 'price'], fee: ['premium', 'payment'],
  monthly: ['installment', 'installments'], refund: ['credit', 'billing'],
  accident: ['claim', 'claims'], crash: ['collision', 'claim'], wreck: ['collision', 'claim'],
  stolen: ['theft', 'belongings'], robbed: ['theft', 'belongings'],
  login: ['signin', 'sign', 'access'], log: ['signin', 'sign', 'access'],
  password: ['credentials', 'reset', 'account'], username: ['account', 'signin'],
  doctor: ['medical', 'health'], hospital: ['medical', 'health', 'treatment'],
  medicine: ['prescription', 'health'], meds: ['prescription', 'health'],
  animal: ['pet', 'veterinary'], puppy: ['dog', 'pet'], kitten: ['cat', 'pet'],
  landlord: ['renters', 'renter', 'tenant'], apartment: ['renters', 'renter'],
  house: ['home', 'homeowners', 'dwelling'], roof: ['homeowners', 'home', 'property'],
  car: ['auto', 'vehicle'], vehicle: ['auto', 'car'],
  beneficiary: ['beneficiaries', 'life'], death: ['life', 'beneficiary'],
  follow: ['track', 'tracking', 'status'], progress: ['tracking', 'status'],
  paperwork: ['documents', 'document'], papers: ['documents', 'document'],
};
export const tokens = (value) => {
  const raw = (value.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((word) => !stop.has(word));
  return [...raw, ...raw.flatMap((word) => synonyms[word] ?? [])];
};
const vocabulary = [...new Set(policies.flatMap((policy) => tokens(policy.terms)))].sort();
export const vector = (value) => {
  const words = tokens(value);
  const counts = vocabulary.map((word) => words.filter((token) => token === word).length);
  const magnitude = Math.hypot(...counts) || 1;
  return counts.map((count) => count / magnitude);
};
const index = policies.map((policy, id) => ({ id: id + 1, policy, vector: vector(policy.terms) }));
export { index, vocabulary };

let indexVersion;
export function policyIndexVersion() {
  indexVersion ??= crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({
    vocabulary, vectors: index.map(({ policy, vector }) => [policy.id, policy.tier, vector]),
  }))).then(hash => [...new Uint8Array(hash)].slice(0,12).map(byte => byte.toString(16).padStart(2,'0')).join(''));
  return indexVersion;
}
export async function qdrantCollection() {
  return 'eversure_policies_' + await policyIndexVersion();
}
async function sqliteRank(db, embedding, tier) {
  const version = 'eversure-policies-' + await policyIndexVersion();
  const count = await db.prepare('SELECT COUNT(*) AS n FROM policy_vectors WHERE version = ?')
    .bind(version).first();
  if (count.n !== index.length) {
    await db.batch(index.map((row) => db.prepare(
      'INSERT OR IGNORE INTO policy_vectors (version, id, tier, embedding) VALUES (?, ?, ?, ?)',
    ).bind(version, row.id, row.policy.tier, JSON.stringify(row.vector))));
  }
  const result = await db.prepare(`
    SELECT v.id, SUM(d.value * q.value) AS score
    FROM policy_vectors v
    JOIN json_each(v.embedding) d
    JOIN json_each(?) q ON q.key = d.key
    WHERE v.version = ? AND v.tier IN (?, 'All')
    GROUP BY v.id
    ORDER BY score DESC, v.id
    LIMIT 2
  `).bind(JSON.stringify(embedding), version, tier).all();
  return result.results.map(({ id, score }) => ({ ...index[id - 1], score }));
}

export async function retrieve(query, tier, env, signal) {
  const providerSignal = (timeout) => signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout);
  const embedding = vector(query);
  let ranked;
  let semantic = semanticEnabled(env);
  let engine;
  try {
  if (semantic) {
    engine = 'pgvector';
    const timeout = providerSignal(4500);
    const [queryEmbedding] = await embed(query, env, timeout);
    const response = await supabaseRequest('rpc/eversure_match_policies',
      { query_embedding: queryEmbedding, customer_tier: tier }, env, timeout);
    ranked = (await response.json()).flatMap((hit) => {
      const policy = policies.find((candidate) => candidate.id === hit.policy_id && [tier, 'All'].includes(candidate.tier));
      return policy ? [{ policy, score: hit.score }] : [];
    });
  } else if (env.QDRANT_URL) {
    engine = 'Qdrant';
    const response = await fetch(new URL('/collections/' + await qdrantCollection() + '/points/query', env.QDRANT_URL), {
      method: 'POST', signal: providerSignal(2500),
      headers: { 'content-type': 'application/json', ...(env.QDRANT_API_KEY ? { 'api-key': env.QDRANT_API_KEY } : {}) },
      body: JSON.stringify({ query: embedding, limit: 2, with_payload: ['policyId'], filter: { must: [{ key: 'tier', match: { any: [tier, 'All'] } }] } }),
    });
    if (!response.ok) throw new Error('Vector search unavailable');
    const result = await response.json();
    ranked = result.result.points.flatMap((hit) => {
      const row = index[Number(hit.id) - 1];
      return row && hit.payload?.policyId === row.policy.id && [tier, 'All'].includes(row.policy.tier) ? [{ ...row, score: hit.score }] : [];
    });
    if (!ranked.length) throw new Error('Qdrant did not return a policy from the active index');
  }
  } catch (error) {
    signal?.throwIfAborted();
    ranked = undefined;
    semantic = false;
    engine = env.DB ? 'SQLite sparse-vector index (provider fallback)' : 'Embedded sparse-vector index (provider fallback)';
  }
  if (!ranked && env.DB) {
    engine ??= 'SQLite sparse-vector index';
    ranked = await sqliteRank(env.DB, embedding, tier);
  } else if (!ranked) {
    engine ??= 'Embedded sparse-vector index';
    ranked = index.filter((row) => [tier, 'All'].includes(row.policy.tier))
      .map((row) => ({ ...row, score: row.vector.reduce((dot, weight, i) => dot + weight * embedding[i], 0) }))
      .sort((a, b) => b.score - a.score).slice(0, 2);
  }
  const [top, second] = ranked;
  const terms = new Set(tokens(top?.policy.terms ?? ''));
  const words = [...new Set(tokens(query))];
  const coverage = words.filter((word) => terms.has(word)).length / (words.length || 1);
  return {
    score: top?.score ?? 0,
    coverage,
    policy: top?.score >= (semantic ? 0.35 : 0.26) && coverage >= 0.17 && top.score - (second?.score ?? 0) >= (semantic ? 0.02 : 0.035) ? top.policy : null,
    engine,
  };
}
