import Chip from './PortalArt';
import './portal-settings.css';

const accents = [
  ['Red', '#ef4444'], ['Orange', '#ff781f'], ['Gold', '#f59e0b'],
  ['Emerald', '#10b981'], ['Cyan', '#06b6d4'], ['Purple', '#a78bfa'], ['Rose', '#f43f5e'],
];

export default function PortalSettings({ settings, onUpdateSettings, onResetSettings, sound, onToggleSound }) {
  const { accentColor, shardsEnabled, shardsOpacity, shardsSpeed, defaultHub, density } = settings;
  const intensity = Math.round(shardsOpacity * 100);

  return (
    <div className="preferences">
      <section className="panel">
        <div className="preference-header">
          <h2>Appearance</h2>
          <Chip product="brand" />
        </div>
        <div className="preference-row">
          <span>Accent color</span>
          <div className="preference-swatches" role="group" aria-label="Accent color">
            {accents.map(([name, hex]) => (
              <button key={hex} type="button" title={name} aria-label={name}
                aria-pressed={accentColor === hex} style={{ backgroundColor: hex }}
                onClick={() => onUpdateSettings({ accentColor: hex, accentGlow: `${hex}73` })} />
            ))}
          </div>
        </div>
        <label className="preference-row">
          Animate artwork
          <input type="checkbox" checked={shardsEnabled} onChange={e => onUpdateSettings({ shardsEnabled: e.target.checked })} />
        </label>
        <label className="preference-row">
          Glow intensity
          <span className="preference-glow">
            <input type="range" min="0" max="100" value={intensity} aria-valuetext={`${intensity}%`}
              onChange={e => onUpdateSettings({ shardsOpacity: e.target.valueAsNumber / 100 })} />
            <span aria-hidden="true">{intensity}%</span>
          </span>
        </label>
        <label className="preference-row">
          Animation speed
          <select value={shardsSpeed} disabled={!shardsEnabled} onChange={e => onUpdateSettings({ shardsSpeed: Number(e.target.value) })}>
            {[0.5, 1, 1.5, 1.6, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
        </label>
      </section>
      <section className="panel">
        <div className="preference-header"><h2>Workspace</h2></div>
        <label className="preference-row">
          Default dashboard
          <select value={defaultHub} onChange={e => onUpdateSettings({ defaultHub: e.target.value })}>
            <option value="ask">Ask each time</option>
            <option value="landing">Overview</option>
            <option value="emulator">Emulator</option>
            <option value="optimizer">Optimizer</option>
            <option value="injector">Injector</option>
          </select>
        </label>
        <label className="preference-row">
          Table density
          <select value={density} onChange={e => onUpdateSettings({ density: e.target.value })}>
            <option value="comfortable">Comfortable</option>
            <option value="compact">Compact</option>
          </select>
        </label>
        <label className="preference-row">
          Interface sounds
          <input type="checkbox" checked={sound} onChange={onToggleSound} />
        </label>
        <div className="preference-row preference-footer">
          <span>Preferences are saved in this browser.</span>
          <button type="button" className="secondary" onClick={onResetSettings}>Restore defaults</button>
        </div>
      </section>
    </div>
  );
}
