import { useState, useRef, useEffect } from 'react';
import { useWorkbook } from '../context/WorkbookContext';

/* ── Plus icon ────────────────────────────────── */
const PlusIcon = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

/* ── Close icon ───────────────────────────────── */
const XIcon = () => (
  <svg width="8" height="8" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
);

/* ── Single tab ───────────────────────────────── */
function Tab({ sheet, isActive, onActivate, onDelete, onRename }) {
  const [editing, setEditing] = useState(false);
  const [draft,   setDraft]   = useState(sheet.name);
  const inputRef = useRef(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const commitRename = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== sheet.name) onRename(sheet.id, trimmed);
    else setDraft(sheet.name);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter')  commitRename();
    if (e.key === 'Escape') { setEditing(false); setDraft(sheet.name); }
  };

  return (
    <div
      className={`ds-sheet-tab${isActive ? ' active' : ''}`}
      onClick={onActivate}
      onDoubleClick={() => { setEditing(true); setDraft(sheet.name); }}
    >
      {/* Sheet name / inline editor */}
      {editing ? (
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitRename}
          onKeyDown={handleKeyDown}
          onClick={(e) => e.stopPropagation()}
          style={{
            background: '#ffffff',
            border: '1px solid var(--ds-border-focus)',
            borderRadius: '2px',
            color: 'var(--ds-text-heading)',
            fontSize: '11.5px',
            fontFamily: 'var(--ds-font)',
            fontWeight: 500,
            padding: '1px 4px',
            outline: 'none',
            width: `${Math.max(60, draft.length * 7.5)}px`,
          }}
        />
      ) : (
        <span style={{
          fontSize: '12px',
          fontWeight: isActive ? 700 : 500,
          color: isActive ? 'var(--ds-accent)' : 'var(--ds-text-muted)',
          whiteSpace: 'nowrap',
          maxWidth: '120px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}>
          {sheet.name}
        </span>
      )}

      {/* Close button — visible on active or hover */}
      <button
        onClick={(e) => { e.stopPropagation(); onDelete(sheet.id); }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '14px', height: '14px',
          borderRadius: '2px',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: 'var(--ds-text-muted)',
          opacity: isActive ? 0.7 : 0,
          transition: 'opacity 0.12s, background 0.12s',
          flexShrink: 0,
          padding: 0,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.opacity = '1';
          e.currentTarget.style.background = 'var(--ds-surface-4)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.opacity = isActive ? '0.7' : '0';
          e.currentTarget.style.background = 'none';
        }}
        title="Remove sheet"
      >
        <XIcon />
      </button>
    </div>
  );
}

/* ══════════════════════════════════════════════
   SheetTabs
   ══════════════════════════════════════════════ */
export default function SheetTabs() {
  const { sheets, activeSheetId, setActiveSheetId, addSheet, deleteSheet, renameSheet } =
    useWorkbook();

  return (
    <div style={{
      display: 'flex',
      alignItems: 'flex-end',
      height: '32px',
      background: '#f3f2f1',
      borderTop: '1px solid var(--ds-border)',
      flexShrink: 0,
      overflowX: 'auto',
      overflowY: 'hidden',
      paddingLeft: '6px',
      paddingTop: '4px',
    }}>
      {/* Tabs */}
      {sheets.map((sheet) => (
        <Tab
          key={sheet.id}
          sheet={sheet}
          isActive={sheet.id === activeSheetId}
          onActivate={() => setActiveSheetId(sheet.id)}
          onDelete={deleteSheet}
          onRename={renameSheet}
        />
      ))}

      {/* Add sheet button */}
      <button
        onClick={addSheet}
        title="Add sheet"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '26px',
          height: '24px',
          borderRadius: '3px 3px 0 0',
          border: '1px solid var(--ds-border)',
          background: '#f3f2f1',
          color: 'var(--ds-text-muted)',
          cursor: 'pointer',
          marginLeft: '4px',
          flexShrink: 0,
          transition: 'background 0.12s, color 0.12s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = '#ffffff';
          e.currentTarget.style.color = 'var(--ds-accent)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = '#f3f2f1';
          e.currentTarget.style.color = 'var(--ds-text-muted)';
        }}
      >
        <PlusIcon />
      </button>

      {/* Spacer */}
      <div style={{ flex: 1 }} />

      {/* Hint */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        padding: '0 10px',
        fontSize: '10px',
        color: '#a19f9d',
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}>
        Double-click tab to rename
      </div>
    </div>
  );
}
