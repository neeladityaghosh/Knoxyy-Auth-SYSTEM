import React, { useState } from 'react';
import { Activity, ArrowRight, Copy, KeyRound, Lock, Search, ShieldCheck, X } from 'lucide-react';
import { Chip } from './Brand';
import { products, labels, productOf, inHub, online, licenseStatus, matches, formatExpiry } from '../licenses';

export function HubLinks({ licenses, navigate }) {
  return <div className="hubs">
    {Object.entries(products).map(([id, name]) => {
      const count = licenses?.filter(row => inHub(row, id)).length;
      return <button className={'panel hub '+id} key={id} onClick={() => navigate(id)}>
        <Chip id={id+'-art'} variant={id}/>
        <span>{name}<small>{count ?? '—'} {count === 1 ? 'license' : 'licenses'}</small></span>
        <ArrowRight size={17}/>
      </button>;
    })}
  </div>;
}

function Totals({ rows, now }) {
  const metrics = [
    [KeyRound, 'Total licenses', rows?.length],
    [Activity, 'Online now', rows?.filter(r => online(r, now)).length],
    [ShieldCheck, 'Active keys', rows?.filter(r => licenseStatus(r, now) === 'Active').length],
    [Lock, 'HWID bound', rows?.filter(r => r.hwid?.trim()).length]
  ];
  return <section className="panel totals" aria-label="License totals">
    {metrics.map(([Icon, label, count]) => <div key={label}>
      <span><Icon size={16}/>{label}</span><strong>{count?.toLocaleString() ?? '—'}</strong>
    </div>)}
  </section>;
}

export default function LicenseView({ view, licenses, navigate, create, manage, copy, now, failed }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [page, setPage] = useState(0);
  const rows = licenses?.filter(row => inHub(row, view));
  const results = rows?.filter(row => matches(row, query, filter, now)) || [];
  const size = 12;
  const last = Math.max(0, Math.ceil(results.length / size) - 1);
  const start = Math.min(page, last) * size;
  const overview = view === 'overview';
  const filters = ['All','Active','Online','Bound','Unbound','Expired','Banned','VIP',
    ...(overview ? Object.values(products) : [products[view]])];

  return <>
    <Totals rows={rows} now={now}/>
    {overview && <HubLinks licenses={licenses} navigate={navigate}/>}
    <section className="panel listing" aria-label="Licenses">
      <div className="toolbar">
        <h2>Licenses <span className="count">{results.length}</span></h2>
        <div className="filters">
          <div className="field"><Search size={16}/>
            <input type="text" value={query} aria-label="Search licenses" placeholder="User, key, product or HWID"
              onChange={e => { setQuery(e.target.value); setPage(0); }}/>
            {query && <button className="icon" aria-label="Clear search" onClick={() => { setQuery(''); setPage(0); }}><X size={15}/></button>}
          </div>
          <select value={filter} aria-label="Filter licenses" onChange={e => { setFilter(e.target.value); setPage(0); }}>
            {filters.map(f => <option key={f} value={f}>{f === 'All' ? 'All licenses' : f === 'VIP' ? 'All products (VIP)' : f}</option>)}
          </select>
        </div>
      </div>
      {results.length > 0 ? <>
        <table>
          <thead><tr>{['User','License key','Product','Status','Expires','Device','Actions'].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{results.slice(start, start + size).map(row => {
            const status = licenseStatus(row, now);
            const prod = productOf(row);
            const live = online(row, now);
            return <tr key={row.key}>
              <td><strong>{row.username || 'User'}</strong>
                <small className={live ? 'online' : ''}><i/>{live ? 'Online' : 'Offline'}</small></td>
              <td><button className="copy" onClick={() => copy(row.key)} title={'Copy '+row.key}>
                <code>{row.key}</code><Copy size={14}/></button></td>
              <td><span className={'product '+prod}>{labels[prod] || prod}</span></td>
              <td><span className={'badge '+status}>{status}</span></td>
              <td>{formatExpiry(row.expires_at)}</td>
              <td title={row.hwid || ''}>{row.hwid?.trim() ? 'Bound' : 'Unbound'}</td>
              <td><button className="secondary" onClick={() => manage(row)}>Manage</button></td>
            </tr>;
          })}</tbody>
        </table>
        {last > 0 && <footer>
          <small>{start + 1}–{Math.min(start + size, results.length)} of {results.length}</small>
          <button className="secondary" disabled={!start} onClick={() => setPage(start/size - 1)}>Previous</button>
          <button className="secondary" disabled={start/size === last} onClick={() => setPage(start/size + 1)}>Next</button>
        </footer>}
      </> : <div className="empty">
        <span className="tile">{rows?.length ? <Search/> : <KeyRound/>}</span>
        {!licenses ? <h3>{failed ? 'Unable to load licenses' : 'Loading licenses…'}</h3>
          : rows.length ? <><h3>No matching licenses</h3>
            <button className="text-button" onClick={() => { setQuery(''); setFilter('All'); setPage(0); }}>Clear search and filters</button></>
          : <><h3>No licenses yet</h3><button className="text-button" onClick={create}>Create your first license <ArrowRight size={15}/></button></>}
      </div>}
    </section>
  </>;
}
