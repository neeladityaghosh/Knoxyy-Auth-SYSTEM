import React, { useState, useMemo } from 'react';
import { Search, Plus, ShieldCheck, Activity, Cpu, Server, Check, Radio, UserX, KeyRound, ShieldAlert, Trash2, Syringe } from 'lucide-react';

export default function InjectorDashboardView({
  licenses = [],
  onOpenCreate,
  onAction,
  metrics,
  density = 'comfortable'
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');

  // Only show injector + all (VIP) licenses
  const injectorLicenses = useMemo(() =>
    licenses.filter(l => {
      const p = (l.product || 'emulator').toLowerCase();
      return p === 'injector' || p === 'all';
    }),
    [licenses]
  );

  const filteredLicenses = useMemo(() => {
    return injectorLicenses.filter(lic => {
      const isOnline = lic.last_seen && (Date.now() - new Date(lic.last_seen).getTime()) / 1000 < 75;

      if (activeFilter === 'online' && !isOnline) return false;
      if (activeFilter === 'banned' && lic.is_active) return false;
      if (activeFilter === 'unbound' && lic.hwid) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const mKey = (lic.key || '').toLowerCase().includes(q);
        const mUser = (lic.username || '').toLowerCase().includes(q);
        const mHwid = (lic.hwid || '').toLowerCase().includes(q);
        if (!mKey && !mUser && !mHwid) return false;
      }
      return true;
    });
  }, [injectorLicenses, activeFilter, searchTerm]);

  const totalCount = injectorLicenses.length;
  const onlineCount = useMemo(() => {
    const now = Date.now();
    return injectorLicenses.filter(l => l.last_seen && (now - new Date(l.last_seen).getTime()) / 1000 < 75).length;
  }, [injectorLicenses]);
  const activeCount = useMemo(() => injectorLicenses.filter(l => l.is_active).length, [injectorLicenses]);
  const boundCount = useMemo(() => injectorLicenses.filter(l => l.hwid && l.hwid.trim()).length, [injectorLicenses]);
  const boundPercent = totalCount > 0 ? Math.round((boundCount / totalCount) * 100) : 100;

  const formatExpiry = (exp) => {
    if (!exp) return 'Never';
    if (exp === 'LIFETIME' || exp.toUpperCase() === 'LIFETIME') return 'LIFETIME';
    try {
      const d = new Date(exp);
      return isNaN(d.getTime()) ? exp : d.toLocaleDateString();
    } catch {
      return exp;
    }
  };

  const pad = density === 'compact' ? '10px 14px' : '14px 18px';

  const statCard = (icon, label, value, color, sub) => (
    <div style={{
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(255,255,255,0.07)',
      borderRadius: '14px',
      padding: '20px',
      flex: '1',
      minWidth: '140px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
        <div style={{
          width: '36px', height: '36px', borderRadius: '10px',
          background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          {React.createElement(icon, { size: 18, color })}
        </div>
        <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          {label}
        </span>
      </div>
      <div style={{ fontSize: '28px', fontWeight: 800, color: '#fff', lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: '11px', color: '#64748b', marginTop: '6px' }}>{sub}</div>}
    </div>
  );

  const filterBtns = [
    { id: 'all', label: 'All' },
    { id: 'online', label: '🟢 Online' },
    { id: 'banned', label: '🚫 Banned' },
    { id: 'unbound', label: '🔓 Unbound' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <Syringe size={22} color='#a855f7' />
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#fff', margin: 0 }}>
              Knoxyy Injector
            </h2>
            <span style={{
              background: 'rgba(168, 85, 247, 0.14)',
              color: '#c084fc',
              border: '1px solid rgba(168, 85, 247, 0.3)',
              padding: '2px 10px',
              borderRadius: '20px',
              fontSize: '11px',
              fontWeight: 700,
            }}>
              INJECTOR SUITE
            </span>
          </div>
          <p style={{ color: '#64748b', fontSize: '13px', margin: 0 }}>
            Manage Knoxyy Injector license keys — HWID-locked, session-monitored.
          </p>
        </div>
        <button
          onClick={() => onOpenCreate('injector', 30)}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
            border: 'none', borderRadius: '10px', padding: '10px 18px',
            color: '#fff', fontWeight: 700, fontSize: '13px', cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(168, 85, 247, 0.35)',
          }}
        >
          <Plus size={16} />
          Create Injector Key
        </button>
      </div>

      {/* Stats Row */}
      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
        {statCard(KeyRound, 'Total Keys', totalCount, '#a855f7')}
        {statCard(Radio, 'Online Now', onlineCount, '#22c55e')}
        {statCard(ShieldCheck, 'Active', activeCount, '#38bdf8')}
        {statCard(Cpu, 'HWID Bound', `${boundPercent}%`, '#f59e0b', `${boundCount} of ${totalCount}`)}
      </div>

      {/* Filter + Search */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        {filterBtns.map(f => (
          <button
            key={f.id}
            onClick={() => setActiveFilter(f.id)}
            style={{
              padding: '6px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: 600,
              background: activeFilter === f.id ? 'rgba(168, 85, 247, 0.16)' : 'transparent',
              border: activeFilter === f.id ? '1px solid rgba(168, 85, 247, 0.4)' : '1px solid rgba(255,255,255,0.07)',
              color: activeFilter === f.id ? '#c084fc' : '#64748b',
              cursor: 'pointer', transition: 'all 0.15s ease',
            }}
          >{f.label}</button>
        ))}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '8px',
          background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '10px', padding: '8px 14px', flex: 1, minWidth: '180px', maxWidth: '340px',
        }}>
          <Search size={15} color='#64748b' />
          <input
            type='text'
            placeholder='Search key, username, HWID...'
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            style={{
              background: 'transparent', border: 'none', outline: 'none',
              color: '#fff', fontSize: '13px', flex: 1,
            }}
          />
        </div>
      </div>

      {/* License Table */}
      <div style={{
        background: 'rgba(255,255,255,0.025)',
        border: '1px solid rgba(255,255,255,0.07)',
        borderRadius: '14px',
        overflow: 'hidden',
      }}>
        {/* Table Header */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1fr 1.5fr 1fr 1fr 120px',
          padding: '10px 18px',
          background: 'rgba(255,255,255,0.03)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}>
          {['License Key', 'User', 'HWID', 'Product', 'Expires', 'Actions'].map(h => (
            <span key={h} style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {h}
            </span>
          ))}
        </div>

        {/* Rows */}
        {filteredLicenses.length === 0 ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#475569' }}>
            <Syringe size={32} style={{ marginBottom: '12px', opacity: 0.4 }} />
            <div style={{ fontWeight: 600, fontSize: '14px' }}>No injector keys found</div>
            <div style={{ fontSize: '12px', marginTop: '4px' }}>Create a new injector key to get started.</div>
          </div>
        ) : (
          filteredLicenses.map((lic, idx) => {
            const isOnline = lic.last_seen && (Date.now() - new Date(lic.last_seen).getTime()) / 1000 < 75;
            const prod = (lic.product || 'injector').toLowerCase();

            return (
              <div
                key={lic.key}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 1fr 1.5fr 1fr 1fr 120px',
                  padding: pad,
                  borderBottom: idx < filteredLicenses.length - 1 ? '1px solid rgba(255,255,255,0.045)' : 'none',
                  alignItems: 'center',
                  transition: 'background 0.12s ease',
                }}
                onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.025)'}
                onMouseOut={e => e.currentTarget.style.background = 'transparent'}
              >
                {/* Key */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    width: '8px', height: '8px', borderRadius: '50%',
                    background: isOnline ? '#22c55e' : (lic.is_active ? '#475569' : '#ef4444'),
                    flexShrink: 0,
                    boxShadow: isOnline ? '0 0 6px #22c55e' : 'none',
                  }} />
                  <span style={{ fontSize: '12px', fontFamily: 'monospace', color: '#cbd5e1', letterSpacing: '0.03em' }}>
                    {lic.key}
                  </span>
                </div>

                {/* User */}
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0' }}>{lic.username || '—'}</span>

                {/* HWID */}
                <span style={{ fontSize: '11px', fontFamily: 'monospace', color: lic.hwid ? '#94a3b8' : '#475569' }}>
                  {lic.hwid ? lic.hwid.slice(0, 20) + (lic.hwid.length > 20 ? '…' : '') : 'Not Bound'}
                </span>

                {/* Product Badge */}
                <span style={{
                  display: 'inline-flex', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700,
                  background: prod === 'all' ? 'linear-gradient(135deg, rgba(245,158,11,0.18), rgba(168,85,247,0.18))' : 'rgba(168,85,247,0.12)',
                  color: prod === 'all' ? '#fbbf24' : '#c084fc',
                  border: prod === 'all' ? '1px solid rgba(245,158,11,0.3)' : '1px solid rgba(168,85,247,0.28)',
                }}>
                  {prod === 'all' ? '👑 VIP' : '💉 Injector'}
                </span>

                {/* Expires */}
                <span style={{ fontSize: '12px', color: '#94a3b8' }}>{formatExpiry(lic.expires_at)}</span>

                {/* Actions */}
                <div style={{ display: 'flex', gap: '6px' }}>
                  {lic.is_active ? (
                    <button title='Ban' onClick={() => onAction('ban', lic.key)} style={actionBtn('#ef4444')}>
                      <ShieldAlert size={14} />
                    </button>
                  ) : (
                    <button title='Unban' onClick={() => onAction('unban', lic.key)} style={actionBtn('#22c55e')}>
                      <ShieldCheck size={14} />
                    </button>
                  )}
                  <button title='Kick Session' onClick={() => onAction('kick', lic.key)} style={actionBtn('#f59e0b')}>
                    <UserX size={14} />
                  </button>
                  <button title='Reset HWID' onClick={() => onAction('reset_hwid', lic.key)} style={actionBtn('#38bdf8')}>
                    <Cpu size={14} />
                  </button>
                  <button title='Delete Key' onClick={() => onAction('delete', lic.key)} style={actionBtn('#ef4444')}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer count */}
      <div style={{ fontSize: '12px', color: '#475569', textAlign: 'right' }}>
        Showing {filteredLicenses.length} of {totalCount} injector key{totalCount !== 1 ? 's' : ''}
      </div>
    </div>
  );
}

function actionBtn(color) {
  return {
    width: '28px', height: '28px', borderRadius: '7px', border: 'none',
    background: `${color}14`, color, display: 'flex', alignItems: 'center',
    justifyContent: 'center', cursor: 'pointer', transition: 'all 0.15s ease',
  };
}
