import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { Brand, Chip } from './Brand';

export default function Access({ onUnlock, expired }) {
  const [token, setToken] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(expired ? 'Your session has ended. Sign in again.' : '');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!token.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await fetch('/api/v1/admin/verify', { headers: { 'X-Admin-Token': token.trim() } });
      if (result.ok) return onUnlock(token.trim());
      setError(result.status === 429 ? 'Too many attempts. Try again in a minute.'
        : result.status === 503 ? 'Admin access is not configured on this server.'
        : result.status >= 500 ? 'The server is unavailable. Try again shortly.'
        : 'This token was not accepted. Check it and try again.');
    } catch {
      setError('Could not reach the server. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="access">
    <section className="showcase">
      <Brand/>
      <div className="device">
        <div className="grid-plane"/>
        <div className="orbit"/><div className="orbit outer"/>
        <Chip id="access"/>
      </div>
      <div className="caption"><span className="eyebrow">Control portal</span>
        <h1>License management<span>.</span></h1>
        <p>Emulator <i/> Optimizer <i/> Injector</p>
      </div>
    </section>
    <section className="gate">
      <form className="stack" onSubmit={submit}>
        <span className="tile"><Lock size={23}/></span>
        <div><h2>Admin sign in</h2><p>Enter your token to open the Knoxyy portal.</p></div>
        <label>Admin token
          <span className="field">
            <KeyRound size={17}/>
            <input required value={token} type={visible ? 'text' : 'password'}
              autoComplete="current-password" spellCheck={false} autoCapitalize="none"
              placeholder="Enter admin token" aria-invalid={!!error} aria-label="Admin token"
              onChange={e => { setToken(e.target.value); setError(''); }}/>
            <button type="button" className="text-button" onClick={() => setVisible(!visible)}>
              {visible ? 'Hide' : 'Show'}
            </button>
          </span>
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy || !token.trim()}>
          {busy ? 'Verifying…' : 'Unlock portal'}<ArrowRight size={17}/>
        </button>
        <small className="session-note"><ShieldCheck size={16}/>This session stays in this tab.</small>
      </form>
    </section>
  </main>;
}
