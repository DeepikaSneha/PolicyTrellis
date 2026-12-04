నీ fileతో compare చేశాను. కింద ఉన్నది **పూర్తి `src/main.jsx`**. Code block మీద **Copy** నొక్కి, [GitHub editor](https://github.com/DeepikaSneha/PolicyTrellis/edit/main/src/main.jsx)లో click చేసి **⌘A → ⌘V** చేయి. తర్వాత **Commit changes → Render → Deploy latest commit**.

```jsx
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowUp, AudioLines, Bookmark, BookOpen, Check, ChevronDown, Circle, CircleAlert, CircleHelp, Clock3, Copy,
  FileText, Headphones, Menu, MessageCircle, Mic, Pencil, ShieldCheck, Square, Terminal, X, Zap,
} from 'lucide-react';
import { newChat, SettingsDialog, Sidebar, usePortalAccount, useWorkspace } from './workspace.jsx';
import { useVoice } from './voice.js';
import { memberHelp } from './member-help.js';
import './style.css';

const initialVoice = new URLSearchParams(location.search);
const embedded = window.top !== window;

function VoicePreviewHelp({ language }) {
  const directVoice = location.origin + '/support?' + new URLSearchParams({ voice:'1', lang:language });
  const [copyStatus, setCopyStatus] = useState('');
  const address = useRef(null);
  async function copyVoiceAddress() {
    try {
      await navigator.clipboard.writeText(directVoice);
      setCopyStatus('Address copied. Paste it into this tab’s address bar.');
    } catch {
      address.current.focus();
      address.current.select();
      setCopyStatus('Copy the selected address into this tab’s address bar.');
    }
  }
  return <div className="voice-preview-help">
    <p>This embedded view cannot request microphone access. Open PolicyTrellis directly in Chrome, then select <strong>Ask by voice</strong>. If Chrome asks for permission, select <strong>Allow</strong>.</p>
    <div className="voice-preview-actions">
      <a className="plain" href={directVoice} target="_top">Open PolicyTrellis voice in this tab</a>
      <button className="plain" type="button" onClick={copyVoiceAddress}>Copy voice address</button>
    </div>
    <label>PolicyTrellis voice address
      <input ref={address} type="url" value={directVoice} readOnly onFocus={event => event.target.select()} />
    </label>
    {copyStatus && <p role="status">{copyStatus}</p>}
  </div>;
}

const examples = [
  { icon: ShieldCheck, title: 'Pet coverage', question: 'What does pet insurance cover?', label: 'Review accident and illness options' },
  { icon: FileText, title: 'Find a receipt', question: 'Where can I find my billing payment receipts?', label: 'See billing instructions' },
  { icon: FileText, title: 'Track a claim', question: 'How do I track my claim status?', label: 'Find the claim reference and status' },
  { icon: Headphones, title: 'Open a support case', question: 'Open a support case for an account login issue.', label: 'Run the simulated workflow' },
];
const flow = [
  ['identity', 'Verify account context'], ['tier', 'Check plan tier'], ['contract', 'Check contract'], ['search', 'Search policy index'],
];
function App({ account }) {
  const { workspace, setWorkspace, ready, sync } = useWorkspace(account);
  const memory = workspace.current;
  const [settings, setSettings] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [selectedPin, setSelectedPin] = useState(null);
  const [edit, setEdit] = useState(null);
  const [feedback, setFeedback] = useState('');
  function setMemory(update) {
    setWorkspace((store) => {
      const chat = { ...update(store.current), updated: Date.now() };
      return { ...store, current: chat, chats: chat.messages.length ? { ...store.chats, [chat.session]: chat } : store.chats };
    });
  }
  const [draft, setDraft] = useState('');
  const [scenario, setScenario] = useState('normal');
  const [opened, setOpened] = useState(true);
  const [trace, setTrace] = useState(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(() => initialVoice.get('voice') === '1' ? 'voice' : 'chat');
  const [voiceLanguage, setVoiceLanguage] = useState(() => initialVoice.get('lang') === 'te-IN' ? 'te-IN' : 'en-US');
  const active = useRef(null);
  const transcript = useRef(null);
  const sequence = useRef(0);
  const previous = useRef(memory.previous);

  const voice = useVoice((text, language) => send(text, 'voice', { language }));
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [memory.messages]);
  useEffect(() => {
    if (selectedPin) document.getElementById(selectedPin.id)?.scrollIntoView({ block: 'center' });
  }, [selectedPin]);
  useEffect(() => () => active.current?.controller.abort(), []);
  useEffect(() => {
    function closeWidget(event) {
      if (event.source === window.parent && event.origin === location.origin && event.data?.type === 'eversure:close-chat') {
        voice.stop();
        interrupt();
        setMode('chat');
      }
    }
    window.addEventListener('message', closeWidget);
    return () => window.removeEventListener('message', closeWidget);
  });
  useEffect(() => { previous.current = memory.previous; }, [memory.session, ready]);

  function interrupt() {
    const turn = active.current;
    if (!turn) return;
    active.current = null;
    turn.controller.abort();
    setBusy(false);
    setMemory((current) => ({
      ...current, messages: current.messages.map((item) => item.id === turn.id
        ? { ...item, text: item.text.trim() || 'Response interrupted.', status: 'Interrupted' }
        : item),
    }));
    setTrace((current) => current && ({ ...current, summary: 'Interrupted' }));
  }

  function switchChat(chat) {
    if (chat.session === memory.session) return;
    interrupt();
    voice.stop();
    previous.current = chat.previous;
    setWorkspace((store) => ({ ...store, current: store.chats[chat.session] ?? chat }));
    setTrace(null);
    setDraft('');
    setEdit(null);
    setMode('chat');
    setNavOpen(false);
  }

  function reset(account = memory.account) {
    switchChat(newChat(account));
  }

  function selectPin(pin) {
    const chat = workspace.chats[pin.chat];
    if (!chat) return;
    switchChat(chat);
    setSelectedPin({ id: pin.message });
    setNavOpen(false);
  }

  function saveAnswer(item) {
    setWorkspace((store) => ({
      ...store,
      pins: store.pins.some((pin) => pin.message === item.id)
        ? store.pins.filter((pin) => pin.message !== item.id)
        : [{ chat: memory.session, message: item.id, title: item.source?.title ?? item.text.trim().slice(0, 56) }, ...store.pins],
    }));
  }

  async function copyMessage(item) {
    try {
      await navigator.clipboard.writeText(item.text.trim() + (item.source ? '\n\nSource: ' + item.source.id + ' · ' + item.source.title : ''));
      setFeedback('Message copied.');
    } catch {
      setFeedback('Copy unavailable. You can select and copy the text.');
    }
  }

  function submitEdit() {
    const original = memory.messages.findIndex((item) => item.id === edit.id && item.role === 'user');
    if (original < 0 || !edit.text.trim()) return;
    const chat = newChat(memory.account);
    // The original exchange stays in Recent chats. Only earlier questions are carried
    // forward, so a copied prefix can't reuse message IDs or replay an action.
    const context = memory.messages.slice(0, original).filter((item) => item.role === 'user').at(-1)?.text ?? '';
    switchChat(chat);
    send(edit.text, 'chat', { chat, context, preview: true });
  }

  async function send(text, inputMode = 'chat', options = {}) {
    const message = text.trim().slice(0, 700);
    if (!message || !ready) return;
    interrupt();
    if (inputMode === 'voice') voice.silence();
    else voice.stop();
    setFeedback('');
    const chat = options.chat ?? memory;
    const controller = new AbortController();
    const id = chat.session + ':' + Date.now() + ':' + ++sequence.current;
    const turn = { controller, id };
    active.current = turn;
    setBusy(true);
    setDraft('');
    setTrace({ steps: {}, evidence: null, metrics: null, summary: 'Running', scenario });
    setMemory((current) => ({
      ...current, previous: message, messages: [...current.messages, { id: id + ':user', role: 'user', text: message, mode: inputMode }, { id, role: 'agent', text: '', mode: inputMode }],
    }));
    const context = options.context ?? previous.current;
    previous.current = message;
    let answer = '';
    let finished = false;
    const updateAnswer = (fields) => setMemory((current) => ({
      ...current, messages: current.messages.map((entry) => entry.id === id ? { ...entry, ...fields } : entry),
    }));
    try {
      const local = memberHelp(message, account, options.language);
      if (local) {
        answer = local.text;
        updateAnswer({text:answer, link:local.href ? {href:local.href,label:local.label} : null,status:'Account records'});
        setTrace({steps:{lookup:{id:'lookup',name:'Check local member records',status:'done',detail:'This browser'}}, evidence:null,metrics:null,summary:'Account records'});
        if (inputMode === 'voice') voice.speak(answer, options.language);
        return;
      }
      const response = await fetch('/api/chat', {
        method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session: chat.session, account: chat.account, scenario, message, previous: context, preview: options.preview === true }),
      });
      if (!response.ok || !response.body) throw new Error('Stream unavailable');
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done || active.current !== turn) break;
        buffer += value;
        let end;
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          const [event, payload] = frame.split('\n');
          const data = JSON.parse(payload.slice(6));
          switch (event.slice(7)) {
            case 'step':
              setTrace((current) => ({ ...current, steps: { ...current.steps, [data.id]: data } }));
              break;
            case 'evidence':
              setTrace((current) => ({ ...current, evidence: data, summary: data.outcome }));
              updateAnswer({ source: data.source, link: data.link, status: data.outcome, scenario });
              break;
            case 'delta':
              answer += data.text;
              updateAnswer({ text: answer });
              break;
            case 'metrics':
              finished = true;
              setTrace((current) => ({ ...current, metrics: data }));
              break;
          }
        }
      }
      if (active.current === turn && !finished) throw new Error('Incomplete stream');
      if (active.current === turn && inputMode === 'voice') voice.speak(answer, options.language);
    } catch {
      if (active.current === turn) {
        setTrace((current) => ({ ...current, summary: 'Connection lost' }));
        updateAnswer({ text: (answer && answer.trim() + '\n\n') + 'The connection ended before the response completed. Please try again.', status: 'Connection lost' });
      }
    } finally {
      if (active.current === turn) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  const selectVoice = () => {
    setMode('voice');
    if (voice.enabled || voice.blockedByPolicy) return;
    interrupt();
    voice.start(voiceLanguage);
  };
  const selectChat = () => {
    voice.stop();
    setMode('chat');
  };
  const steps = [...flow.map(([id, name]) => trace?.steps[id] || { id, name }), ...Object.values(trace?.steps ?? {}).filter((step) => !flow.some(([id]) => id === step.id))];
  const currentStep = Object.values(trace?.steps ?? {}).find((step) => step.status === 'running');
  const metrics = trace?.metrics;
  const policyReply = trace?.summary === 'Policy fallback' && trace.scenario === 'normal';
  const policyReplyComplete = policyReply && Boolean(metrics);
  const modelLabel = {
    called: 'Usage unavailable',
    failed: 'Provider request failed',
    quota: 'OpenAI quota exhausted',
    'rate-limited': 'OpenAI rate limit',
    simulated: 'Simulated provider failure',
    unconfigured: 'Model key required',
    skipped: 'Policy or workflow only',
  }[metrics?.modelStatus] ?? 'Usage unavailable';
  const tokenLabel = !metrics ? '—' : metrics.input == null ? (policyReply ? '—' : modelLabel) : metrics.input + ' / ' + metrics.output;
  const costLabel = !metrics ? '—'
    : metrics.cost != null ? '$' + metrics.cost.toFixed(5)
    : policyReply ? '—'
    : metrics.input != null ? 'Rate unavailable'
    : ['called', 'failed', 'quota', 'rate-limited'].includes(metrics.modelStatus) ? 'Usage unavailable' : 'No generation charge';
  const score = trace?.evidence?.score;
  const status = policyReply ? (policyReplyComplete ? 'Answered from approved policy' : 'Running')
    : trace?.summary || 'Waiting for a request';
  const toggleTrace = () => { setOpened(!opened); setNavOpen(false); };
  const topics = [
    { ...examples[0], title: 'Pet coverage' },
    { ...examples[1], title: 'Billing' },
    { ...examples[2], title: 'Claims' },
    { ...examples[3], title: 'Support cases', question: 'How does priority support work on my plan?' },
  ];
  function openTopic(question) {
    setSettings(false);
    setNavOpen(false);
    setDraft(question);
    requestAnimationFrame(() => document.querySelector('.composer input')?.focus());
  }
  if (!ready) return <main className="loading-workspace"><Activity size={19} /> {sync}</main>;

  return (
    <main className="shell">
      <header className="topbar">
        {!embedded && <a className="back-to-site" href="/">Back to PolicyTrellis</a>}
        <div className="brand"><button className="plain mobile-menu" aria-label="Open navigation" onClick={() => setNavOpen(!navOpen)}><Menu size={19} /></button><span className="brand-mark"><AudioLines size={23} /></span><strong>PolicyTrellis</strong><span className="brand-divider"></span><span className="workspace-label">Support workspace</span></div>
        <button className="trace-toggle" aria-expanded={opened} onClick={toggleTrace}><Activity size={16} /> Observability <span className="status-dot"></span></button>
      </header>

      <div className="workspace">
        {navOpen && <button className="mobile-scrim" aria-label="Close navigation overlay" onClick={() => setNavOpen(false)} />}
        <Sidebar workspace={workspace} open={navOpen} settings={() => { setSettings(true); setNavOpen(false); }}
          newConversation={() => reset()} selectChat={(chat) => { switchChat(chat); setNavOpen(false); }} selectPin={selectPin}
          toggleTrace={toggleTrace} traceOpen={opened} status={status} onTopic={openTopic} close={() => setNavOpen(false)} />
        <section className="conversation" aria-label="Support conversation">
          <div className="conversation-bar">
            <div><h1>SmartSupport AI</h1><p>Insurance guidance, member support, and claims.</p></div>
          </div>

          <div className="session-bar">
            <div className="tabs" role="group" aria-label="Conversation mode">
              <button aria-pressed={mode === 'chat'} onClick={selectChat}><MessageCircle size={15} /> Chat</button>
              <button aria-pressed={mode === 'voice'} onClick={selectVoice}><Mic size={15} /> Live voice</button>
            </div>
            <label className="voice-language"><span>Voice language</span><select value={voiceLanguage} disabled={voice.enabled} onChange={event => setVoiceLanguage(event.target.value)}>
              <option value="en-US">English</option><option value="te-IN">తెలుగు</option>
            </select></label>
            <label className="fixture"><ShieldCheck size={15} /><span className="sr-only">Workflow test profile</span><select value={memory.account} onChange={(e) => reset(e.target.value)}>
              <option value="pro-active">Workflow: Premium · Active</option><option value="starter-active">Workflow: Basic · Active</option><option value="pro-expired">Workflow: Premium · Expired</option><option value="unverified">Workflow: Unverified</option>
            </select><ChevronDown size={13} /></label>
          </div>

          {mode === 'voice' && voice.blockedByPolicy && <div className="voice-panel">
            <div className="voice-icon"><Mic size={19} /></div>
            {embedded ? <VoicePreviewHelp language={voiceLanguage} />
              : <p className="voice-state">Microphone access is blocked for this page. You can keep chatting by text.</p>}
          </div>}
          {mode === 'voice' && !voice.blockedByPolicy && <div className="voice-panel">
            <div className="voice-icon"><Mic size={19} /></div>
            <div className="voice-state">
              <strong role="status">{voice.speaking ? 'Reply playing · Microphone off'
                : voice.phase === 'listening' ? 'Listening for one question'
                : voice.phase === 'starting' ? 'Starting microphone'
                : voice.phase === 'transcribing' ? 'Finishing transcript · Microphone off' : 'Microphone off'}</strong>
              <span>{voice.issue || (voice.caption ? 'Transcript' : 'Select Ask by voice to start. You can also type below.')}</span>
              {voice.caption && <span className="voice-caption" aria-label="Voice transcript">{voice.caption}</span>}
            </div>
            <div className={'waveform' + (voice.speaking ? ' speaking' : '')} ref={voice.level} aria-hidden="true">{Array.from({ length: 13 }, (_, i) => <i key={i} style={{ '--delay': (i % 5) * 75 + 'ms' }} />)}</div>

            {voice.phase === 'listening' && <button className="plain" onClick={voice.finishQuestion}>Finish question</button>}
            {voice.enabled ? <button className="plain square-control" aria-label="Cancel voice capture" title="Cancel voice capture" onClick={voice.stop}><X size={16} /></button>
              : <button className="plain" onClick={selectVoice}>{busy || voice.speaking ? 'Interrupt and ask' : voice.caption ? 'Ask next question' : 'Ask by voice'}</button>}
          </div>}

          <div className="transcript" ref={transcript}>
            {memory.messages.length === 0 ? <div className="welcome">
              <span className="hero-mark"><AudioLines size={32} strokeWidth={1.7} /></span>
              <h2>How can I help?</h2>
              <p>Ask a question or try a support workflow below.</p>
              <div className="examples">
                {examples.map(({ icon: Icon, title, label, question }) => <button key={title} onClick={() => send(question)}><Icon size={18} /><strong>{title}</strong><span>{label}</span></button>)}
              </div>
            </div> : <div className="messages">
              {memory.messages.map((item) => <div className={'message ' + item.role} key={item.id} id={item.id}>
                <div className="message-meta">{item.role === 'agent' && <span className="mini-mark"><AudioLines size={13} /></span>}{item.role === 'agent' ? 'SmartSupport' : 'You'}{item.mode === 'voice' && <Mic size={12} />}</div>
                {edit?.id === item.id ? <form className="message-edit" onSubmit={(e) => { e.preventDefault(); submitEdit(); }}><textarea aria-label="Edited message" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} maxLength={700} autoFocus /><div><button type="button" className="plain" onClick={() => setEdit(null)}>Cancel</button><button className="plain" disabled={!edit.text.trim()}>Send as new chat</button></div></form> : <div className="message-text">{item.text || <span className="working"><Activity size={14} /> {currentStep?.name || 'Preparing response'}…</span>}</div>}
                {item.text && edit?.id !== item.id && (item.role === 'user' || !busy || !item.id.startsWith(active.current?.id ?? 'no-current-turn')) && <div className="message-actions">
                  <button onClick={() => copyMessage(item)} aria-label="Copy message" title="Copy message"><Copy size={14} /></button>
                  {item.role === 'user' ? <button onClick={() => setEdit({ id: item.id, text: item.text })} aria-label="Edit message" title="Edit message"><Pencil size={14} /></button>
                    : <button onClick={() => saveAnswer(item)} aria-label="Save answer" aria-pressed={workspace.pins.some((pin) => pin.message === item.id)} title="Save answer"><Bookmark size={14} /></button>}
                </div>}
                {item.link && <p><a href={item.link.href} onClick={event => {
                  if (window.parent === window) return;
                  event.preventDefault();
                  window.parent.postMessage({type:'eversure:member-link',href:item.link.href},location.origin);
                }}>{item.link.label}</a></p>}
                {item.source && <details className="citation"><summary><BookOpen size={14} /> {item.source.id} · {item.source.title}</summary><p>{item.source.text}</p></details>}
                {item.status === 'Choose a guide' && item.text && <div className="guide-actions" aria-label="Insurance categories">
                  {['Health','Auto','Pet','Renters','Homeowners','Life'].map(category => <button type="button" key={category} className="plain" onClick={() => send(category)}>{category}</button>)}
                </div>}
                {item.source?.href && <p><a href={item.source.href} onClick={event => {
                  if (window.parent === window) return;
                  event.preventDefault();
                  window.parent.postMessage({type:'eversure:member-link',href:item.source.href},location.origin);
                }}>{item.source.label ?? (item.source.href.includes('/estimates') ? 'Open calculator' : item.source.href === '/#claims' ? 'Open claim tracker' : 'Open guide')}</a></p>}
                {item.status && item.status !== 'Grounded' &&
                  (item.status !== 'Policy fallback' || (item.scenario && item.scenario !== 'normal')) &&
                  <span className="outcome">{item.status}</span>}
              </div>)}
            </div>}
          </div>

          <div className="composer-area">
            <form className="composer" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
              <input aria-label="Message" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask a support question…" maxLength={700} />
              <button type="button" className="composer-voice" aria-label={voice.enabled ? 'Cancel microphone' : 'Start microphone'} onClick={voice.enabled ? voice.stop : selectVoice}><Mic size={19} /></button>
              {busy || voice.speaking ? <button type="button" className="send" aria-label="Stop response" title="Stop response" onClick={() => { voice.silence(); interrupt(); }}><Square size={15} /></button>
                : <button className="send" aria-label="Send message" disabled={!draft.trim()}><ArrowUp size={19} /></button>}
            </form>
            <span className="sr-only" role="status">{feedback}</span><p className="footer-note"><ShieldCheck size={13} /> Keep identity, medical, and payment documents out of chat</p>
          </div>
        </section>

        {opened && <aside className="observability" aria-label="Observability">
          <header className="obs-head"><span className="obs-icon"><Activity size={18} /></span><div><h2>Observability</h2><p>Latest turn</p></div><button className="close" aria-label="Close observability" onClick={() => setOpened(false)}><X size={18} /></button></header>
          <div className="obs-body">
            <div className="trace-state"><span className={'state-light ' + (busy ? 'running' : '')}></span>{status}</div>
            <section className="obs-section">
              <h3><Zap size={14} /> Tool execution</h3>
              <ol className="steps">{steps.map((step) => {
                const composition = step.id === 'compose';
                const recovered = composition && policyReplyComplete;
                const finishingReply = composition && !metrics && trace?.scenario === 'normal' &&
                  (policyReply || (step.status === 'failed' && trace.summary === 'Running'));
                const fallback = composition && !policyReply && trace?.summary === 'Policy fallback';
                const status = recovered ? 'done' : finishingReply ? 'running' : fallback ? 'fallback' : step.status || 'pending';
                const Icon = { done: Check, failed: CircleAlert, fallback: CircleAlert, running: Activity }[status] || Circle;
                return <li key={step.id} className={status}>
                  <span className="step-icon" aria-hidden="true"><Icon size={status === 'pending' ? 8 : 12} /></span>
                  <div>
                    <strong>{recovered ? 'Reply from approved policy' : step.name}</strong>
                    {fallback && <small className="step-fallback">Policy fallback used</small>}
                    {status === 'failed' && <small>Step failed</small>}
                    {step.detail && !recovered && !finishingReply && <small>{step.detail}</small>}
                  </div>
                  <span className="step-time">{step.ms === undefined ? '—' : step.ms + ' ms'}</span>
                </li>;
              })}</ol>
            </section>
            <section className="obs-section">
              <h3><Clock3 size={14} /> Performance</h3>
              <dl className="metrics">
                <div><dt>First response</dt><dd>{trace?.metrics?.first == null ? '—' : trace.metrics.first + ' ms'}</dd></div>
                <div><dt>Total latency</dt><dd>{trace?.metrics?.total == null ? '—' : trace.metrics.total + ' ms'}</dd></div>
                <div><dt>Tokens in / out</dt><dd>{tokenLabel}</dd></div>
                <div><dt>Estimated cost</dt><dd>{costLabel}</dd></div>
              </dl>
            </section>
            <section className="obs-section">
              <h3><Terminal size={14} /> Prompt and grounding</h3>
              <div className="evidence">
                <div><span>Generation</span><strong>{policyReply ? 'Approved policy' : trace?.evidence?.provider || '—'}</strong></div>
                <div><span>Retrieval score</span><strong>{score == null ? '—' : score.toFixed(3)}</strong></div>
                {trace?.evidence?.engine && <div><span>Vector index</span><strong>{trace.evidence.engine}</strong></div>}
                {trace?.evidence?.source && <div><span>Policy</span><strong>{trace.evidence.source.id}</strong></div>}
                {trace?.evidence?.fallback && (policyReply
                  ? <details><summary>Provider diagnostics</summary><p>{trace.evidence.fallback}</p></details>
                  : <p>{trace.evidence.fallback}</p>)}
                {trace?.evidence?.guardrail && <p>{trace.evidence.guardrail}</p>}
                {trace?.evidence?.prompt && <details><summary>View system prompt</summary><p>{trace.evidence.prompt}</p></details>}
              </div>
            </section>
            <section className="obs-section scenarios">
              <h3><CircleHelp size={14} /> Failure simulation</h3>
              <label className="scenario-select"><span className="sr-only">Failure simulation</span><select value={scenario} onChange={(e) => setScenario(e.target.value)}>
                <option value="normal">Normal operation</option><option value="tool">Plan tier tool failure</option><option value="timeout">LLM timeout</option><option value="rate">LLM rate limit</option>
              </select><ChevronDown size={14} /></label>
            </section>
          </div>
        </aside>}
      </div>
      {settings && <SettingsDialog account={account} onClose={() => setSettings(false)} topics={topics} onTopic={openTopic} sync={sync} />}
    </main>
  );
}

function SmartSupport() {
  const account = usePortalAccount();
  if (account === undefined) return <main className="loading-workspace">Loading SmartSupport…</main>;
  return <App key={account?.id ?? 'guest'} account={account} />;
}

createRoot(document.getElementById('root')).render(<SmartSupport />);
```
