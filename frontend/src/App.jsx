import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Plus, RefreshCw, Settings, Volume2, VolumeX } from 'lucide-react';
import { isAudioEnabled, toggleAudio } from './utils/audio';
import LicenseModal from './components/LicenseModal';
import PricingView from './components/PricingView';
import PortalSettings from './components/PortalSettings';
import LicenseDashboard from './components/LicenseDashboard';

const sessionKey = 'knoxyy_admin_token';
const settingsKey = 'knoxyy_portal_settings';
const defaults = { accentColor: '#ef4444', shardsEnabled: true, shardsOpacity: 0.32, shardsSpeed: 1, density: 'comfortable', defaultHub: 'ask' };
const pages = { landing: 'Overview', emulator: 'Emulator', optimizer: 'Optimizer', injector: 'Injector', pricing: 'Store', settings: 'Settings' };

function Brand({ onClick }) {
  return <button type="button" className="brand" aria-label="Knoxyy overview" onClick={onClick}>
    <svg width="32" height="32" viewBox="0 0 48 48" aria-hidden="true"><path fill="var(--accent)" d="M8 4h11l-3 16L34 4h14L24 25l15 19H25L13 28l-3 16H0z" /></svg>KNOXYY
  </button>;
}

function Login({ onLogin }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function verify(event) {
    event.preventDefault();
    const token = event.currentTarget.elements.token.value.trim();
    if (!token || busy) return setError('Enter your admin token.');
    setBusy(true);
    try {
      const response = await fetch('/api/v1/admin/verify', { headers: { 'X-Admin-Token': token }, cache: 'no-store' });
      if (response.ok && (await response.json()).success) {
        try { sessionStorage.setItem(sessionKey, token); } catch { /* In-memory session only. */ }
        onLogin(token);
      } else setError(response.status === 429 ? 'Too many attempts. Wait a minute and retry.' : 'Could not verify your admin token.');
    } catch { setError('Cannot reach the server. Please retry.'); }
    finally { setBusy(false); }
  }
  return <main className="login"><form className="panel" onSubmit={verify}>
    <Brand onClick={() => window.location.assign('/')} />
    <h1>Admin access</h1>
    <label htmlFor="token">Admin token</label>
    <input id="token" name="token" type="password" autoComplete="current-password" required autoFocus onChange={() => setError('')} />
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}><Lock size={16} />{busy ? 'Verifying…' : 'Unlock portal'}</button>
  </form></main>;
}

function currentPage(defaultHub) {
  const slug = location.pathname.split('/')[1];
  if (slug === 'dashboard') return Object.hasOwn(pages, defaultHub) ? defaultHub : 'landing';
  return Object.hasOwn(pages, slug) ? slug : 'landing';
}

function Portal({ token, onLogout }) {
  const [settings, setSettings] = useState(() => {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(settingsKey)) }; } catch { return defaults; }
  });
  const [page, setPage] = useState(() => currentPage(settings.defaultHub));
  const [sound, setSound] = useState(isAudioEnabled);
  const [licenses, setLicenses] = useState(null);
  const [synced, setSynced] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState('');
  const request = useRef(null);
  const dashboard = page !== 'pricing' && page !== 'settings';
  const toggleSound = () => setSound(toggleAudio());

  useEffect(() => {
    const back = () => { setPage(currentPage(settings.defaultHub)); setModal(null); };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [settings.defaultHub]);
  useEffect(() => { document.title = `${pages[page]} · Knoxyy`; }, [page]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  function navigate(next) {
    if (next !== page) history.pushState(null, '', next === 'landing' ? '/' : `/${next}`);
    setPage(next);
    window.scrollTo(0, 0);
  }
  function updateSettings(changes) {
    const next = { ...settings, ...changes };
    setSettings(next);
    try { localStorage.setItem(settingsKey, JSON.stringify(next)); } catch { setToast('Settings could not be saved.'); }
  }

  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const response = await fetch('/api/v1/admin/list', {
        headers: { 'X-Admin-Token': token }, cache: 'no-store', signal: controller.signal
      });
      if (response.status === 401 || response.status === 403) return onLogout();
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data.licenses)) throw new Error();
      setLicenses(data.licenses);
      setSynced(new Date().toLocaleTimeString());
      setError('');
    } catch {
      if (!controller.signal.aborted) setError('Sync failed. Retry to get the latest licenses.');
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }, [token, onLogout]);
  useEffect(() => {
    refresh();
    const timer = setInterval(() => { if (!document.hidden && !request.current) refresh(); }, 5000);
    return () => { clearInterval(timer); request.current?.abort(); };
  }, [refresh]);

  async function performAction(action, key) {
    if (!window.confirm(`Confirm ${action.replace('_', ' ')} for ${key}?${action === 'delete' ? ' This cannot be undone.' : ''}`)) return false;
    try {
      const response = await fetch('/api/v1/admin/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Token': token },
        body: JSON.stringify({ action, key })
      });
      if (response.status === 401 || response.status === 403) return onLogout();
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error();
      setToast(action === 'delete' ? 'License deleted.' : 'License updated.');
      await refresh();
      return true;
    } catch { setToast('Could not update this license.'); return false; }
  }

  const openCreate = (product, days = 30) => setModal({ product, days });
  const SoundIcon = sound ? Volume2 : VolumeX;
  const soundLabel = sound ? 'Mute sounds' : 'Enable sounds';
  return <div className={settings.density} style={{ '--accent': settings.accentColor, '--motion': settings.shardsEnabled ? 'running' : 'paused', '--intensity': settings.shardsOpacity, '--speed': `${4 / settings.shardsSpeed}s` }}>
    <header className="top"><div className="frame">
      <Brand onClick={() => navigate('landing')} />
      <nav aria-label="Dashboard">{Object.entries(pages).filter(([p]) => p !== 'settings').map(([p, title]) =>
        <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => navigate(p)}>{title}</button>
      )}</nav>
      <div className="utilities">
        <button className="icon" aria-label={soundLabel} title={soundLabel} onClick={toggleSound}><SoundIcon size={18} /></button>
        <button className="icon" aria-label="Settings" title="Settings" onClick={() => navigate('settings')}><Settings size={18} /></button>
        <button className="secondary" onClick={onLogout}><Lock size={14} /> Sign out</button>
      </div>
    </div></header>
    <main className="frame workspace">
      <div className="heading">
        <div><div className="eyebrow">Knoxyy / Control portal</div><h1>{pages[page]}</h1></div>
        {dashboard && <div className="actions">
          <span className={'sync' + (error ? ' error' : '')}>{error ? 'Offline' : synced ? `Synced ${synced}` : 'Syncing…'}</span>
          <button className="secondary icon" disabled={busy} title="Refresh" aria-label="Refresh" onClick={refresh}><RefreshCw size={16} /></button>
          <button className="primary" onClick={() => openCreate(page === 'optimizer' ? 'optimizer' : page === 'injector' ? 'all' : 'emulator')}><Plus size={17} /> New license</button>
        </div>}
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {dashboard && licenses && <LicenseDashboard key={page} page={page} licenses={licenses} navigate={navigate} onAction={performAction} showToast={setToast} />}
      {dashboard && !licenses && !error && <p role="status">Loading licenses…</p>}
      {page === 'pricing' && <PricingView onOpenCreate={openCreate} />}
      {page === 'settings' && <PortalSettings settings={settings} onUpdateSettings={updateSettings} onResetSettings={() => { updateSettings(defaults); if (!sound) toggleSound(); }} sound={sound} onToggleSound={toggleSound} />}
    </main>
    {modal && <LicenseModal isOpen onClose={() => setModal(null)} initialProductOrTier={modal.product} initialDays={modal.days} adminToken={token} onCreated={refresh} showToast={setToast} />}
    {toast && <div role="status" className="panel toast">{toast}</div>}
  </div>;
}

export default function App() {
  const [token, setToken] = useState(() => {
    try { return sessionStorage.getItem(sessionKey) || ''; } catch { return ''; }
  });
  const logout = useCallback(() => {
    try { sessionStorage.removeItem(sessionKey); } catch { /* Session storage unavailable. */ }
    setToken('');
    document.title = 'Admin access · Knoxyy';
  }, []);
  return token ? <Portal token={token} onLogout={logout} /> : <Login onLogin={setToken} />;
}
