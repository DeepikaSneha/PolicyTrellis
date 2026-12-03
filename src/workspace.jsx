import React, { useEffect, useRef, useState } from 'react';
import { Activity, Bookmark, MessageCircle, Plus, Settings, X } from 'lucide-react';

export const newChat = (account = 'pro-active') => ({
  session: crypto.randomUUID(), account, messages: [], previous: '',
});
export const emptyWorkspace = () => ({ current: newChat(), chats: {}, pins: [] });

function readWorkspace(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key));
    if (parsed?.current?.session && parsed.chats && Array.isArray(parsed.pins)) return { current:parsed.current, chats:parsed.chats, pins:parsed.pins };

  } catch {}
  return emptyWorkspace();
}

export function useWorkspace(user) {
  const key = 'eversure-smart-support-v1:' + (user?.id ?? 'guest');
  const [workspace, setWorkspace] = useState(() => readWorkspace(key));
  const [sync, setSync] = useState('Saved on this browser');
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(workspace)); }
    catch { setSync('Browser storage is full · current chat only'); }
  }, [workspace, key]);
  return { workspace, setWorkspace, ready:true, sync };
}
export function usePortalAccount() {
  const [account,setAccount] = useState(undefined);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch('/api/auth/session');
        const result = response.ok ? await response.json() : {account:null};
        if (active) setAccount(result.account);
      } catch { if (active) setAccount(null); }
    }
    function onOpen(event) {
      if (event.source === window.parent && event.origin === location.origin && event.data?.type === 'eversure:open-chat') refresh();
    }
    refresh();
    window.addEventListener('message',onOpen);
    return () => { active = false; window.removeEventListener('message',onOpen); };
  }, []);
  return account;
}

const title = (chat) => chat.messages.find((message) => message.role === 'user')?.text || 'New chat';
export function Sidebar({ workspace, open, settings, newConversation, selectChat, selectPin, toggleTrace, traceOpen, status, onTopic, close }) {
  const chats = Object.values(workspace.chats).sort((a,b) => b.updated - a.updated);
  return <nav className={'sidebar' + (open ? ' mobile-open' : '')} aria-label="Workspace navigation">
    <div className="side-top"><button className="side-new" onClick={newConversation}><Plus size={17} /> New chat</button><button className="close side-close" aria-label="Close navigation" onClick={close}><X size={17} /></button></div>
    <div className="side-scroll">
      <div className="side-group">
        <button className="side-link trace-link" aria-expanded={traceOpen} onClick={toggleTrace}><Activity size={17} /><span>Observability</span></button>
        <div className="nav-status" role="status">{status}</div>
      </div>
      <div className="side-group">
        <h2><Bookmark size={14} /> Saved answers</h2>
        {workspace.pins.length === 0 && <p>No saved answers yet</p>}
        {workspace.pins.map((pin) => <button key={pin.message} className="side-link side-entry" onClick={() => selectPin(pin)} title={pin.title}>{pin.title}</button>)}
      </div>
      <div className="side-group">
        <h2>Insurance help</h2>
        <button className="side-link" onClick={() => onTopic('insurance guidance')}>Explore coverage</button>
        <button className="side-link" onClick={() => onTopic('Track claim ')}>Track a claim</button>
        <button className="side-link" onClick={() => onTopic('What is my plan?')}>My policies</button>
      </div>
      <div className="side-group">
        <h2><MessageCircle size={14} /> Recent chats</h2>
        {chats.length === 0 && <p>Your chats will appear here</p>}
        {chats.map((chat) => <button key={chat.session} className={'side-link side-entry' + (workspace.current.session === chat.session ? ' selected' : '')} title={title(chat)} onClick={() => selectChat(chat)}>{title(chat)}</button>)}
      </div>
    </div>
    <button className="side-link settings-link" onClick={settings}><Settings size={17} /> Settings</button>
  </nav>;
}

export function SettingsDialog({ account, onClose, topics, onTopic, sync }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="settings-dialog" onClose={onClose} aria-labelledby="settings-title">
    <header><h2 id="settings-title">Settings</h2><button className="close" aria-label="Close Settings" onClick={() => dialog.current.close()}><X size={18} /></button></header>
    <div className="settings-body">
      <section><h3>{account ? account.name : 'Guest workspace'}</h3><p>{sync}. Support simulations use the workflow test profile selected in the conversation.</p>
        <button className="plain" onClick={() => {
          if (window.parent !== window) window.parent.postMessage({type:'eversure:account-link',signedIn:Boolean(account)},location.origin);
          else location.href = account ? '/#profile' : '/#signin';
        }}>{account ? 'Open profile settings' : 'Open PolicyTrellis sign-in'}</button></section>
      <section><h3>Support topics</h3><div className="settings-topics">{topics.map(({ icon: Icon, title, question }) => <button key={title} className="plain" onClick={() => onTopic(question)}><Icon size={15} />{title}</button>)}</div></section>
    </div>
  </dialog>;
}
