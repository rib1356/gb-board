import { ArrowLeftRight, Camera, Loader2, Lock, Star, Triangle } from 'lucide-react';
import { ACCENTS, BACKGROUNDS, BOARD_COLOURS } from '../lib/colours';
import { gradeBadgeStyle, linkButton, sectionHeading } from '../ui';
import BoardName from './BoardName';

const setupButton = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  border: '1px dashed var(--line)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, minHeight: 44,
  color: '#a9abaf', cursor: 'pointer', background: 'none', fontFamily: 'inherit',
};
const note = { fontSize: 12.5, color: '#8b8d91', margin: '8px 0 0' };

// One row of colours to tap, with the picked one's name beside the heading.
function Swatches({ label, options, value, columns, onPick, children }) {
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

// Colours for anyone, kept on their own device, then the board's own setup
// behind the password.
export default function SettingsScreen({
  colours, onColours, onResetColours, unlocked, onUnlock, boardName, onRename,
  hasPhoto, uploading, onPhotoUpload, onVolumes, moveCount = 0, hasMoved = false, onMoveProblems, onSignOut,
}) {
  const changed = colours.accent !== BOARD_COLOURS.accent || colours.background !== BOARD_COLOURS.background;

  return (
    <div>
      <h1 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 28, letterSpacing: 1.5, margin: '0 0 16px', color: '#EDEAE3' }}>SETTINGS</h1>

      <h2 style={sectionHeading}>Colours</h2>
      {/* What the colours look like on the board, as there's little of them on this screen. */}
      <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--card)', border: '1px solid var(--line-soft)', borderRadius: 12, padding: '12px 14px', marginBottom: 16 }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontWeight: 600, fontSize: 15 }}>Jug Haul</span>
          <span style={{ display: 'flex', gap: 2, marginTop: 5 }}>
            {[1, 2, 3].map((n) => <Star key={n} size={14} fill="var(--accent)" color="var(--accent)" />)}
          </span>
        </span>
        <span style={gradeBadgeStyle}>V4</span>
        <span style={{ background: 'var(--accent)', color: '#17181A', borderRadius: 8, padding: '8px 12px', fontSize: 13, fontWeight: 700 }}>Button</span>
      </div>

      <Swatches label="Main colour" options={ACCENTS} value={colours.accent} columns={5} onPick={(accent) => onColours({ ...colours, accent })}>
        {(o, picked) => (
          <span style={{
            width: 34, height: 34, borderRadius: '50%', background: o.hex,
            boxShadow: picked ? '0 0 0 3px var(--bg), 0 0 0 5px #EDEAE3' : 'none',
          }} />
        )}
      </Swatches>
      <Swatches label="Background" options={BACKGROUNDS} value={colours.background} columns={5} onPick={(background) => onColours({ ...colours, background })}>
        {(o, picked) => (
          <span style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: 42, borderRadius: 10,
            background: o.bg, border: `1px solid ${o.line}`, boxShadow: picked ? '0 0 0 2px #EDEAE3' : 'none',
          }}>
            <span style={{ width: '55%', height: 14, borderRadius: 4, background: o.card, border: `1px solid ${o.line}` }} />
          </span>
        )}
      </Swatches>
      <p style={{ ...note, marginTop: 0 }}>Only changes how it looks on this device.</p>
      {changed && (
        <button onClick={onResetColours} style={{ ...linkButton, fontSize: 13.5, marginTop: 10 }}>{"Back to the board's colours"}</button>
      )}

      <h2 style={{ ...sectionHeading, marginTop: 32 }}>Board setup</h2>
      {unlocked ? (
        <>
          {boardName !== null && <BoardName name={boardName} onRename={onRename} />}
          <div style={{ display: 'flex', gap: 8 }}>
            <label style={{ ...setupButton, flex: 1 }}>
              {uploading ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
              New photo
              <input type="file" accept="image/*" onChange={onPhotoUpload} style={{ display: 'none' }} />
            </label>
            {hasPhoto && (
              <button onClick={onVolumes} style={setupButton}>
                <Triangle size={15} /> Volumes
              </button>
            )}
          </div>
          {/* Its own row: three buttons don't fit across a 360px phone. Stays once
              everything's moved, so a move can still be put back. */}
          {(moveCount > 0 || hasMoved) && (
            <button onClick={onMoveProblems} style={{ ...setupButton, width: '100%', marginTop: 8 }}>
              <ArrowLeftRight size={15} /> {moveCount > 0 ? `Move problems · ${moveCount}` : 'Moved problems'}
            </button>
          )}
          <p style={note}>Same spot, same height, 1× lens — tape a mark on the floor.</p>
          <button
            onClick={onSignOut}
            style={{ marginTop: 20, background: 'none', border: 'none', color: '#8b8d91', fontSize: 13.5, cursor: 'pointer', padding: '6px 0', fontFamily: 'inherit' }}
          >
            Sign out
          </button>
        </>
      ) : (
        <>
          <button onClick={onUnlock} style={{ ...setupButton, width: '100%' }}>
            <Lock size={15} /> Unlock board setup
          </button>
          <p style={note}>{"The board's name and photo, volumes and moving problems. Needs the board password."}</p>
        </>
      )}
    </div>
  );
}
