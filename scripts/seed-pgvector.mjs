import { policies } from '../server/policies.mjs';
import { embed, semanticEnabled, supabaseRequest } from '../server/semantic.mjs';

const env = process.env;
if (!semanticEnabled(env)) throw new Error('Set SUPABASE_URL, SUPABASE_SERVER_KEY, and OPENAI_API_KEY before seeding.');
const vectors = await embed(policies.map((policy) => policy.title + '\n' + policy.text), env);
if (vectors.length !== policies.length) throw new Error('Unexpected embedding count');
const rows = policies.map((policy, i) => ({ policy_id: policy.id, tier: policy.tier, embedding: vectors[i] }));
await supabaseRequest('eversure_policy_embeddings', rows, env, AbortSignal.timeout(6000), 'resolution=merge-duplicates,return=minimal');
console.log('Indexed ' + rows.length + ' approved policies in pgvector.');
