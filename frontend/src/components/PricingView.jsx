import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Dialog } from './Dialogs';

const PRODUCTS = [
  {
    id: 'sensi',
    num: '01',
    title: 'Sensitivity (Sensi)',
    desc: 'Low / Mid / High / PC packs',
    price: '₹599',
    priceVal: 599,
    highlight: false,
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
    priceVal: 1199,
    highlight: false,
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
    priceVal: 499,
    highlight: true,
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
    priceVal: 299,
    highlight: false,
    details: [
      'Removes Microsoft bloatware & Cortana telemetry',
      'Disables Windows GameDVR background recording lag',
      'Reduces background RAM usage',
      'Safe rollback script included'
    ]
  },
  {
    id: 'emulator',
    num: '05',
    title: 'Emulator',
    desc: 'Best config, VT, Keymap',
    price: '₹1,499',
    priceVal: 1499,
    highlight: false,
    details: [
      'Pre-configured emulator build (BlueStacks 5 / MSI)',
      'VT (Virtualization Technology) hardware unlock',
      'Custom keymapping layout',
      'Display resolution & custom DPI tuning'
    ]
  },
  {
    id: 'registry',
    num: '06',
    title: 'Registry',
    desc: 'Registry edits + Undo .reg',
    price: '₹299',
    priceVal: 299,
    highlight: false,
    details: [
      'System responsiveness & CPU core priority registry tweaks',
      'Network throttling index removal',
      'Undo.reg file for reverting changes',
      'Includes the original registry settings'
    ]
  },
  {
    id: 'tweaks',
    num: '07',
    title: 'Tweaks',
    desc: 'Windows & PC Tweaks',
    price: '₹399',
    priceVal: 399,
    highlight: false,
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
    desc: 'All seven packs in one license',
    price: '₹3,799',
    priceVal: 3799,
    highlight: false,
    isBundle: true,
    badgeText: 'BEST VALUE',
    details: [
      'All 7 packs included in one single complete package',
      'Lifetime access to all future updates & patches',
      'Priority 1-on-1 setup support via Discord / AnyDesk',
      'Save ₹994 compared with buying every pack separately'
    ]
  }
];

export default function PricingView({ create }) {
  const [selected, select] = useState(null);
  function issue(pack) {
    const product = pack.isBundle ? 'all' : ['emulator', 'sensi'].includes(pack.id) ? 'emulator' : 'optimizer';
    select(null);
    create(product, pack.isBundle ? -1 : 30, pack.title);
  }
  return <>
    <section className="catalog">
      {PRODUCTS.map(pack => <button key={pack.id} className={'panel pack '+(pack.isBundle ? 'bundle' : '')} onClick={() => select(pack)}>
        <span className="eyebrow">{pack.num} {pack.badgeText && <b>{pack.badgeText}</b>}</span>
        <strong>{pack.title}</strong><p>{pack.desc}</p>
        <span className="price">{pack.price}<ArrowRight size={18}/></span>
      </button>)}
    </section>
    {selected && <Dialog title={selected.title} close={() => select(null)}>
      <div className="stack">
        <h3 className="price">{selected.price}</h3>
        <ul>{selected.details.map(detail => <li key={detail}><Check size={16}/>{detail}</li>)}</ul>
        <button className="primary" onClick={() => issue(selected)}>Create license <ArrowRight size={16}/></button>
      </div>
    </Dialog>}
  </>;
}
