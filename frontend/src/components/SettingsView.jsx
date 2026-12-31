import React from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { products } from '../licenses';
import { Chip } from './Brand';

const colors = {
  '#ef4444': 'Knoxyy red', '#ff781f': 'Orange', '#06b6d4': 'Cyan',
  '#10b981': 'Emerald', '#f43f5e': 'Rose', '#f59e0b': 'Gold', '#987afa': 'Violet'
};

export default function SettingsView({ settings, update, reset, audio, toggle }) {
  return <section className="preferences">
    <div className="panel stack">
      <h2>Appearance</h2>
      <div className="preview"><Chip id="preview"/></div>
      <div><label>Accent · {colors[settings.accentColor] || 'Custom'}</label>
        <div className="swatches">
          {Object.entries(colors).map(([hex, name]) =>
            <button key={hex} title={name} aria-label={name} aria-pressed={settings.accentColor === hex}
              style={{background:hex}} onClick={() => update({accentColor:hex})}>
              {settings.accentColor === hex && <Check size={17}/>}
            </button>)}
        </div>
      </div>
      <label className="switch">Animate artwork<input type="checkbox" checked={settings.shardsEnabled} onChange={e => update({shardsEnabled:e.target.checked})}/></label>
      <label>Glow intensity · {Math.round(settings.shardsOpacity * 100)}%
        <input type="range" min="0" max="1" step=".01" value={settings.shardsOpacity} onChange={e => update({shardsOpacity:+e.target.value})}/>
      </label>
      <label>Motion speed
        <select value={settings.shardsSpeed} disabled={!settings.shardsEnabled} onChange={e => update({shardsSpeed:+e.target.value})}>
          {[0.5, 1, 1.5, 2].map(n => <option key={n} value={n}>{n}×</option>)}
        </select>
      </label>
    </div>
    <div className="panel stack">
      <h2>Workspace</h2>
      <label>Default dashboard
        <select value={settings.defaultHub} onChange={e => update({defaultHub:e.target.value})}>
          <option value="ask">Ask every time</option>
          {Object.entries(products).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>Table density
        <select value={settings.density} onChange={e => update({density:e.target.value})}>
          <option value="comfortable">Comfortable</option><option value="compact">Compact</option>
        </select>
      </label>
      <label className="switch">Interface sounds<input type="checkbox" checked={audio} onChange={toggle}/></label>
      <p>Changes are saved in this browser. Your device’s reduced motion preference takes priority.</p>
      <button className="secondary" onClick={reset}><RotateCcw size={15}/>Restore defaults</button>
    </div>
  </section>;
}
