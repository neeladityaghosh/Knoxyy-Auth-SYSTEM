import React, { useEffect, useRef, useState } from 'react';
import { Activity, ArrowRight, ChevronLeft, ChevronRight, Copy, KeyRound, Lock, Search, ShieldCheck, X } from 'lucide-react';
import Chip from './PortalArt';
import { products, summarize, matches, filterNames, describe } from '../licenses';

const pageSize = 12;
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const expiry = row => row.expires_at === 'LIFETIME' ? 'Lifetime' : Number.isFinite(row.expiry) ? dateFormat.format(row.expiry) : 'Unknown';

function Manage({ row, onClose, onAction }) {
  const dialog = useRef(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  async function run(action) {
    setPending(true);
    if (await onAction(action, row.key)) onClose();
    else setPending(false);
  }
  return <dialog className="manage" ref={dialog} aria-labelledby="manage-title" onCancel={onClose}>
    <div><h2 id="manage-title">Manage license</h2><button className="icon" aria-label="Close" onClick={onClose}><X size={18} /></button></div>
    <h3>{row.username}</h3><code>{row.key}</code>
    <p>{products[row.product]} · {row.status} · {expiry(row)}</p>
    <p>HWID: {row.hwid || 'Unbound'}</p>
    <div className="manage-options">
      <button className="secondary" disabled={pending} onClick={() => run('kick')}>Force logout</button>
      <button className="secondary" disabled={pending || !row.bound} onClick={() => run('reset_hwid')}>Reset HWID</button>
      <button className="secondary" disabled={pending} onClick={() => run(row.is_active ? 'ban' : 'unban')}>{row.is_active ? 'Ban' : 'Unban'}</button>
      <button className="secondary error" disabled={pending} onClick={() => run('delete')}>Delete</button>
    </div>
  </dialog>;
}

export default function LicenseDashboard({ page, licenses, navigate, onAction, showToast }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('any');
  const [number, setNumber] = useState(1);
  const [selection, setSelection] = useState(null);
  const now = Date.now();
  const rows = licenses.map(item => describe(item, now));
  const scoped = rows.filter(row => page === 'landing' || row.product === page || row.product === 'all');
  const selected = scoped.find(row => row.key === selection);
  const totals = summarize(scoped);
  const visible = scoped.filter(row => matches(row, query.trim().toLowerCase(), filter));
  const last = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(number, last);
  const start = (current - 1) * pageSize;
  const stats = [[KeyRound, 'Total licenses', scoped.length], [Activity, 'Online now', totals.online], [ShieldCheck, 'Active keys', totals.active], [Lock, 'HWID bound', totals.bound]];
  async function copyKey(key) {
    try { await navigator.clipboard.writeText(key); showToast('License key copied.'); }
    catch { showToast('Clipboard unavailable. Select the key and copy manually.'); }
  }
  return <>
    <section className="panel totals" aria-label="License statistics">
      {stats.map(([Icon, title, value]) => <div key={title}><span><Icon size={16} />{title}</span><strong>{value}</strong></div>)}
    </section>
    {page === 'landing' && <section className="hubs" aria-label="Products">
      {['emulator', 'optimizer', 'injector'].map(id => {
        const count = rows.filter(row => row.product === id || row.product === 'all').length;
        return <button key={id} className={`panel hub ${id}`} onClick={() => navigate(id)}>
          <Chip product={id} /><span><b>{products[id]}</b><small>{count} {count === 1 ? 'license' : 'licenses'}</small></span><ArrowRight size={16} />
        </button>;
      })}
    </section>}
    <section className="panel listing" aria-labelledby="license-heading">
      <div className="toolbar">
        <h2 id="license-heading">Licenses <span>{visible.length}</span></h2>
        <div className="filters">
          <label className="field"><Search size={16} /><input type="search" placeholder="User, key, product or HWID" aria-label="Search licenses" value={query} onChange={e => { setQuery(e.target.value); setNumber(1); }} /></label>
          <select aria-label="Filter licenses" value={filter} onChange={e => { setFilter(e.target.value); setNumber(1); }}>
            {Object.entries(filterNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
      </div>
      <table aria-label="Licenses">
        <thead><tr>{['User', 'License key', 'Product', 'Status', 'Expires', 'Device', 'Actions'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{visible.slice(start, start + pageSize).map(row => <tr key={row.key}>
          <td><strong>{row.username || 'User'}</strong><small className={row.online ? 'online' : ''}>{row.online ? 'Online' : 'Offline'}</small></td>
          <td><button className="key" title="Copy license key" onClick={() => copyKey(row.key)}><code>{row.key}</code><Copy size={14} /></button></td>
          <td><span className={`product ${row.product}`}>{products[row.product] || row.product}</span></td>
          <td><span className={`badge ${row.status}`}>{row.status}</span></td>
          <td>{expiry(row)}</td><td>{row.bound ? 'Bound' : 'Unbound'}</td>
          <td><button className="secondary" onClick={() => setSelection(row.key)}>Manage</button></td>
        </tr>)}</tbody>
      </table>
      {!visible.length && <p className="empty">{query || filter !== 'any' ? 'No matching licenses.' : 'No licenses yet.'}</p>}
      <footer>{visible.length ? `${start + 1}–${Math.min(start + pageSize, visible.length)} of ${visible.length}` : '0 licenses'}
        <button className="icon secondary" aria-label="Previous page" disabled={current === 1} onClick={() => setNumber(current - 1)}><ChevronLeft size={16} /></button>
        <button className="icon secondary" aria-label="Next page" disabled={current === last} onClick={() => setNumber(current + 1)}><ChevronRight size={16} /></button>
      </footer>
    </section>
    {selected && <Manage row={selected} onClose={() => setSelection(null)} onAction={onAction} />}
  </>;
}
