// One row of colours to tap, with the picked one's name beside the heading.
export default function Swatches({ label, options, value, columns, onPick, children }) {
  return (
    <div role="group" aria-label={label} style={{ marginBottom: 18 }}>
      <p style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14.5, margin: '0 0 8px' }}>
        {label}
        <span style={{ color: '#8b8d91' }}>{options.find((o) => o.id === value)?.name}</span>
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: '8px 10px' }}>
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onPick(o.id)}
            aria-label={o.name}
            aria-pressed={o.id === value}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 48, padding: 0, background: 'none', border: 'none', cursor: 'pointer' }}
          >
            {children(o, o.id === value)}
          </button>
        ))}
      </div>
    </div>
  );
}
