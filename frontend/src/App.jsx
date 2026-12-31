import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, RotateCw, Settings, Volume2, VolumeX, Lock } from 'lucide-react';
import Access from './components/Access';
import { Brand } from './components/Brand';
import LicenseView, { HubLinks } from './components/LicenseView';
import { Dialog, LicenseModal, ManageModal } from './components/Dialogs';
import PricingView from './components/PricingView';
import SettingsView from './components/SettingsView';
import { products } from './licenses';
import { isAudioEnabled, toggleAudio, playSound } from './utils/audio';

const defaults = {
  accentColor: '#ef4444', shardsEnabled: true, shardsOpacity: .32,
  shardsSpeed: 1, density: 'comfortable', defaultHub: 'ask'
};
const pages = { overview:'Overview', ...products, pricing:'Store', settings:'Settings' };
const settingsKey = 'knoxyy_portal_settings';
const sessionKey = 'knoxyy_admin_token';
const readSettings = () => {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(settingsKey)) }; }
  catch { return defaults; }
};

function route() {
  const path = window.location.pathname.toLowerCase().replaceAll('/', '');
  return Object.hasOwn(pages, path) || path === 'dashboard' ? path : 'overview';
}

export default function App() {
  const [settings, setSettings] = useState(readSettings);
  const [token, setToken] = useState(() => {
    try { return sessionStorage.getItem(sessionKey) || ''; } catch { return ''; }
  });
  const [expired, setExpired] = useState(false);
  const changeSession = useCallback((next, expired = false) => {
    try {
      if (next) sessionStorage.setItem(sessionKey, next);
      else sessionStorage.removeItem(sessionKey);
    } catch { /* Keep the session in memory when storage is unavailable. */ }
    setExpired(expired);
    setToken(next);
  }, []);
  function update(changes) {
    const next = changes ? { ...settings, ...changes } : defaults;
    setSettings(next);
    try { localStorage.setItem(settingsKey, JSON.stringify(next)); } catch { /* Optional storage */ }
  }

  return <div className={settings.density} style={{
    '--accent': settings.accentColor, '--intensity':settings.shardsOpacity,
    '--motion':settings.shardsEnabled ? 'running' : 'paused',
    '--speed':(4 / settings.shardsSpeed)+'s'
  }}>
    {token ? <Portal token={token} changeSession={changeSession} settings={settings} update={update}/>
      : <Access onUnlock={changeSession} expired={expired}/>}
  </div>;
}

function Portal({ token, changeSession, settings, update }) {
  const [view, setView] = useState(route);
  const [modal, setModal] = useState(null);
  const [licenses, setLicenses] = useState(null);
  const [synced, setSynced] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [audio, setAudio] = useState(isAudioEnabled);
  const [toast, setToast] = useState('');
  const toastTimer = useRef();
  const request = useRef();
  const headers = { 'X-Admin-Token':token };
  const hub = Object.hasOwn(products, view);
  const chooser = view === 'dashboard';
  const screen = chooser ? 'overview' : view;

  function navigate(next, replace = false) {
    const path = next === 'overview' ? '/' : '/'+next;
    if (window.location.pathname !== path) window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
    setView(next);
    setModal(null);
    window.scrollTo(0,0);
    if (!replace) playSound('click');
  }

  useEffect(() => {
    if (chooser && Object.hasOwn(products, settings.defaultHub)) navigate(settings.defaultHub, true);
    document.title = pages[screen]+' · Knoxyy';
  }, [view, settings.defaultHub]);

  useEffect(() => {
    function back() { setView(route()); setModal(null); }
    window.addEventListener('popstate', back);
    return () => { window.removeEventListener('popstate', back); clearTimeout(toastTimer.current); };
  }, []);

  function notify(message) {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3100);
  }

  async function copy(key) {
    try { await navigator.clipboard.writeText(key); notify('Key copied'); }
    catch { notify('Clipboard unavailable. Select the key to copy it.'); }
  }

  const refresh = useCallback(async (force = false) => {
    if (request.current && !force) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setRefreshing(true);
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch('/api/v1/admin/list', { headers: { 'X-Admin-Token':token }, signal:controller.signal });
      if (controller.signal.aborted) return;
      if ([401,403].includes(res.status)) return changeSession('', true);
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!Array.isArray(data.licenses)) throw new Error();
      if (controller.signal.aborted) return;
      setLicenses(data.licenses);
      setSynced(Date.now());
      setFailed(false);
    } catch {
      if (request.current === controller) setFailed(true);
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setRefreshing(false);
      }
    }
  }, [token, changeSession]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => refresh(), 5000);
    return () => {
      clearInterval(timer);
      request.current?.abort();
      request.current = null;
    };
  }, [refresh]);

  async function post(path, payload) {
    const res = await fetch('/api/v1/admin/'+path, {
      method:'POST', headers:{...headers, 'Content-Type':'application/json'}, body:JSON.stringify(payload)
    });
    if ([401,403].includes(res.status)) {
      changeSession('', true);
      throw new Error('Session expired');
    }
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Request failed. Try again.');
    refresh(true);
    return data;
  }

  const close = () => setModal(null);
  const create = (product = hub ? view : 'emulator', days = 30, pack = '') => setModal({ product, days, pack });
  const toggle = () => setAudio(toggleAudio());
  const common = { close, post, copy, notify, toast };

  return <>
    <header className="top">
      <div className="frame">
        <button aria-label="Knoxyy overview" onClick={() => navigate('overview')}><Brand/></button>
        <nav aria-label="Portal">
          {Object.entries(pages).filter(([id]) => id !== 'settings').map(([id,name]) =>
            <button key={id} aria-current={screen === id ? 'page' : undefined} onClick={() => navigate(id)}>{name}</button>)}
        </nav>
        <div className="utilities">
          <button className="icon" aria-label="Sound" aria-pressed={audio} title="Sound" onClick={toggle}>{audio ? <Volume2/> : <VolumeX/>}</button>
          <button className="icon" aria-label="Settings" title="Settings" aria-current={view === 'settings' ? 'page' : undefined} onClick={() => navigate('settings')}><Settings/></button>
          <button className="secondary" onClick={() => changeSession('')}><Lock size={14}/>Sign out</button>
        </div>
      </div>
    </header>
    <main className="frame workspace">
      <div className="heading">
        <div><span className="eyebrow">Knoxyy / {hub ? 'Dashboard' : 'Control portal'}</span><h1>{pages[screen]}</h1></div>
        <div className="tools">
          <small className={failed ? 'warning' : synced ? 'online' : ''}><i/>{failed ? 'Sync failed' : synced ? 'Synced '+new Date(synced).toLocaleTimeString() : 'Connecting…'}</small>
          <button className="icon secondary" disabled={refreshing} title="Refresh" aria-label="Refresh" onClick={() => refresh()}><RotateCw/></button>
          <button className="primary" onClick={() => create()}><Plus size={17}/>New license</button>
        </div>
      </div>
      {failed && <p role="alert">Could not refresh licenses. {synced ? 'Showing the last synced data.' : 'Retrying automatically.'}</p>}
      {view === 'pricing' ? <PricingView create={create}/>
        : view === 'settings' ? <SettingsView settings={settings} update={update} audio={audio} toggle={toggle}
          reset={() => { update(null); if (!audio) toggle(); notify('Defaults restored'); }}/>
        : <LicenseView key={screen} view={screen} licenses={licenses} navigate={navigate} failed={failed}
          now={synced || Date.now()} create={() => create()} manage={row => setModal({row})} copy={copy}/>}
    </main>
    {chooser && <Dialog title="Choose a dashboard" close={() => navigate('overview',true)}>
      <HubLinks licenses={licenses} navigate={id => navigate(id,true)}/>
    </Dialog>}
    {modal && (modal.row ? <ManageModal row={modal.row} {...common}/> : <LicenseModal initial={modal} {...common}/>)}
    {!modal && <div className="toast" role="status">{toast}</div>}
  </>;
}
