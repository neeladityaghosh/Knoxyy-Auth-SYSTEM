import React, { useEffect, useRef, useState } from 'react';
import { Ban, CircleCheck, Copy, KeyRound, RotateCcw, ShieldCheck, Trash, UserX, X } from 'lucide-react';
import { labels, productOf, formatExpiry } from '../licenses';
import { playSound } from '../utils/audio';

export function Dialog({ title, children, close, busy }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <header><h2 id="dialog-title">{title}</h2><button disabled={busy} className="icon" onClick={close} aria-label="Close"><X size={19}/></button></header>
    {children}
  </dialog>;
}

export function LicenseModal({ initial, close, post, copy, toast }) {
  const [product, setProduct] = useState(initial.product);
  const [days, setDays] = useState(initial.days);
  const [username, setUsername] = useState('');
  const [issued, setIssued] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (busy || !username.trim()) return;
    setBusy(true);
    setError('');
    try {
      const data = await post('create_key', { username: username.trim(), product, days: Number(days) });
      setIssued(data);
      playSound('activate');
      await copy(data.key);
    } catch (err) {
      setError(err.message);
      playSound('error');
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title={issued ? 'License created' : 'New license'} close={close} busy={busy}>
    {issued ? <div className="stack">
      <div className="success"><CircleCheck/> {issued.username} · {labels[issued.product || product]}</div>
      <code className="key">{issued.key}</code>
      <small role="status">{toast}</small>
      <p>Expires · {formatExpiry(issued.expires_at)}</p>
      <footer><button className="secondary" onClick={close}>Done</button>
        <button className="primary" onClick={() => copy(issued.key)}><Copy size={16}/>Copy key</button></footer>
    </div> : <form className="stack" onSubmit={submit}>
      {initial.pack && <p>Selected pack · {initial.pack}</p>}
      <label>Username<input required maxLength={64} disabled={busy} placeholder="Enter username" value={username} onChange={e => setUsername(e.target.value)}/></label>
      <label>Product<select disabled={busy} value={product} onChange={e => setProduct(e.target.value)}>
        {Object.entries(labels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Duration<select disabled={busy} value={days} onChange={e => setDays(e.target.value)}>
        {[7, 30, 90, 365, -1].map(d => <option key={d} value={d}>{d === -1 ? 'Lifetime' : d+' days'}</option>)}
      </select></label>
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} className="secondary" onClick={close}>Cancel</button>
        <button className="primary" disabled={busy || !username.trim()}><KeyRound size={16}/>{busy ? 'Creating…' : 'Generate key'}</button></footer>
    </form>}
  </Dialog>;
}

const actions = {
  kick: [UserX, 'Kick user', 'The client will be signed out on its next heartbeat.'],
  reset_hwid: [RotateCcw, 'Reset HWID', 'This removes the device binding so another PC can activate this key.'],
  ban: [Ban, 'Ban license', 'This blocks access and signs the user out. You can unban the key later.'],
  unban: [ShieldCheck, 'Unban license', 'This restores access if the license has not expired.'],
  delete: [Trash, 'Delete license', 'This permanently deletes the license. You cannot undo this action.']
};

export function ManageModal({ row, close, post, copy, notify, toast }) {
  const [action, setAction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const options = ['kick','reset_hwid',row.is_active ? 'ban' : 'unban','delete'];

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      await post('action', { key: row.key, action });
      notify(actions[action][1]+' · Done');
      close();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title={action ? actions[action][1]+'?' : 'Manage license'} close={close} busy={busy}>
    <div className="stack">
      <div><h3>{row.username || 'User'}</h3><p>{labels[productOf(row)]} · {formatExpiry(row.expires_at)}</p></div>
      <button className="key" onClick={() => copy(row.key)}><code>{row.key}</code><Copy size={16}/></button>
      {toast && <small role="status">{toast}</small>}
      {action ? <>
        <p>{actions[action][2]}</p>
        {error && <p role="alert">{error}</p>}
        <footer><button disabled={busy} className="secondary" onClick={() => { setError(''); setAction(''); }}>Back</button>
          <button disabled={busy} className={['ban','delete'].includes(action) ? 'primary danger' : 'primary'} onClick={confirm}>
            {busy ? 'Working…' : actions[action][1]}
          </button></footer>
      </> : <>
        <div><small>Hardware ID</small><code>{row.hwid || 'Unbound'}</code></div>
        <div className="actions">{options.map(id => {
          const [Icon, name] = actions[id];
          return <button key={id} className={'secondary '+id} onClick={() => setAction(id)}><Icon size={16}/>{name}</button>;
        })}</div>
      </>}
    </div>
  </Dialog>;
}
