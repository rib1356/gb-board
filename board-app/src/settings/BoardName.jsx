import { useState } from 'react';
import { MAX_NAME } from '../lib/boardName';
import { inputStyle, primaryButton } from '../ui';

// The board's name, for everyone who uses it. `onRename` throws if it didn't save.
export default function BoardName({ name, onRename }) {
  const [draft, setDraft] = useState(null); // null: not being changed
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // 'saved' | 'failed'
  const canSave = !saving && draft !== null && draft.trim().toUpperCase() !== name;

  const save = async (e) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setMessage(null);
    try {
      await onRename(draft);
      setDraft(null);
      setMessage('saved');
    } catch (err) {
      console.error(err);
      setMessage('failed');
    }
    setSaving(false);
  };

  return (
    <form onSubmit={save} style={{ marginBottom: 16 }}>
      <label htmlFor="board-name" style={{ fontSize: 14.5 }}>Board name</label>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <input
          id="board-name"
          value={draft ?? name}
          maxLength={MAX_NAME}
          autoComplete="off"
          autoCapitalize="characters"
          onChange={(e) => { setDraft(e.target.value); setMessage(null); }}
          // 16px: any smaller and iOS Safari zooms the page on focus.
          style={{ ...inputStyle, marginTop: 0, flex: 1, minWidth: 0, fontSize: 16 }}
        />
        <button type="submit" disabled={!canSave} style={primaryButton(canSave)}>Save</button>
      </div>
      {message === 'failed'
        ? <p role="alert" style={{ color: '#D9552B', fontSize: 13, margin: '8px 0 0' }}>{"Couldn't save the name — check your connection and try again."}</p>
        : <p role="status" style={{ fontSize: 12.5, color: '#8b8d91', margin: '8px 0 0' }}>{message === 'saved' ? 'Saved' : `Up to ${MAX_NAME} letters. Changes it for everyone.`}</p>}
    </form>
  );
}
