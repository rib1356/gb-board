import { useState } from 'react';
import { DIM, HOLD_CHOICES, HOLD_TYPES, STRENGTH, isUsual, pickHoldColour } from '../lib/holdStyle';
import { FaceShape } from '../HoldOverlays';
import { linkButton, sectionHeading } from '../ui';
import Swatches from './Swatches';

// Roughly hold-shaped, one per type, across the sample.
const SAMPLE = [[-0.09, -0.12], [0.05, -0.2], [0.09, 0.02], [0.04, 0.2], [-0.07, 0.16]];
const samplePoints = (i) => SAMPLE.map(([x, y]) => ({ x: 0.14 + i * 0.24 + x, y: 0.5 + y }));

function Slider({ label, value, range, onChange }) {
  return (
    <label style={{ display: 'block', marginBottom: 14, fontSize: 14.5 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between' }}>
        {label}
        <span aria-hidden="true" style={{ color: '#8b8d91' }}>{value}%</span>
      </span>
      <input
        type="range" aria-label={label} min={range.min} max={range.max} step={5} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: '100%', height: 36, margin: 0, accentColor: 'var(--accent)' }}
      />
    </label>
  );
}

export default function HoldSettings({ look, photoUrl, onChange, onReset }) {
  const [type, setType] = useState('start');
  const { colours, strength, dim } = look;

  return (
    <>
      <h2 style={{ ...sectionHeading, marginTop: 32 }}>Highlighted holds</h2>
      <div aria-hidden="true" style={{ position: 'relative', height: 120, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--line-soft)', background: '#B9B4AA', marginBottom: 12 }}>
        {photoUrl && <img src={photoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
        <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: dim / 100 }} />
        {HOLD_TYPES.map((t, i) => <FaceShape key={t} points={samplePoints(i)} color={colours[t]} fillOpacity={strength / 100} />)}
      </div>

      <div role="group" aria-label="Hold type" style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {HOLD_TYPES.map((t) => (
          <button key={t} onClick={() => setType(t)} aria-pressed={type === t} style={{
            flex: 1, minHeight: 44, padding: 0, borderRadius: 8, fontSize: 12.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5,
            border: `1px solid ${type === t ? '#EDEAE3' : 'var(--line)'}`, borderBottom: `5px solid ${colours[t]}`,
            background: type === t ? 'var(--card)' : 'transparent', color: type === t ? '#EDEAE3' : '#a9abaf', cursor: 'pointer', fontFamily: 'inherit',
          }}>{t}</button>
        ))}
      </div>
      <Swatches
        label={`${type[0].toUpperCase()}${type.slice(1)} colour`}
        options={HOLD_CHOICES.map((c) => ({ ...c, id: c.hex }))}
        value={colours[type]}
        columns={5}
        onPick={(hex) => onChange({ ...look, colours: pickHoldColour(colours, type, hex) })}
      >
        {(o, picked) => (
          <span style={{
            width: 34, height: 34, borderRadius: '50%', background: o.hex,
            boxShadow: picked ? '0 0 0 3px var(--bg), 0 0 0 5px #EDEAE3' : 'none',
          }} />
        )}
      </Swatches>
      <Slider label="Highlight strength" value={strength} range={STRENGTH} onChange={(v) => onChange({ ...look, strength: v })} />
      <Slider label="Darken the photo" value={dim} range={DIM} onChange={(v) => onChange({ ...look, dim: v })} />
      <p style={{ fontSize: 12.5, color: '#8b8d91', margin: 0 }}>Only changes how it looks on this device.</p>
      {!isUsual(look) && (
        <button onClick={onReset} style={{ ...linkButton, fontSize: 13.5, marginTop: 10 }}>Back to the usual holds</button>
      )}
    </>
  );
}
