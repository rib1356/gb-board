import { Check } from 'lucide-react';
import Sheet from '../tweaks/Sheet';
import { inputStyle } from '../ui';

// Who's climbing, over whatever screen you're on: pick yourself or add a name.
export default function ClimberSheet({ climbers, currentId, newName, onNewNameChange, onAdd, onSelect, adding, error, onClose }) {
  return (
    <Sheet label="Who's climbing?" onClose={onClose}>
      <h2 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 24, letterSpacing: 1, margin: '0 0 8px', color: '#EDEAE3' }}>{"Who's climbing?"}</h2>
      {climbers.map((c) => (
        <button key={c.id} onClick={() => onSelect(c.id)} aria-pressed={c.id === currentId} style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', minHeight: 46, textAlign: 'left',
          background: 'none', border: 'none', borderBottom: '1px solid var(--line-soft)', color: '#EDEAE3', padding: '0 4px',
          fontFamily: 'inherit', fontSize: 16, cursor: 'pointer',
        }}>
          {c.name}
          {c.id === currentId && <Check size={18} color="var(--accent)" aria-hidden="true" />}
        </button>
      ))}
      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <input
          aria-label="New climber name"
          value={newName}
          onChange={(e) => onNewNameChange(e.target.value)}
          placeholder="Add a climber"
          // 16px: any smaller and iOS Safari zooms the page on focus.
          style={{ ...inputStyle, marginTop: 0, flex: 1, minWidth: 0, fontSize: 16 }}
        />
        <button onClick={onAdd} disabled={adding || !newName.trim()} style={{
          background: '#5C8A66', border: 'none', color: '#17181A', borderRadius: 8,
          padding: '0 16px', fontWeight: 700, fontSize: 14, cursor: 'pointer',
        }}>Add</button>
      </div>
      {error && <p role="alert" style={{ color: '#D9552B', fontSize: 13, margin: '10px 0 0' }}>{error}</p>}
    </Sheet>
  );
}
