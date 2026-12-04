import { mkdir, readFile, readdir, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('dist/server', { recursive: true });
await mkdir('dist/.openai', { recursive: true });
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
const websiteFiles = ['site-start.html','products.js','guide-embedded.js','portal.js'];
const website = await Promise.all(websiteFiles.map(file => readFile('website/' + file,'utf8')));
const passkey = await build({entryPoints:['website/webauthn.mjs'],bundle:true,format:'esm',write:false});
const types = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8'};
const assets = {
  '/':[website.join('\n') + '\n</script>\n</body>\n</html>\n', types.html],
  '/support':[await readFile('dist/client/index.html','utf8'), types.html],
  '/shared/company.js':[await readFile('shared/company.js','utf8'), types.js],
  '/shared/member-records.js':[await readFile('shared/member-records.js','utf8'), types.js],
  '/shared/pricing.js':[await readFile('shared/pricing.js','utf8'), types.js],
  '/shared/claim-documents.js':[await readFile('shared/claim-documents.js','utf8'), types.js],
  '/shared/application-documents.js':[await readFile('shared/application-documents.js','utf8'), types.js],
  '/shared/profile-details.js':[await readFile('shared/profile-details.js','utf8'), types.js],
  '/shared/service-guidance.js':[await readFile('shared/service-guidance.js','utf8'), types.js],
  '/passkey.js':[passkey.outputFiles[0].text, types.js],
};
for (const file of await readdir('dist/client/assets')) {
  assets['/assets/' + file] = [await readFile('dist/client/assets/' + file,'utf8'), types[file.split('.').at(-1)] ?? 'application/octet-stream'];
}
await build({
  bundle:true,minify:true,format:'esm',outfile:'dist/server/index.js',
  stdin:{resolveDir:process.cwd(),contents:`
import { handleChat } from './server/agent.mjs';
import { handleAuth } from './server/auth.mjs';
const assets = ${JSON.stringify(assets)};
export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/auth/')) return handleAuth(request, env);
    if (path === '/api/chat') return handleChat(request, env);
    if (path === '/api/health') return Response.json({
      ok:true,
      status:'running',
      vector:env.SUPABASE_URL && env.SUPABASE_SERVER_KEY && env.OPENAI_API_KEY
        ? 'pgvector' : env.QDRANT_URL ? 'qdrant' : env.DB ? 'sqlite' : 'embedded',
      model:Boolean(env.OPENAI_API_KEY?.trim()),
      retrieval:env.SUPABASE_URL && env.SUPABASE_SERVER_KEY && env.OPENAI_API_KEY
        ? 'supabase-pgvector-dense'
        : env.QDRANT_URL ? 'qdrant-sparse-vectors'
        : env.DB ? 'sqlite-sparse-vectors' : 'embedded-sparse-vectors',
      semanticEmbeddings:Boolean(env.SUPABASE_URL && env.SUPABASE_SERVER_KEY && env.OPENAI_API_KEY),
      modelGeneration:env.OPENAI_API_KEY?.trim() ? 'configured' : 'disabled-no-provider-key',
      voice:'browser-web-speech-api',
      memberAccess:Boolean(env.DB),
      persistence:env.DB ? 'configured' : 'not-configured',
      timestamp:new Date().toISOString(),
    });
    if (!['GET','HEAD'].includes(request.method) || !Object.hasOwn(assets,path)) return new Response('Not found',{status:404});
    const [body,type] = assets[path];
    return new Response(request.method === 'HEAD' ? null : body, {headers:{
      'content-type':type,'cache-control':path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
      'x-content-type-options':'nosniff','referrer-policy':'same-origin','permissions-policy':'microphone=(self)',
    }});
  }
};`},
});
