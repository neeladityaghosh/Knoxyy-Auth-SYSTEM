import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import LandingView from './components/LandingView';
import EmulatorDashboardView from './components/EmulatorDashboardView';
import OptimizerDashboardView from './components/OptimizerDashboardView';
import PricingView from './components/PricingView';
import SettingsView from './components/SettingsView';
import LicenseModal from './components/LicenseModal';
import DashboardSelectorModal from './components/DashboardSelectorModal';
import InjectorDashboardView from './components/InjectorDashboardView';
import FluidCanvas from './components/FluidCanvas';

const DEFAULT_SETTINGS = {
  accentColor: '#ef4444',
  accentGlow: 'rgba(239, 68, 68, 0.45)',
  shardsEnabled: true,
  shardsOpacity: 0.32,
  shardsSpeed: 1.0,
  density: 'comfortable',
  defaultHub: 'ask'
};

export default function App() {
  // Load settings from localStorage
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('knoxyy_portal_settings');
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch (e) {
      // fallback
    }
    return DEFAULT_SETTINGS;
  });

  // Apply accent color to document root
  useEffect(() => {
    if (settings.accentColor) {
      document.documentElement.style.setProperty('--purple-primary', settings.accentColor);
    }
    if (settings.accentGlow) {
      document.documentElement.style.setProperty('--border-glow-purple', settings.accentGlow);
    }
  }, [settings.accentColor, settings.accentGlow]);

  const updateSettings = (newVals) => {
    setSettings((prev) => {
      const updated = { ...prev, ...newVals };
      try {
        localStorage.setItem('knoxyy_portal_settings', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    try {
      localStorage.removeItem('knoxyy_portal_settings');
    } catch (e) {}
    document.documentElement.style.setProperty('--purple-primary', DEFAULT_SETTINGS.accentColor);
    document.documentElement.style.setProperty('--border-glow-purple', DEFAULT_SETTINGS.accentGlow);
  };

  // Determine current view from pathname
  const [currentView, setView] = useState(() => {
    const p = window.location.pathname.replace('/', '').toLowerCase();
    if (p === 'pricing') return 'pricing';
    if (p === 'emulator') return 'emulator';
    if (p === 'optimizer') return 'optimizer';
    if (p === 'injector') return 'injector';
    if (p === 'settings') return 'settings';
    if (p === 'dashboard') return 'dashboard_pending';
    return 'landing';
  });

  const [isSelectorOpen, setIsSelectorOpen] = useState(false);
  const [licenses, setLicenses] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [modalState, setModalState] = useState({ isOpen: false, tier: 'Pro', days: 30 });
  const [toasts, setToasts] = useState([]);
  const [adminToken, setAdminToken] = useState(() => {
    try { return sessionStorage.getItem('knoxyy_admin_token') || ''; } catch (e) { return ''; }
  });
  const [showAdminPrompt, setShowAdminPrompt] = useState(() => {
    try { return !(sessionStorage.getItem('knoxyy_admin_token') || '').trim(); } catch (e) { return true; }
  });
  const [adminTokenInput, setAdminTokenInput] = useState('');
  const [adminError, setAdminError] = useState('');
  const [isVerifyingToken, setIsVerifyingToken] = useState(false);

  const getAdminHeaders = useCallback((extra = {}) => {
    const tok = adminToken || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('knoxyy_admin_token') || '' : '');
    return tok ? { ...extra, 'X-Admin-Token': tok } : { ...extra };
  }, [adminToken]);

  const handleSaveAdminToken = async (e) => {
    e.preventDefault();
    const tok = adminTokenInput.trim();
    if (!tok) {
      setAdminError('Please enter your admin token.');
      return;
    }
    setIsVerifyingToken(true);
    setAdminError('');
    try {
      const res = await fetch('/api/v1/admin/verify', {
        headers: { 'X-Admin-Token': tok }
      });
      if (res.ok) {
        try { sessionStorage.setItem('knoxyy_admin_token', tok); } catch (err) {}
        setAdminToken(tok);
        setAdminTokenInput('');
        setShowAdminPrompt(false);
      } else if (res.status === 429) {
        setAdminError('Too many attempts. Please wait 60 seconds.');
      } else {
        setAdminError('Invalid admin token.');
      }
    } catch (err) {
      setAdminError('Unable to reach server. Try again.');
    } finally {
      setIsVerifyingToken(false);
    }
  };

  // Toast feedback
  const showToast = useCallback((message) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3200);
  }, []);

  // Fetch licenses and real metrics from backend API
  const fetchData = useCallback(async () => {
    try {
      setIsRefreshing(true);
      const tok = adminToken || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('knoxyy_admin_token') || '' : '');
      const metRes = await fetch('/api/v1/metrics');
      const metData = await metRes.json();
      if (metData) {
        setMetrics(metData);
      }
      if (!tok) {
        setShowAdminPrompt(true);
        return;
      }
      const licRes = await fetch('/api/v1/admin/list', { headers: getAdminHeaders() });
      if (licRes.status === 401 || licRes.status === 403) {
        try { sessionStorage.removeItem('knoxyy_admin_token'); } catch (err) {}
        setAdminToken('');
        setLicenses([]);
        setShowAdminPrompt(true);
      } else {
        const licData = await licRes.json();
        if (licData && licData.licenses) {
          setLicenses(licData.licenses);
          setShowAdminPrompt(false);
        }
      }
    } catch (e) {
      console.error('Failed to fetch data:', e);
    } finally {
      setIsRefreshing(false);
    }
  }, [adminToken, getAdminHeaders]);

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, 5000);
    return () => clearInterval(timer);
  }, [fetchData]);

  // Navigate view
  const handleSetView = (view) => {
    if (view === 'dashboard' || view === 'dashboard_pending') {
      if (settings.defaultHub === 'emulator') {
        setView('emulator');
        window.history.pushState(null, '', '/emulator');
      } else if (settings.defaultHub === 'optimizer') {
        setView('optimizer');
        window.history.pushState(null, '', '/optimizer');
      } else {
        setIsSelectorOpen(true);
      }
      return;
    }

    setView(view);
    const urlPath = view === 'landing' ? '/' : `/${view}`;
    window.history.pushState(null, '', urlPath);
  };

  // Popstate listener
  useEffect(() => {
    const handlePopState = () => {
      const p = window.location.pathname.replace('/', '').toLowerCase();
      if (p === 'pricing') setView('pricing');
      else if (p === 'emulator') setView('emulator');
      else if (p === 'optimizer') setView('optimizer');
      else if (p === 'injector') setView('injector');
      else if (p === 'settings') setView('settings');
      else if (p === 'dashboard') {
        setIsSelectorOpen(true);
      } else {
        setView('landing');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Check if first-time dashboard was opened directly on /dashboard
  useEffect(() => {
    if (currentView === 'dashboard_pending') {
      setIsSelectorOpen(true);
      setView('emulator'); // default background view
    }
  }, [currentView]);

  const handleSelectHub = (hub) => {
    setIsSelectorOpen(false);
    handleSetView(hub);
  };

  // Action execution (kick, ban, unban, reset_hwid, delete)
  const handleAction = async (action, key) => {
    const actionLabel = action === 'delete' ? 'DELETE' : action.replace('_', ' ').toUpperCase();
    const promptText = action === 'delete'
      ? `Are you sure you want to permanently DELETE license: ${key}?`
      : `Confirm ${actionLabel} on license: ${key}?`;

    if (window.confirm(promptText)) {
      try {
        const res = await fetch('/api/v1/admin/action', {
          method: 'POST',
          headers: getAdminHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ action, key })
        });
        if (res.status === 401 || res.status === 403) {
          setShowAdminPrompt(true);
          showToast('Admin token required');
          return;
        }
        const data = await res.json();
        if (data.success) {
          showToast(`Action ${actionLabel} executed successfully`);
          fetchData();
        } else {
          showToast(data.error || `Failed to execute ${actionLabel}`);
        }
      } catch (err) {
        showToast('Server communication error');
      }
    }
  };

  const openCreateModal = (productOrTier = 'emulator', days = 30, pack = '') => {
    setModalState({ isOpen: true, productOrTier, days, pack });
  };

  return (
    <div className="app-container">
      {/* Animated Fluid Liquid Ruby Backdrop + Interactive Particle Canvas */}
      <div className="fluid-bg-wrap" aria-hidden="true">
        <div className="fluid-bg-layer" />
        <div className="fluid-bg-scrim" />
      </div>
      <FluidCanvas />

      {/* Main Container — Fluid Glass Top Pill Layout */}
      <main className="main-content">
        <div className="content-inner">
          <TopHeader
            currentView={currentView}
            setView={handleSetView}
            onOpenCreate={openCreateModal}
            onRefresh={fetchData}
            isRefreshing={isRefreshing}
          />

          {/* Views */}
          {currentView === 'landing' && (
            <LandingView
              licenses={licenses}
              onNavigateToEmulator={() => handleSetView('emulator')}
              onNavigateToOptimizer={() => handleSetView('optimizer')}
              onNavigateToInjector={() => handleSetView('injector')}
              onAction={handleAction}
              metrics={metrics}
            />
          )}

          {currentView === 'emulator' && (
            <EmulatorDashboardView
              licenses={licenses}
              onOpenCreate={openCreateModal}
              onAction={handleAction}
              metrics={metrics}
              density={settings.density}
            />
          )}

          {currentView === 'optimizer' && (
            <OptimizerDashboardView
              licenses={licenses}
              onOpenCreate={openCreateModal}
              onAction={handleAction}
              metrics={metrics}
              showToast={showToast}
              density={settings.density}
            />
          )}

          {currentView === 'injector' && (
            <InjectorDashboardView
              licenses={licenses}
              onOpenCreate={openCreateModal}
              onAction={handleAction}
              metrics={metrics}
              density={settings.density}
            />
          )}

          {currentView === 'pricing' && (
            <PricingView
              onOpenCreate={openCreateModal}
            />
          )}

          {currentView === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={updateSettings}
              onResetSettings={resetSettings}
              showToast={showToast}
            />
          )}
        </div>
      </main>

      {/* Hub Chooser Modal (Prompts to select between Knoxyy Emulator and Knoxyy Optimizer) */}
      <DashboardSelectorModal
        isOpen={isSelectorOpen}
        onClose={() => setIsSelectorOpen(false)}
        onSelectHub={handleSelectHub}
        accentColor={settings.accentColor}
      />

      {/* License Modal */}
      <LicenseModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState(prev => ({ ...prev, isOpen: false }))}
        initialProductOrTier={modalState.productOrTier}
        initialDays={modalState.days}
        initialPack={modalState.pack}
        onCreated={fetchData}
        showToast={showToast}
        adminToken={adminToken}
      />

      {/* Full-Site Liquid Glass Admin Token Gate (+20% blur -> 24px) */}
      {showAdminPrompt && (
        <div className="glass-modal-backdrop">
          <form
            onSubmit={handleSaveAdminToken}
            className="liquid-glass-strong glass-spotlight"
            style={{
              borderRadius: '28px', padding: '32px 30px', width: '400px', maxWidth: '94vw',
              display: 'flex', flexDirection: 'column', gap: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <img src="/logo.png" alt="Knoxyy" className="gothic-crest-glow" style={{ width: '36px', height: '36px', objectFit: 'contain' }} />
              <div>
                <h3 style={{ margin: 0, color: '#fff', fontSize: '18px', fontWeight: 800, fontFamily: 'var(--font-display)' }}>Knoxyy Admin Access</h3>
                <p style={{ margin: 0, color: 'rgba(226,232,240,0.68)', fontSize: '12px' }}>
                  RSA-2048 Protected Control Portal
                </p>
              </div>
            </div>
            <input
              type="password"
              value={adminTokenInput}
              onChange={(e) => { setAdminTokenInput(e.target.value); if (adminError) setAdminError(''); }}
              placeholder="Enter admin token..."
              autoFocus
              disabled={isVerifyingToken}
              style={{
                background: 'rgba(0,0,0,0.34)',
                border: adminError ? '1px solid rgba(244,63,94,0.85)' : '1px solid rgba(255,255,255,0.18)',
                color: '#fff', padding: '12px 14px', borderRadius: '14px',
                fontSize: '14px', outline: 'none',
                boxShadow: 'inset 0 1px 4px rgba(0,0,0,0.45)'
              }}
            />
            {adminError && (
              <div style={{ color: '#fda4af', fontSize: '12px', fontWeight: 600 }}>{adminError}</div>
            )}
            <button
              type="submit"
              disabled={isVerifyingToken}
              className="liquid-btn-primary"
              style={{
                padding: '11px 18px',
                fontSize: '13.5px',
                cursor: isVerifyingToken ? 'wait' : 'pointer',
                marginTop: '2px'
              }}
            >
              {isVerifyingToken ? 'Verifying...' : 'Unlock Portal'}
            </button>
          </form>
        </div>
      )}

      {/* Toast Notifications */}
      <div style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 2000,
        display: 'flex',
        flexDirection: 'column',
        gap: '10px'
      }}>
        {toasts.map(t => (
          <div
            key={t.id}
            style={{
              background: '#171824',
              border: '1px solid var(--border-medium)',
              color: '#ffffff',
              padding: '12px 20px',
              borderRadius: 'var(--radius-md)',
              fontSize: '13px',
              fontWeight: 600,
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)'
            }}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
