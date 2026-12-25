import React, { useState, useRef } from 'react';
import { Plus, Volume2, VolumeX, RotateCw, Settings } from 'lucide-react';
import { playSound, isAudioEnabled, toggleAudio } from '../utils/audio';

export default function TopHeader({
  currentView,
  setView,
  onOpenCreate,
  onRefresh,
  isRefreshing = false
}) {
  const [soundOn, setSoundOn] = useState(() => isAudioEnabled());
  const navRef = useRef(null);

  const navItems = [
    { id: 'landing', label: 'Overview' },
    { id: 'emulator', label: 'Emulator' },
    { id: 'optimizer', label: 'Optimizer' },
    { id: 'injector', label: 'Injector' },
    { id: 'pricing', label: 'Store' }
  ];

  const handleNavMove = (e) => {
    const el = navRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  };

  return (
    <header className="stagger-1" style={{ width: '100%', marginBottom: '22px', position: 'relative', zIndex: 50 }}>
      <nav
        ref={navRef}
        onMouseMove={handleNavMove}
        className="liquid-glass-strong glass-spotlight"
        style={{
          borderRadius: '9999px',
          padding: '8px 10px 8px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap'
        }}
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => { playSound('click'); setView('landing'); }}
          onMouseEnter={() => playSound('hover')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            padding: '2px 6px 2px 2px',
            transition: 'transform 0.2s ease'
          }}
        >
          <img
            src="/logo.png"
            alt="Knoxyy"
            className="gothic-crest-glow"
            style={{ width: '30px', height: '30px', objectFit: 'contain' }}
          />
          <span style={{
            fontFamily: 'var(--font-display)',
            fontSize: '15px',
            fontWeight: 800,
            color: '#ffffff',
            letterSpacing: '-0.3px',
            whiteSpace: 'nowrap'
          }}>
            Knoxyy Control Portal
          </span>
        </button>

        {/* Center Pill Tabs */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          flexWrap: 'wrap',
          justifyContent: 'center'
        }}>
          {navItems.map((item) => {
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { playSound('click'); setView(item.id); }}
                onMouseEnter={() => playSound('hover')}
                className={active ? 'liquid-pill-active' : ''}
                style={{
                  padding: '8px 16px',
                  borderRadius: '9999px',
                  fontSize: '13px',
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer',
                  background: active ? undefined : 'transparent',
                  border: active ? undefined : '1px solid transparent',
                  color: active ? '#ffffff' : 'rgba(241, 232, 238, 0.78)',
                  transition: 'all 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
                  whiteSpace: 'nowrap'
                }}
                onMouseOver={(e) => {
                  if (!active) {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.09)';
                    e.currentTarget.style.color = '#ffffff';
                  }
                }}
                onMouseOut={(e) => {
                  if (!active) {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = 'rgba(241, 232, 238, 0.78)';
                  }
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Right Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            borderRadius: '9999px',
            background: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(52, 211, 153, 0.34)',
            fontSize: '11.5px',
            fontWeight: 700,
            color: '#a7f3d0',
            fontFamily: 'var(--font-mono)',
            whiteSpace: 'nowrap'
          }}>
            <span className="live-dot" style={{ width: '7px', height: '7px' }} />
            <span>RSA-2048</span>
          </div>

          <button
            type="button"
            onClick={() => { playSound('click'); if (onRefresh) onRefresh(); }}
            title="Refresh Data"
            className="liquid-btn-ghost"
            style={{ width: '34px', height: '34px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
          >
            <RotateCw size={14} className={isRefreshing ? 'spin-icon' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setSoundOn(toggleAudio())}
            title={soundOn ? 'Mute Sounds' : 'Enable Sounds'}
            className="liquid-btn-ghost"
            style={{
              width: '34px', height: '34px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0,
              color: soundOn ? '#fda4af' : 'rgba(148,163,184,0.75)'
            }}
          >
            {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>

          <button
            type="button"
            onClick={() => { playSound('click'); setView('settings'); }}
            title="Settings"
            className={currentView === 'settings' ? 'liquid-pill-active' : 'liquid-btn-ghost'}
            style={{ width: '34px', height: '34px', borderRadius: '9999px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer' }}
          >
            <Settings size={14} />
          </button>

          <button
            type="button"
            onClick={() => { playSound('click'); onOpenCreate(); }}
            onMouseEnter={() => playSound('hover')}
            className="liquid-btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', fontSize: '13px', whiteSpace: 'nowrap' }}
          >
            <Plus size={15} strokeWidth={2.5} />
            <span>Generate Key</span>
          </button>
        </div>
      </nav>
    </header>
  );
}
