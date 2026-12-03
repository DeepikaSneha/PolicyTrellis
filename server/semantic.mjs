const model = 'text-embedding-3-small';
export const semanticEnabled = (env) => Boolean(env.SUPABASE_URL && env.SUPABASE_SERVER_KEY && env.OPENAI_API_KEY);

export async function embed(input, env, signal = AbortSignal.timeout(12000)) {
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST', signal,
    headers: { authorization: 'Bearer ' + env.OPENAI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ model, input }),
  });
  if (!response.ok) throw new Error('Embedding provider unavailable');
  const { data } = await response.json();
  return data.sort((a, b) => a.index - b.index).map(({ embedding }) => embedding);
}

export async function supabaseRequest(path, body, env, signal, prefer) {
  const key = env.SUPABASE_SERVER_KEY;
  const response = await fetch(new URL('/rest/v1/' + path, env.SUPABASE_URL), {
    method: 'POST', signal,
    headers: {
      apikey: key, 'content-type': 'application/json',
      ...(key.startsWith('eyJ') ? { authorization: 'Bearer ' + key } : {}),
      ...(prefer ? { prefer } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('pgvector operation failed (' + response.status + ')');
  return response;
}
