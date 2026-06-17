import { useState, useEffect, useRef } from 'react';
import { useWorkbook } from '../context/WorkbookContext';

/* ── fx icon ──────────────────────────────────── */
const FxIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 7c0-1.1.9-2 2-2h4l2 4-3 3 4 4H9a2 2 0 0 1-2-2" />
    <path d="M13 5h6M16 8l-3 4 3 4M19 12h-6" />
  </svg>
);

/* ══════════════════════════════════════════════
   FormulaBar
   ══════════════════════════════════════════════ */
export default function FormulaBar() {
  const { selectedCell, activeSheet, updateCellValue, gridApiRef } = useWorkbook();

  const [localValue,  setLocalValue]  = useState('');
  const [savedValue,  setSavedValue]  = useState('');
  const [nameBoxVal,  setNameBoxVal]  = useState('');
  const [isEditing,   setIsEditing]   = useState(false);
  const inputRef = useRef(null);

  /* ── Sync formula bar when selection changes ── */
  useEffect(() => {
    if (!selectedCell) {
      setLocalValue('');
      setSavedValue('');
      setNameBoxVal('');
      setIsEditing(false);
      return;
    }
    const { rowIndex, colId } = selectedCell;
    const row = activeSheet?.rowData?.[rowIndex];
    const val = row ? (row[colId] ?? '') : '';
    setLocalValue(String(val));
    setSavedValue(String(val));
    setNameBoxVal(`${colId}${rowIndex + 1}`);
    setIsEditing(false);
  }, [selectedCell, activeSheet]);

  /* ── Commit edit ─────────────────────────────── */
  const commitEdit = () => {
    if (!selectedCell || !isEditing) { setIsEditing(false); return; }
    const { rowIndex, colId } = selectedCell;
    updateCellValue(rowIndex, colId, localValue);
    setSavedValue(localValue);
    setIsEditing(false);
    gridApiRef.current?.refreshCells({ force: true });
  };

  /* ── Cancel edit ─────────────────────────────── */
  const cancelEdit = () => {
    setLocalValue(savedValue);
    setIsEditing(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter')  { commitEdit(); inputRef.current?.blur(); }
    if (e.key === 'Escape') { cancelEdit(); }
  };

  /* ── Name box navigation ─────────────────────── */
  const handleNameBoxKey = (e) => {
    if (e.key !== 'Enter') return;
    const ref = nameBoxVal.trim().toUpperCase();
    const match = ref.match(/^([A-Z]+)(\d+)$/);
    if (!match) return;
    const [, col, rowStr] = match;
    const rowIdx = parseInt(rowStr, 10) - 1;
    const api = gridApiRef.current;
    if (!api) return;
    api.ensureIndexVisible(rowIdx, 'middle');
    api.ensureColumnVisible(col);
    api.setFocusedCell(rowIdx, col);
    e.target.blur();
  };

  const isEmpty = !selectedCell;
  const isFormula = localValue.startsWith('=');

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      height: '32px',
      background: '#ffffff',
      borderBottom: '1px solid var(--ds-border)',
      flexShrink: 0,
      gap: '0',
    }}>

      {/* Name box */}
      <input
        value={nameBoxVal}
        onChange={(e) => setNameBoxVal(e.target.value)}
        onKeyDown={handleNameBoxKey}
        placeholder="A1"
        spellCheck={false}
        style={{
          width: '72px',
          height: '100%',
          padding: '0 8px',
          background: '#ffffff',
          borderRight: '1px solid var(--ds-border)',
          color: 'var(--ds-text-heading)',
          fontSize: '12px',
          fontFamily: 'var(--ds-mono)',
          fontWeight: 700,
          outline: 'none',
          textAlign: 'center',
          flexShrink: 0,
          border: 'none',
          borderRight: '1px solid var(--ds-border)',
        }}
        onFocus={(e) => e.target.style.background = 'var(--ds-accent-dim)'}
        onBlur={(e) => e.target.style.background = '#ffffff'}
      />

      {/* Cancel / Accept (visible only when editing) */}
      {isEditing ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1px', padding: '0 4px', flexShrink: 0 }}>
          <button className="ds-formulabar-cancel" onClick={cancelEdit} title="Cancel (Esc)">
            ✕
          </button>
          <button className="ds-formulabar-accept" onClick={commitEdit} title="Accept (Enter)">
            ✓
          </button>
        </div>
      ) : (
        /* fx icon — fixed width spacer when not editing */
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '36px',
          height: '100%',
          color: 'var(--ds-accent)',
          borderRight: '1px solid var(--ds-border)',
          flexShrink: 0,
        }}>
          <FxIcon />
        </div>
      )}

      {/* Formula / value input */}
      <input
        ref={inputRef}
        value={localValue}
        onChange={(e) => { setLocalValue(e.target.value); setIsEditing(true); }}
        onKeyDown={handleKeyDown}
        onBlur={commitEdit}
        placeholder={isEmpty ? 'Select a cell to view or edit its value' : ''}
        disabled={isEmpty}
        spellCheck={false}
        style={{
          flex: 1,
          height: '100%',
          padding: '0 10px',
          background: 'transparent',
          border: 'none',
          color: isFormula ? 'var(--ds-accent)' : 'var(--ds-text)',
          fontSize: '13px',
          fontFamily: isFormula ? 'var(--ds-mono)' : 'var(--ds-font)',
          fontWeight: isFormula ? 600 : 400,
          outline: 'none',
          opacity: isEmpty ? 0.45 : 1,
        }}
      />

      {/* Editing badge */}
      {isEditing && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          paddingRight: '10px',
          flexShrink: 0,
          gap: '5px',
        }}>
          <span style={{
            fontSize: '10px',
            color: 'var(--ds-accent)',
            fontWeight: 700,
            background: 'var(--ds-accent-dim)',
            padding: '1px 6px',
            borderRadius: '2px',
            border: '1px solid var(--ds-accent-glow)',
            letterSpacing: '0.4px',
          }}>
            EDITING
          </span>
          <span style={{ fontSize: '10px', color: 'var(--ds-text-muted)' }}>↵ commit</span>
        </div>
      )}
    </div>
  );
}
