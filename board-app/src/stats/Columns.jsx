// A small bar chart: one bar per item, its number on top and its label under.
// A `plain` one is grey, for a bar that isn't part of the scale.
const HEIGHT = 64;

export default function Columns({ items, summary }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div role="img" aria-label={summary} style={{ display: 'flex', alignItems: 'flex-end', padding: '10px 0 8px' }}>
      {items.map((item) => (
        <div key={item.key} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <span style={{ fontSize: 11, lineHeight: '16px', fontWeight: 600, color: item.value > 0 ? '#EDEAE3' : '#8b8d91', fontVariantNumeric: 'tabular-nums' }}>{item.value}</span>
          <span style={{
            width: 'calc(100% - 3px)', maxWidth: 26, height: item.value > 0 ? Math.max(4, (item.value / max) * HEIGHT) : 1,
            background: item.value === 0 ? 'var(--line)' : item.plain ? '#76787d' : 'var(--accent)', borderRadius: item.value > 0 ? '4px 4px 0 0' : 0,
          }} />
          <span style={{ width: '100%', height: 16, marginTop: 4, fontSize: 10.5, lineHeight: '16px', color: '#8b8d91', whiteSpace: 'nowrap', textAlign: 'center' }}>{item.label}</span>
        </div>
      ))}
    </div>
  );
}
