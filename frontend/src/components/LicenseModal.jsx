import { useEffect, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { playSound } from '../utils/audio';
import './portal-forms.css';

const PRODUCTS = {
  emulator: 'Emulator',
  optimizer: 'Optimizer (includes Sensi)',
  all: 'VIP Both',
};
const DURATIONS = [7, 30, 90, 365, -1];

function resolveProduct(tier) {
  if (/^(all|vip|(?:full )?bundle)/i.test(tier)) return 'all';
  if (/opti|sensi|bat|debloat|reg|tweak/i.test(tier)) return 'optimizer';
  return 'emulator';
}

function durationLabel(days) {
  return days === -1 ? 'Lifetime' : `${days} days`;
}

export default function LicenseModal({ isOpen, ...props }) {
  return isOpen ? <LicenseDialog {...props} /> : null;
}

function LicenseDialog({ onClose, initialProductOrTier, initialDays, onCreated, showToast, adminToken }) {
  const dialog = useRef(null);
  const [username, setUsername] = useState('');
  const [product, setProduct] = useState(() => resolveProduct(initialProductOrTier));
  const [days, setDays] = useState(() => DURATIONS.includes(Number(initialDays)) ? Number(initialDays) : 30);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdKey, setCreatedKey] = useState('');
  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    node.querySelector('input').focus();
    return () => node.close();
  }, []);

  async function copyKey(key) {
    let message;
    try {
      await navigator.clipboard.writeText(key);
      message = 'Key copied to clipboard.';
    } catch {
      message = 'Could not copy automatically. Select the key and copy it manually.';
    }
    setCopyStatus(message);
    showToast?.(message);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting || !username.trim() || createdKey) return;
    setIsSubmitting(true);
    setError('');
    let data;
    try {
      const token = adminToken || sessionStorage.getItem('knoxyy_admin_token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['X-Admin-Token'] = token;
      const response = await fetch('/api/v1/admin/create_key', {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: username.trim(), product, days }),
        signal: AbortSignal.timeout(30000),
      });
      data = await response.json();
      if (!response.ok || !data?.success || typeof data.key !== 'string' || !data.key) {
        playSound('error');
        setError(typeof data?.error === 'string' ? data.error : 'Could not generate a license key.');
        return;
      }
    } catch {
      playSound('error');
      setError('Could not confirm key creation. Check the license list before retrying.');
      return;
    } finally {
      setIsSubmitting(false);
    }

    playSound('activate');
    setCreatedKey(data.key);
    copyKey(data.key);
    onCreated?.();
  }

  return (
    <dialog
      className="license-dialog"
      ref={dialog}
      aria-labelledby="license-title"
      onCancel={event => {
        event.preventDefault();
        if (!isSubmitting) onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="license-content">
        <div className="license-header">
          <h2 id="license-title">{createdKey ? 'License created' : 'New license'}</h2>
          <button className="icon" type="button" aria-label="Close" onClick={onClose} disabled={isSubmitting}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {createdKey ? (
          <div className="license-result">
            <p>{username.trim()} · {PRODUCTS[product]} · {durationLabel(days)}</p>
            <label>License key<input readOnly value={createdKey} onFocus={event => event.target.select()} /></label>
            <p className="soft" role="status">{copyStatus}</p>
            <div className="license-actions">
              <button className="secondary" type="button" onClick={onClose}>Done</button>
              <button className="primary" type="button" onClick={() => { playSound('click'); copyKey(createdKey); }}>
                <Copy size={15} aria-hidden="true" /> Copy key
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} aria-busy={isSubmitting}>
            <label>
              Username
              <input
                name="username" autoComplete="off" placeholder="Enter username" maxLength={64}
                required value={username} onChange={event => setUsername(event.target.value)} disabled={isSubmitting}
              />
            </label>
            <label>
              Product
              <select name="product" value={product} onChange={event => setProduct(event.target.value)} disabled={isSubmitting}>
                {Object.entries(PRODUCTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>
              Duration
              <select name="days" value={days} onChange={event => setDays(Number(event.target.value))} disabled={isSubmitting}>
                {DURATIONS.map(value => <option key={value} value={value}>{durationLabel(value)}</option>)}
              </select>
            </label>
            {error && <p className="license-error" role="alert">{error}</p>}
            <div className="license-actions">
              <button className="secondary" type="button" onClick={onClose} disabled={isSubmitting}>Cancel</button>
              <button className="primary" type="submit" disabled={isSubmitting || !username.trim()}>
                {isSubmitting ? 'Generating…' : 'Generate key'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
