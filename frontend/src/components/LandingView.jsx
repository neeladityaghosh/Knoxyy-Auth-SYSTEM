import React, { useMemo, useState, useEffect } from 'react';
import {
  Cpu,
  Zap,
  Syringe,
  KeyRound,
  Activity,
  Server,
  ShieldCheck,
  UserX,
  RotateCcw,
  Ban,
  CheckCircle2,
  Lock,
  Copy,
  Check,
  Search,
  Sparkles,
  Trash2
} from 'lucide-react';
import { playSound } from '../utils/audio';
import GlassCard from './GlassCard';

function useCountUp(target, duration = 650) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    const end = Number(target) || 0;
    let startTime = null;
    let raf = 0;
    const step = (ts) => {
      if (!startTime) startTime = ts;
      const p = Math.min((ts - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(end * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

export default function LandingView({
  licenses = [],
  onNavigateToEmulator,
  onNavigateToOptimizer,
  onNavigateToInjector,
  onAction,
  metrics
}) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const onlineCount = useMemo(() => {
    const now = Date.now();
    return licenses.filter((l) => l.last_seen && (now - new Date(l.last_seen).getTime()) / 1000 < 75).length;
  }, [licenses]);

  const totalKeysRaw = metrics?.total_keys ?? licenses.length;
  const totalKeys = useCountUp(totalKeysRaw, 650);
  const onlineAnim = useCountUp(onlineCount, 600);
  const uptimePct = metrics?.uptime_pct || '99.98%';

  const filtered = useMemo(() => {
    return licenses.filter((lic) => {
      const isActive = lic.is_active === 1 || lic.is_active === true;
      const isLocked = Boolean(lic.hwid && lic.hwid.trim());
      if (filter === 'active' && (!isActive || isLocked)) return false;
      if (filter === 'locked' && (!isActive || !isLocked)) return false;
      if (filter === 'banned' && isActive) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          (lic.key || '').toLowerCase().includes(q) ||
          (lic.username || '').toLowerCase().includes(q) ||
          (lic.product || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [licenses, filter, query]);

  const handleCopy = (key) => {
    playSound('click');
    try {
      navigator.clipboard.writeText(key);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1600);
    } catch {}
  };

  const formatExpiry = (exp) => {
    if (!exp) return 'Permanent';
    if (String(exp).toUpperCase() === 'LIFETIME') return 'Permanent';
    try {
      const d = new Date(exp);
      return isNaN(d.getTime()) ? exp : d.toLocaleDateString();
    } catch {
      return exp;
    }
  };

  const productLabel = (prod) => {
    const p = (prod || 'emulator').toLowerCase();
    if (p === 'optimizer') return 'Optimizer Pro';
    if (p === 'injector') return 'Injector Core';
    if (p === 'all' || p === 'vip') return 'VIP Bundle';
    return 'Emulator Tier';
  };

  const bars = [0.45, 0.72, 0.56, 0.92, 0.68, 0.85, 0.62, 0.98];

  return (
    <div style={{ width: '100%' }}>
      {/* Row 1: Hero Glass Card + 3 Interactive KPI Glass Tiles */}
      <section className="glass-hero-grid">
        <GlassCard
          className="liquid-glass stagger-2"
          maxTilt={3.2}
          style={{
            borderRadius: '28px',
            padding: '34px 36px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            minHeight: '234px'
          }}
        >
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            width: 'fit-content',
            padding: '4px 11px',
            borderRadius: '999px',
            background: 'rgba(244, 63, 94, 0.16)',
            border: '1px solid rgba(253, 164, 175, 0.34)',
            fontSize: '11px',
            fontWeight: 800,
            letterSpacing: '1.4px',
            color: '#fecdd3',
            marginBottom: '10px',
            textTransform: 'uppercase'
          }}>
            <Sparkles size={12} />
            <span>Knoxyy Suite • v69.67</span>
          </div>

          <h1
            className="metallic-knoxyy"
            style={{
              fontSize: 'clamp(44px, 5.2vw, 68px)',
              marginBottom: '12px'
            }}
          >
            KNOXYY
          </h1>

          <p style={{
            fontSize: '15px',
            color: 'rgba(241, 232, 238, 0.82)',
            marginBottom: '24px',
            maxWidth: '480px',
            lineHeight: 1.5
          }}>
            Fluid Gaming Control &amp; RSA-2048 Signed Licensing with real-time HWID guard.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => { playSound('click'); onNavigateToEmulator(); }}
              onMouseEnter={() => playSound('hover')}
              className="liquid-btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px', fontSize: '13px' }}
            >
              <Cpu size={15} />
              <span>Emulator</span>
            </button>

            <button
              type="button"
              onClick={() => { playSound('click'); onNavigateToOptimizer(); }}
              onMouseEnter={() => playSound('hover')}
              className="liquid-btn-ghost"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', fontSize: '13px' }}
            >
              <Zap size={15} color="#fda4af" />
              <span>Optimizer</span>
            </button>

            <button
              type="button"
              onClick={() => { playSound('click'); onNavigateToInjector(); }}
              onMouseEnter={() => playSound('hover')}
              className="liquid-btn-ghost"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', fontSize: '13px' }}
            >
              <Syringe size={15} color="#e2e8f0" />
              <span>Injector</span>
            </button>
          </div>
        </GlassCard>

        {/* Right 3 Tilt + Count-Up KPI Glass Tiles */}
        <div className="glass-kpi-grid">
          <GlassCard
            className="liquid-glass stagger-2"
            maxTilt={6}
            style={{
              borderRadius: '26px',
              padding: '22px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '198px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={iconBadge}>
                <KeyRound size={18} color="#fff" />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: '24px' }}>
                {bars.slice(0, 5).map((h, i) => (
                  <span
                    key={i}
                    className="spark-bar"
                    style={{ height: `${Math.round(h * 22)}px`, animationDelay: `${i * 0.18}s` }}
                  />
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '42px', fontWeight: 800, color: '#ffffff', lineHeight: 1.02, fontFamily: 'var(--font-display)' }}>
                {totalKeys}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '6px' }}>Total Keys</div>
            </div>
          </GlassCard>

          <GlassCard
            className="liquid-glass stagger-3"
            maxTilt={6}
            style={{
              borderRadius: '26px',
              padding: '22px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '198px'
            }}
          >
            <div style={iconBadge}>
              <Activity size={18} color="#a7f3d0" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '42px', fontWeight: 800, color: '#ffffff', lineHeight: 1.02, fontFamily: 'var(--font-display)' }}>
                <span>{onlineAnim}</span>
                <span className="live-dot" style={{ width: '9px', height: '9px' }} />
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '6px' }}>Online Now</div>
            </div>
          </GlassCard>

          <GlassCard
            className="liquid-glass stagger-4"
            maxTilt={6}
            style={{
              borderRadius: '26px',
              padding: '22px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '198px'
            }}
          >
            <div style={iconBadge}>
              <Server size={18} color="#fda4af" />
            </div>
            <div>
              <div style={{ fontSize: '28px', fontWeight: 800, color: '#ffffff', lineHeight: 1.1, fontFamily: 'var(--font-display)' }}>
                {uptimePct}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--text-muted)', marginTop: '7px' }}>
                <span>Uptime</span>
                <span style={{
                  fontSize: '10.5px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px',
                  background: 'rgba(16,185,129,0.18)', border: '1px solid rgba(52,211,153,0.34)', color: '#a7f3d0'
                }}>
                  Live
                </span>
              </div>
            </div>
          </GlassCard>
        </div>
      </section>

      {/* Row 2: Interactive Frosted Liquid Glass License Table */}
      <GlassCard
        className="liquid-glass-strong stagger-4"
        tilt={false}
        style={{
          borderRadius: '28px',
          padding: '18px 20px 16px 20px'
        }}
      >
        {/* Interactive Filter & Search Toolbar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          paddingBottom: '14px',
          marginBottom: '6px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.10)'
        }}>
          <div style={{
            display: 'inline-flex',
            gap: '4px',
            padding: '4px',
            borderRadius: '999px',
            background: 'rgba(0, 0, 0, 0.28)',
            border: '1px solid rgba(255, 255, 255, 0.12)'
          }}>
            {[
              { id: 'all', label: `All (${licenses.length})` },
              { id: 'active', label: 'Active' },
              { id: 'locked', label: 'HWID Locked' },
              { id: 'banned', label: 'Banned' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => { playSound('click'); setFilter(tab.id); }}
                className={`filter-pill ${filter === tab.id ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', minWidth: '220px', flex: '0 1 280px' }}>
            <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'rgba(226,232,240,0.55)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search key, user, product..."
              style={{
                width: '100%',
                background: 'rgba(0, 0, 0, 0.28)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                borderRadius: '999px',
                padding: '8px 14px 8px 34px',
                color: '#fff',
                fontSize: '12.5px',
                outline: 'none'
              }}
            />
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '760px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.10)' }}>
                <th style={thStyle}>License Key</th>
                <th style={thStyle}>Product / Tier</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Expiration</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13.5px' }}>
                    {licenses.length === 0
                      ? 'No licenses loaded yet — click + Generate Key to create one.'
                      : 'No matching license keys for this filter.'}
                  </td>
                </tr>
              ) : (
                filtered.map((lic) => {
                  const isActive = lic.is_active === 1 || lic.is_active === true;
                  const isLocked = Boolean(lic.hwid && lic.hwid.trim());
                  const copied = copiedKey === lic.key;
                  return (
                    <tr key={lic.key} className="glass-row">
                      <td style={{ ...tdStyle, fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#fff' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <span>{lic.key}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(lic.key)}
                            title="Copy key"
                            className="liquid-btn-ghost"
                            style={{
                              width: '26px', height: '26px', padding: 0, borderRadius: '8px',
                              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                              color: copied ? '#6ee7b7' : 'rgba(226,232,240,0.75)',
                              borderColor: copied ? 'rgba(52,211,153,0.45)' : 'rgba(255,255,255,0.14)'
                            }}
                          >
                            {copied ? <Check size={12} /> : <Copy size={12} />}
                          </button>
                        </div>
                      </td>
                      <td style={{ ...tdStyle, color: 'rgba(241, 232, 238, 0.88)' }}>{productLabel(lic.product)}</td>
                      <td style={tdStyle}>
                        {!isActive ? (
                          <span style={pillBanned}><Ban size={11} /> Banned</span>
                        ) : isLocked ? (
                          <span style={pillLocked}><Lock size={11} /> Locked</span>
                        ) : (
                          <span style={pillActive}>
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#34d399', display: 'inline-block' }} />
                            Active
                          </span>
                        )}
                      </td>
                      <td style={{ ...tdStyle, color: 'rgba(241, 232, 238, 0.82)' }}>{formatExpiry(lic.expires_at)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <button type="button" onClick={() => onAction && onAction('kick', lic.key)} className="liquid-btn-ghost" style={actionBtnStyle}>
                            <UserX size={12} /><span>Kick</span>
                          </button>
                          <button type="button" onClick={() => onAction && onAction('reset_hwid', lic.key)} className="liquid-btn-ghost" style={actionBtnStyle}>
                            <RotateCcw size={12} /><span>Reset HWID</span>
                          </button>
                          {isActive ? (
                            <button type="button" onClick={() => onAction && onAction('ban', lic.key)} className="liquid-btn-ghost" style={{ ...actionBtnStyle, color: '#fda4af', borderColor: 'rgba(244,63,94,0.38)' }}>
                              <Ban size={12} /><span>Ban</span>
                            </button>
                          ) : (
                            <button type="button" onClick={() => onAction && onAction('unban', lic.key)} className="liquid-btn-ghost" style={{ ...actionBtnStyle, color: '#6ee7b7', borderColor: 'rgba(52,211,153,0.38)' }}>
                              <CheckCircle2 size={12} /><span>Unban</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onAction && onAction('delete', lic.key)}
                            title="Delete key"
                            className="liquid-btn-ghost"
                            style={{ ...actionBtnStyle, padding: '6px 8px', color: 'rgba(253,164,175,0.85)' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '12px 6px 2px 6px', fontSize: '12px', color: 'var(--text-dim)', flexWrap: 'wrap', gap: '8px'
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <ShieldCheck size={13} color="#34d399" />
            RSA-2048 Signed • KXE1 Encrypted
          </span>
          <span>Showing {filtered.length} of {totalKeysRaw} licenses</span>
        </div>
      </GlassCard>

      {/* Subtle Floating Status Capsule */}
      <div className="stagger-5" style={{ display: 'flex', justifyContent: 'center', marginTop: '20px' }}>
        <div
          className="liquid-glass"
          style={{
            borderRadius: '9999px',
            padding: '8px 20px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '11.5px',
            fontFamily: 'var(--font-mono)',
            color: 'rgba(241, 232, 238, 0.86)'
          }}
        >
          <span className="live-dot" />
          <span>LIVE</span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span>RSA-2048</span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span>KNOXYY v2.0 // FLUID GLASS</span>
        </div>
      </div>
    </div>
  );
}

const iconBadge = {
  width: '40px',
  height: '40px',
  borderRadius: '13px',
  background: 'rgba(255, 255, 255, 0.10)',
  border: '1px solid rgba(255, 255, 255, 0.22)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.3)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center'
};

const thStyle = {
  textAlign: 'left',
  padding: '13px 14px',
  fontSize: '12px',
  fontWeight: 700,
  color: 'rgba(241, 232, 238, 0.72)',
  letterSpacing: '0.25px'
};

const tdStyle = {
  padding: '13px 14px',
  fontSize: '13.5px',
  verticalAlign: 'middle'
};

const pillBase = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  padding: '4px 11px',
  borderRadius: '9999px',
  fontSize: '12px',
  fontWeight: 600
};

const pillActive = { ...pillBase, background: 'rgba(16,185,129,0.18)', border: '1px solid rgba(52,211,153,0.40)', color: '#6ee7b7' };
const pillLocked = { ...pillBase, background: 'rgba(245,158,11,0.18)', border: '1px solid rgba(251,191,36,0.40)', color: '#fcd34d' };
const pillBanned = { ...pillBase, background: 'rgba(244,63,94,0.20)', border: '1px solid rgba(251,113,133,0.44)', color: '#fda4af' };

const actionBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  padding: '6px 12px',
  fontSize: '12px',
  borderRadius: '10px',
  whiteSpace: 'nowrap'
};
