import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const PRODUCTS = [
  {
    id: 'sensi',
    num: '01',
    title: 'Sensitivity (Sensi)',
    desc: 'Low / Mid / High / PC packs',
    price: '₹599',
    details: [
      'Custom DPI Settings: 400 / 800 / 1200 DPI presets',
      'General, Red Dot, 2x, 4x calibrated headshot curve',
      'Custom BlueStacks & MSI App Player sensitivity config',
      'Instant download link + quick setup guide'
    ]
  },
  {
    id: 'optimization',
    num: '02',
    title: 'Optimization',
    desc: 'FPS, Ping, Lag Fix',
    price: '₹1,199',
    details: [
      'Comprehensive FPS boost & 1% low frame stabilization',
      'DNS, TCP/IP & Network ping reducer',
      'GPU driver profiles (NVIDIA & AMD optimized)',
      'Micro-stutter elimination & Hardware GPU scheduling'
    ]
  },
  {
    id: 'bat_files',
    num: '03',
    title: 'Bat Files',
    desc: 'Cleaner / Booster',
    price: '₹499',
    badgeText: 'POPULAR',
    details: [
      'Automated 1-Click Clean .bat batch script',
      'Cleans standby memory, temp files & shader cache',
      'Stops background bloat telemetry services',
      'Automatic RAM flush before launching emulator'
    ]
  },
  {
    id: 'debloater',
    num: '04',
    title: 'Debloater',
    desc: 'Windows 10 / 11',
    price: '₹299',
    details: [
      'Removes Microsoft bloatware & Cortana telemetry',
      'Disables Windows GameDVR background recording lag',
      'Frees up 1.5GB - 3GB active RAM instantly',
      'Safe rollback script included'
    ]
  },
  {
    id: 'emulator',
    num: '05',
    title: 'Emulator',
    desc: 'Best config, VT, Keymap',
    price: '₹1,499',
    details: [
      'Pre-configured emulator build (BlueStacks 5 / MSI)',
      'VT (Virtualization Technology) hardware unlock',
      'Zero-delay headshot keymapping layout',
      'Display resolution & custom DPI tuning'
    ]
  },
  {
    id: 'registry',
    num: '06',
    title: 'Registry',
    desc: 'Registry edits + Undo .reg',
    price: '₹299',
    details: [
      'System responsiveness & CPU core priority registry tweaks',
      'Network throttling index removal',
      'Includes original Undo.reg for 100% safe revert',
      'Verified ban-safe and antivirus safe'
    ]
  },
  {
    id: 'tweaks',
    num: '07',
    title: 'Tweaks',
    desc: 'Windows & PC Tweaks',
    price: '₹399',
    details: [
      'Ultimate Performance power plan installation',
      'Timer resolution optimization (0.5ms lock)',
      'Visual effects tuning for competitive gaming',
      'Audio & input latency reduction'
    ]
  },
  {
    id: 'bundle',
    num: '★',
    title: 'Full Bundle',
    desc: 'Sab 7 packs ek saath (best value)',
    price: '₹3,799',
    badgeText: 'BEST VALUE',
    details: [
      'All 7 packs included in one single complete package',
      'Lifetime access to all future updates & patches',
      'Priority 1-on-1 setup support via Discord / AnyDesk',
      'Massive discount: Save over ₹1,000 on full package'
    ]
  }
];

export default function PricingView({ onOpenCreate }) {
  const [selected, setSelected] = useState(null);

  function createKey(pack) {
    setSelected(null);
    const product = pack.id === 'bundle' ? 'all' : pack.id === 'emulator' ? 'emulator' : 'optimizer';
    onOpenCreate(product, product === 'all' ? -1 : 30, pack.title);
  }

  return (
    <>
      <div className="catalog">
        {PRODUCTS.map(pack => (
          <article key={pack.id} className={`panel pack${pack.id === 'bundle' ? ' bundle' : ''}`}>
            <div className="pack-meta">
              <span>{pack.num}</span>
              {pack.badgeText && <span className="pack-badge">{pack.badgeText}</span>}
            </div>
            <h2>{pack.title}</h2>
            <p className="soft">{pack.desc}</p>
            <strong className="pack-price">{pack.price}</strong>
            <div className="pack-actions">
              <button type="button" className="secondary" aria-label={`Details for ${pack.title}`} onClick={() => setSelected(pack)}>Details</button>
              <button type="button" className={pack.id === 'bundle' ? 'primary' : 'secondary'} aria-label={`New key for ${pack.title}`} onClick={() => createKey(pack)}>New key</button>
            </div>
          </article>
        ))}
      </div>
      {selected && <PackDetails pack={selected} onClose={() => setSelected(null)} onCreate={() => createKey(selected)} />}
    </>
  );
}

function PackDetails({ pack, onClose, onCreate }) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog
      ref={dialog} aria-labelledby="pack-title" className="pack-dialog"
      onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="license-content">
        <div className="license-header">
          <h2 id="pack-title">{pack.title}</h2>
          <button className="icon" type="button" aria-label="Close" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
        <p className="soft">{pack.desc}</p>
        <ul>{pack.details.map(detail => <li key={detail}>{detail}</li>)}</ul>
        <div className="license-actions">
          <strong className="pack-price">{pack.price}</strong>
          <button type="button" className="primary" onClick={onCreate}>New key</button>
        </div>
      </div>
    </dialog>
  );
}
