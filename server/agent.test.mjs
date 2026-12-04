import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleChat } from './agent.mjs';
import { index, policyIndexVersion, qdrantCollection, retrieve } from './policies.mjs';
import { localDatabase } from './sqlite.mjs';

const db = localDatabase();
const session = '12345678-1234-4234-9234-123456789abc';

async function chat(message, options = {}, env = { DB: db }) {
  const request = new Request('http://localhost/api/chat', {
    method: 'POST',
    body: JSON.stringify({ session, account: 'pro-active', scenario: 'normal', message, ...options }),
  });
  const response = await handleChat(request, env);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const events = (await response.text()).trim().split('\n\n').map((frame) => {
    const [event, data] = frame.split('\n');
    return [event.slice(7), JSON.parse(data.slice(6))];
  });
  return {
    evidence: events.find(([event]) => event === 'evidence')[1],
    answer: events.filter(([event]) => event === 'delta').map(([, data]) => data.text).join(''),
    steps: events.filter(([event]) => event === 'step').map(([, data]) => data),
    metrics: events.at(-1)[1],
  };
}

test('SQLite vector search filters by subscription and rejects unfamiliar queries', async () => {
  const pro = await retrieve('How do I troubleshoot my sign in passkey?', 'Enhanced', { DB: db });
  const starter = await retrieve('How do I troubleshoot my sign in passkey?', 'Basic', { DB: db });
  assert.equal(pro.policy.id, 'ENH-ACCESS');
  assert.equal(starter.policy.id, 'BAS-ACCESS');
  assert.equal(pro.engine, 'SQLite sparse-vector index');
  assert.equal((await retrieve('How far is the moon?', 'Enhanced', { DB: db })).policy, null);
});

test('an upgraded database builds a complete index alongside its legacy corpus', async () => {
  const upgradeDb = localDatabase();
  upgradeDb.prepare('INSERT INTO policy_vectors (version, id, tier, embedding) VALUES (?, ?, ?, ?)')
    .bind('eversure-policies-v2', 1, 'All', '[1,0]').run();
  const result = await retrieve('billing invoice download', 'Basic', { DB: upgradeDb });
  assert.equal(result.policy.id, 'ES-BILLING');
  const summary = upgradeDb.prepare('SELECT COUNT(*) AS n, MIN(json_array_length(embedding)) AS size FROM policy_vectors WHERE version = ?')
    .bind('eversure-policies-' + await policyIndexVersion()).first();
  assert.equal(summary.n, index.length);
  assert.equal(summary.size, index[0].vector.length);
});

test('an unseeded or mismatched Qdrant index falls back to SQLite', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({result:{points:[]}}));
  const result = await retrieve('billing invoice download', 'Basic', { DB: db, QDRANT_URL:'https://vectors.example.test' });
  assert.equal(result.policy.id, 'ES-BILLING');
  assert.equal(result.engine, 'SQLite sparse-vector index (provider fallback)');
});

test('verified case workflow runs three account tools, retrieves policy and records one case across retries', async () => {
  const message = 'Open a support case for a login issue.';
  const first = await chat(message);
  const retry = await chat(message);
  assert.equal(first.evidence.outcome, 'Case simulated');
  assert.deepEqual(first.steps.filter((step) => step.status === 'done').map((step) => step.id),
    ['identity', 'tier', 'contract', 'search', 'action']);
  assert.equal(first.answer, retry.answer);
  assert.match(first.answer, /ES-[A-F0-9]{16}/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM simulated_cases WHERE kind = 'enhanced'").bind().first().n, 1);
  assert.ok(first.metrics.total > first.metrics.first);
});

test('gated support cases and ungrounded queries record simulated handoffs', async () => {
  const results = await Promise.all([
    chat('Open a support case.', { account: 'pro-expired' }),
    chat('Open a support case.', { account: 'unverified' }),
    chat('How far is the moon?'),
    chat('Where are my billing invoices?', { scenario: 'tool' }),
  ]);
  for (const [index, result] of results.entries()) {
    assert.equal(result.evidence.outcome, 'Contact support');
    assert.equal(result.steps.some((step) => step.id === 'action'), false);
    assert.equal(result.steps.some((step) => step.id === 'handoff' && step.status === 'done'), index < 3);
    if (index === 2) {
      assert.equal(result.evidence.link.href, '/#contact');
      assert.match(result.answer, /simulated support handoff was recorded as ES-[A-F0-9]{16}/);
    }
    assert.doesNotMatch(result.answer, /human review/i);
  }
});

test('Qdrant retrieval and model-backed replies expose provider, latency, tokens and estimated cost', async t => {
  const billing = index.find(({policy}) => policy.id === 'ES-BILLING');
  const collection = await qdrantCollection();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (new URL(url).hostname === 'vectors.example.test') {
      assert.equal(new URL(url).pathname, '/collections/' + collection + '/points/query');
      assert.equal(options.headers['api-key'], 'test-vector-key');
      const search = JSON.parse(options.body);
      assert.deepEqual(search.with_payload, ['policyId']);
      assert.deepEqual(search.filter.must[0].match.any, ['Enhanced','All']);
      return Response.json({result:{points:[{id:billing.id,score:0.93,payload:{policyId:billing.policy.id}}]}});
    }
    assert.equal(new URL(url).hostname, 'api.openai.com');
    const request = JSON.parse(options.body);
    assert.equal(request.stream, true, 'provider generation must use streaming mode');
    assert.equal(request.stream_options.include_usage, true);
    return new Response([
      'data: ' + JSON.stringify({ choices: [{ delta: { content: '[' } }] }),
      'data: ' + JSON.stringify({ choices: [{ delta: { content: '0]' } }] }),
      'data: ' + JSON.stringify({ choices: [], usage: { prompt_tokens: 200, completion_tokens: 20 } }),
      'data: [DONE]',
      '',
    ].join('\n\n'), { headers: { 'content-type': 'text/event-stream' } });
  });
  const result = await chat('Where can I download my billing invoices?', {}, {
    DB: db, OPENAI_API_KEY: 'test-provider-key', QDRANT_URL: 'https://vectors.example.test', QDRANT_API_KEY: 'test-vector-key',
  });
  assert.equal(result.evidence.engine, 'Qdrant');
  assert.equal(result.evidence.provider, 'gpt-4o-mini');
  assert.match(result.evidence.prompt, /approved policy sentence numbers/);
  assert.equal(result.metrics.input, 200);
  assert.equal(result.metrics.output, 20);
  assert.equal(result.metrics.modelStatus, 'called');
  assert.equal(result.metrics.cost, (200 * 0.15 + 20 * 0.60) / 1e6);
  assert.ok(result.metrics.total >= result.metrics.first);
});

test('provider errors keep grounded answers; the same context works for follow-up turns', async () => {
  const results = await Promise.all([
    chat('Where can I download my billing invoices?', { scenario: 'timeout' }),
    chat('Where can I download my billing invoices?', { scenario: 'rate' }),
    chat('Can I do that?', { previous: 'How do I troubleshoot my account passkey?' }),
  ]);
  for (const result of results.slice(0, 2)) {
    assert.equal(result.evidence.outcome, 'Policy fallback');
    assert.equal(result.evidence.source.id, 'ES-BILLING');
    assert.match(result.answer, /Billing/);
    assert.equal(result.metrics.input, null);
    assert.equal(result.metrics.modelStatus, 'simulated');
  }
  assert.equal(results[2].evidence.source.id, 'ENH-ACCESS');
});

test('grounded invoices link to billing and report missing model configuration without fake usage', async () => {
  const result = await chat('Where can I download my billing invoices?');
  assert.equal(result.evidence.source.href, '/#billing');
  assert.match(result.answer, /official invoice.*issuing insurer’s secure billing portal/);
  assert.equal(result.metrics.modelStatus, 'unconfigured');
  assert.equal(result.metrics.input, null);
  assert.equal(result.metrics.output, null);
  assert.equal(result.metrics.cost, null);
});

test('approved deductible guidance can call the configured model and report actual usage', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).hostname, 'api.openai.com');
    const request = JSON.parse(options.body);
    const payload = JSON.parse(request.messages[1].content);
    assert.equal(payload.policyId, 'ES-FAQ-DEDUCTIBLE-CLAIM');
    assert.ok(payload.approvedSentences.some(sentence => sentence.includes('$950.50')));
    return new Response([
      'data: ' + JSON.stringify({ choices: [{ delta: { content: '[0]' } }] }),
      'data: ' + JSON.stringify({ choices: [], usage: { prompt_tokens: 180, completion_tokens: 10 } }),
      'data: [DONE]',
      '',
    ].join('\n\n'));
  });
  const result = await chat('If I choose a $950.50 deductible, how much do I pay when filing a claim?', {}, {
    DB: db, OPENAI_API_KEY: 'test-provider-key',
  });
  assert.equal(result.evidence.engine, 'Public guide lookup');
  assert.equal(result.evidence.provider, 'gpt-4o-mini');
  assert.match(result.answer, /\$950\.50/);
  assert.equal(result.metrics.modelStatus, 'called');
  assert.equal(result.metrics.input, 180);
  assert.equal(result.metrics.output, 10);
  assert.ok(result.metrics.cost > 0);
});

test('OpenAI 429 quota and rate errors keep approved guidance and distinct statuses', async t => {
  let code = 'insufficient_quota';
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: { code, message: 'Private provider diagnostics' } }, { status: 429 }));
  const env = { DB: db, OPENAI_API_KEY: 'test-provider-key' };
  const prompt = 'If I choose a $1,000 deductible, how much do I pay when filing a claim?';
  for (const [providerCode, modelStatus, message] of [
    ['insufficient_quota', 'quota', 'OpenAI API quota exhausted'],
    ['credit_balance_exhausted', 'quota', 'OpenAI API quota exhausted'],
    ['rate_limit_exceeded', 'rate-limited', 'OpenAI API rate limit'],
  ]) {
    code = providerCode;
    const result = await chat(prompt, {}, env);
    assert.equal(result.evidence.outcome, 'Policy fallback');
    assert.equal(result.evidence.fallback, message);
    assert.equal(result.metrics.modelStatus, modelStatus);
    assert.equal(result.metrics.input, null);
    assert.equal(result.metrics.cost, null);
    assert.match(result.answer, /not a fee just to file/);
  }
});

test('offline retrieval expands common insurance paraphrases without claiming dense semantic search', async () => {
  const cases = [
    ['Where do I find my monthly bill statement?', 'ES-BILLING'],
    ['My car was in a crash; how do I report it?', 'ES-FAQ-ACCIDENT'],
    ['What medical care can a health policy help pay for?', 'ES-HEALTH'],
    ['How can I follow the progress of a filed claim?', 'ES-CLAIMS'],
  ];
  for (const [question, expected] of cases) {
    const result = await retrieve(question, 'Enhanced', { DB: db });
    assert.equal(result.policy?.id, expected, question);
  }
});

test('chat rejects cross-origin browser requests before processing the message', async () => {
  const response = await handleChat(new Request('https://policytrellis.example/api/chat', {
    method: 'POST',
    headers: { origin: 'https://attacker.example', 'content-type': 'application/json' },
    body: JSON.stringify({ session, account: 'pro-active', scenario: 'normal', message: 'hello' }),
  }));
  assert.equal(response.status, 403);
});

test('invalid request is rejected before starting a stream', async () => {
  const response = await handleChat(new Request('http://localhost/api/chat', {
    method: 'POST', body: JSON.stringify({ session, account: 'unknown', scenario: 'normal', message: 'hello' }),
  }));
  assert.equal(response.status, 400);
});

test('greetings avoid tool calls and editing cannot replay simulated writes', async () => {
  const welcome = await chat('Hello!');
  assert.equal(welcome.evidence.outcome, 'Welcome');
  assert.equal(welcome.steps.length, 0);
  const preview = await chat('My sign-in failed. Can you open a support case?', { preview: true });
  assert.equal(preview.evidence.outcome, 'Preview');
  assert.ok(!preview.steps.some(({ id }) => id === 'action' || id === 'handoff'));
  const unsupported = await chat('How far is the moon?', { preview: true });
  assert.ok(!unsupported.steps.some(({ id }) => id === 'handoff'));
});

test('general insurance guidance streams a helpful topic menu without opening a case', async () => {
  const result = await chat('insurance guidance');
  assert.equal(result.evidence.outcome, 'Choose a guide');
  assert.match(result.answer, /health, auto, pet, renters, homeowners, or life/);
  assert.equal(result.steps.length, 0);
});

test('insurance overview questions use the right public guides without account checks or handoffs', async () => {
  const examples = [
    ['tell about health insurance', 'ES-HEALTH'],
    ['Can you tell me about health insurance?', 'ES-HEALTH'],
    ['What does pet insurance cover?', 'ES-PET'],
    ['What is auto insurance?', 'ES-AUTO'],
    ['How does renters insurance work?', 'ES-RENT'],
    ['Explain life insurance.', 'ES-LIFE'],
    ['Homeowners insurance', 'ES-HOME'],
    ['Tell me about dental insurance', 'ES-HEALTH'],
  ];
  await Promise.all(examples.map(async ([question, policy]) => {
    const result = await chat(question, { account: 'unverified' });
    assert.equal(result.evidence.source.id, policy, question);
    assert.equal(result.evidence.outcome, 'Grounded');
    assert.deepEqual(result.steps.filter(step => step.status === 'done').map(step => step.id), ['search']);
    if (policy === 'ES-HEALTH') assert.match(result.answer, /premium.*deductible/i);
  }));
});

test('an account-specific health coverage question directs the customer to their insurer', async () => {
  const result = await chat('Am I covered for surgery under my health insurance?');
  assert.equal(result.evidence.outcome, 'Contact support');
  assert.equal(result.evidence.guardrail, 'Personalized coverage or sensitive information');
  assert.ok(!result.steps.some(step => step.id === 'handoff'));
});

test('customer screenshot prompts get relevant grounded guidance rather than handoffs', async () => {
  const examples = [
    ['health', {}, /covered medical care/],
    ['can u please tell me the health insurance plan', {}, /Basic: \$185\.00 per month for 12 months/],
    ['rules to join in this insurance plan', { previous:'health' }, /Marketplace enrollment/],
    ['rules to join in this insurance plan', {}, /Which type of insurance/],
    ['documents for Health', {}, /claim form and an itemized provider bill/],
    ['to claim an insurance do i need to submit any documents', {}, /photos and repair estimates.*itemized bills/],
    ['i want to take 40k $ for home insurance...as a basic plannerr how much i need to payy', {}, /\$40,000\.00 dwelling limit.*\$46\.20.*12 months.*\$554\.40.*government-issued photo ID/i],
    ['what is my plan?', {}, /Sign in so I can check your current plan/],
  ];
  await Promise.all(examples.map(async ([question, options, expected]) => {
    const result = await chat(question, options);
    assert.match(result.answer, expected, question);
    assert.ok(!result.steps.some(step => step.id === 'handoff'), question);
  }));
});

test('routing separates policy tier, tracking, recovery and enrollment from pricing and claim documents', async () => {
  const examples = [
    ['what is my current plan', /current plan, tier, and next payment/],
    ['track my claims', /enter your CLM reference number/],
    ['auto insurance plan', /Basic: \$90\.00 per month for 4 months.*Premium: \$155\.00 per month for 6 months/],
    ['documents for health enrollment', /pay stubs or tax records/],
    ['what documents should I upload to claim health insurance', /claim form and an itemized provider bill/],
    ['iam unable to login in this website, i had an account but i forgot the email and passwordd.. can u help me', /password manager.*passkey/],
  ];
  await Promise.all(examples.map(async ([question, expected]) => {
    const result = await chat(question);
    assert.match(result.answer,expected,question);
    assert.ok(!result.steps.some(step=>step.id === 'handoff'),question);
  }));
});

test('screenshot questions use specific website pages without recording a handoff', async () => {
  const cases = [
    ['I forgot the email and password for my login', '/#guidance/recovery', /password manager.*passkey/],
    ['tell me about this PolicyTrellis company', '/#about', /compare coverage/],
    ['any opening for job in this insurance company', '/#careers', /no job openings listed/],
    ['phone number', '/#contact', /502.*555-0142/],
    ['eversure email?', '/#contact', /eversure@gmail\.com/],
    ['where is the company located', '/#contact', /Louisville/],
    ['read the claim guidance', '/#guidance/claims', /Keep your claim reference/i],
    ['what documents do I need to apply for insurance', '/#guidance/documents', /checklist/],
  ];
  await Promise.all(cases.map(async ([question, href, expected]) => {
    const result = await chat(question);
    assert.equal(result.evidence.source.href, href, question);
    assert.match(result.answer, expected, question);
    assert.doesNotMatch(result.answer, /human review|unavailable/i);
    assert.ok(!result.steps.some(step => step.id === 'handoff'));
  }));
  const plan = await chat('what is my existing plan');
  assert.equal(plan.evidence.outcome, 'Account guidance');
  assert.match(plan.answer, /current plan, tier, and next payment/);
});
