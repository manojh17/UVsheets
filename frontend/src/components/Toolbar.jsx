import { useState, useRef, useMemo } from 'react';
import { useWorkbook } from '../context/WorkbookContext';

/* ── Inline SVG Icons ─────────────────────────── */
const Icon = ({ path, size = 14 }) => (
  <svg
    width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
  >
    <path d={path} />
  </svg>
);

const Icons = {
  undo:       'M3 7v6h6M3 13A9 9 0 1 0 5.2 5.2',
  redo:       'M21 7v6h-6M21 13A9 9 0 1 1 18.8 5.2',
  plusRow:    'M12 5v14M5 12h14',
  minusRow:   'M5 12h14',
  plusCol:    'M12 5v14M5 12h14',
  minusCol:   'M5 12h14',
  sortAsc:    'M3 6h8M3 12h5M3 18h3M17 4v16M13 18l4 4 4-4',
  sortDesc:   'M3 6h8M3 12h5M3 18h3M17 20V4M13 6l4-4 4 4',
  filter:     'M3 6h18M7 12h10M11 18h2',
  search:     'M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z',
  clearAll:   'M18 6L6 18M6 6l12 12',
  alignLeft:  'M21 6H3M15 12H3M17 18H3',
  alignCenter:'M21 6H3M18 12H6M21 18H3',
  alignRight: 'M21 6H3M21 12H9M21 18H7',
};

/* Excel standard color palette */
const COLOR_PALETTE = [
  // Row 1 — standard theme-like
  '#ffffff','#000000','#e7e6e6','#44546a','#4472c4','#ed7d31','#a9d18e','#ff0000',
  // Row 2 — light tints
  '#f2f2f2','#7f7f7f','#d6dce4','#dae3f3','#d6e4f0','#fce4d6','#e2efda','#ffe0cc',
  // Row 3 — mid tones
  '#d9d9d9','#595959','#adb9ca','#b4c7e7','#9dc3e6','#f4b183','#c6e0b4','#ffcc99',
  // Row 4 — vivid
  '#bfbfbf','#3f3f3f','#8496b0','#8ea9c1','#2e75b6','#c65911','#538135','#cc0000',
  // Row 5 — deep
  '#a6a6a6','#262626','#4d607b','#1f4e79','#2f75b5','#843c0c','#375623','#960000',
  // Row 6 — Excel brights
  '#ffff00','#00ff00','#00ffff','#ff00ff','#0070c0','#107c41','#ff6600','#7030a0',
];

/* ── Ribbon Icon Button ───────────────────────── */
function RBtn({ icon, label, tip, onClick, active = false, disabled = false, danger = false }) {
  return (
    <button
      className={`ds-btn-icon${active ? ' active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      data-tip={tip || label}
      title={tip || label}
      style={danger ? { color: 'var(--ds-red)' } : undefined}
    >
      <Icon path={Icons[icon]} size={14} />
    </button>
  );
}

/* ── Format button (text label: B, I, U) ─────── */
function FmtBtn({ label, tip, onClick, active = false, disabled = false, style: extraStyle }) {
  return (
    <button
      className={`ds-btn-fmt${active ? ' active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={tip}
      style={extraStyle}
    >
      {label}
    </button>
  );
}

/* ── Ribbon Group ─────────────────────────────── */
function RGroup({ label, children }) {
  return (
    <div className="ds-ribbon-group">
      <div className="ds-ribbon-group-content">{children}</div>
      <span className="ds-ribbon-group-label">{label}</span>
    </div>
  );
}

/* ── Color Picker Dropdown ────────────────────── */
function ColorPickerBtn({ label, currentColor, onSelect, tip }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Close on outside click
  const handleBlur = () => setTimeout(() => setOpen(false), 120);

  return (
    <div className="ds-color-picker-wrapper" ref={ref} onBlur={handleBlur} tabIndex={-1}>
      <button
        className="ds-color-swatch-btn"
        onClick={() => setOpen(v => !v)}
        title={tip}
      >
        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--ds-text-subtle)', lineHeight: 1 }}>
          {label}
        </span>
        <span
          className="ds-color-swatch-indicator"
          style={{ background: currentColor || (label === 'A' ? '#000000' : '#ffff00') }}
        />
      </button>
      {open && (
        <div className="ds-color-palette">
          <div className="ds-color-palette-title">
            {label === 'A' ? 'Font Color' : 'Fill Color'}
          </div>
          {/* No Fill / Auto */}
          <div style={{ marginBottom: '6px' }}>
            <button
              style={{
                width: '100%', padding: '3px 4px', fontSize: '11px',
                background: 'transparent', border: '1px solid var(--ds-border)',
                borderRadius: 'var(--ds-r)', cursor: 'pointer', textAlign: 'left',
                color: 'var(--ds-text-subtle)', fontFamily: 'var(--ds-font)',
              }}
              onClick={() => { onSelect(null); setOpen(false); }}
            >
              {label === 'A' ? '⊘ Automatic' : '⊘ No Fill'}
            </button>
          </div>
          <div className="ds-color-palette-grid">
            {COLOR_PALETTE.map((c) => (
              <div
                key={c}
                className="ds-color-palette-cell"
                style={{ background: c }}
                title={c}
                onClick={() => { onSelect(c); setOpen(false); }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Add Column Modal ─────────────────────────── */
function AddColModal({ onConfirm, onClose }) {
  const [name, setName] = useState('');

  const confirm = () => {
    if (name.trim()) { onConfirm(name.trim()); onClose(); }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9000,
      background: 'rgba(0,0,0,0.35)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#ffffff',
          border: '1px solid var(--ds-border)',
          borderRadius: 'var(--ds-r-lg)',
          padding: '20px 24px',
          minWidth: '300px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.16)',
        }}
      >
        <p style={{ fontWeight: 700, color: 'var(--ds-text-heading)', marginBottom: '12px', fontSize: '13px' }}>
          Add New Column
        </p>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') confirm(); if (e.key === 'Escape') onClose(); }}
          placeholder="Column name…"
          style={{
            width: '100%',
            padding: '7px 10px',
            background: '#ffffff',
            border: '1px solid var(--ds-border)',
            borderRadius: 'var(--ds-r)',
            color: 'var(--ds-text)',
            fontSize: '13px',
            outline: 'none',
            marginBottom: '14px',
            fontFamily: 'var(--ds-font)',
            boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)',
          }}
          onFocus={(e) => { e.target.style.borderColor = 'var(--ds-accent)'; }}
          onBlur={(e) => { e.target.style.borderColor = 'var(--ds-border)'; }}
        />
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button className="ds-btn ds-btn-ghost" style={{ fontSize: '12px' }} onClick={onClose}>Cancel</button>
          <button className="ds-btn ds-btn-primary" style={{ fontSize: '12px' }} onClick={confirm}>Add Column</button>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════
   Toolbar — Excel Ribbon
   ══════════════════════════════════════════════ */
export default function Toolbar() {
  const {
    undo, redo, canUndo, canRedo,
    addRow, deleteLastRow,
    addColumn, deleteLastColumn,
    sortByColumn, selectedCell,
    activeSheet,
    gridApiRef,
    toggleCellFormat,
    setCellFormatValue,
    getActiveCellStyle,
  } = useWorkbook();

  const [filterOn, setFilterOn] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [showAddCol, setShowAddCol] = useState(false);

  const activeStyle = useMemo(() => {
    if (!selectedCell || !activeSheet) return {};
    const key = `${selectedCell.rowIndex}_${selectedCell.colId}`;
    return activeSheet.cellStyles?.[key] || {};
  }, [selectedCell, activeSheet]);

  /* ── Filter toggle ───────────────────────────── */
  const toggleFilter = () => {
    const api = gridApiRef.current;
    if (!api) return;
    if (filterOn) {
      api.setFilterModel(null);
      api.setGridOption('floatingFilter', false);
    } else {
      api.setGridOption('floatingFilter', true);
    }
    api.refreshHeader();
    setFilterOn((v) => !v);
  };

  /* ── Quick search ────────────────────────────── */
  const handleSearch = (val) => {
    setSearchText(val);
    gridApiRef.current?.setGridOption('quickFilterText', val);
  };

  /* ── Sort ────────────────────────────────────── */
  const handleSort = (asc) => {
    if (selectedCell?.colId) {
      sortByColumn(selectedCell.colId, asc);
    } else if (activeSheet?.columnDefs?.length) {
      sortByColumn(activeSheet.columnDefs[0].field, asc);
    }
  };

  /* ── Delete ──────────────────────────────────── */
  const handleDeleteRow = () => deleteLastRow();

  const rowCount = activeSheet?.rowData?.length ?? 0;
  const colCount = activeSheet?.columnDefs?.length ?? 0;
  const hasSelection = !!selectedCell;

  return (
    <>
      {/* ── Ribbon Bar ─────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        padding: '4px 10px',
        background: 'var(--ds-surface-2)',
        borderBottom: '2px solid var(--ds-border)',
        flexShrink: 0,
        overflowX: 'auto',
        minHeight: '58px',
        gap: '0',
      }}>

        {/* ── Clipboard/History ─────────────────── */}
        <RGroup label="Clipboard">
          <RBtn icon="undo"  tip="Undo (Ctrl+Z)"  onClick={undo} disabled={!canUndo} />
          <RBtn icon="redo"  tip="Redo (Ctrl+Y)"  onClick={redo} disabled={!canRedo} />
        </RGroup>

        <div className="ds-ribbon-sep" />

        {/* ── Font Formatting ───────────────────── */}
        <RGroup label="Font">
          <FmtBtn
            label="B"
            tip="Bold (Ctrl+B)"
            active={!!activeStyle.bold}
            disabled={!hasSelection}
            onClick={() => toggleCellFormat('bold')}
            style={{ fontWeight: 900 }}
          />
          <FmtBtn
            label="I"
            tip="Italic (Ctrl+I)"
            active={!!activeStyle.italic}
            disabled={!hasSelection}
            onClick={() => toggleCellFormat('italic')}
            style={{ fontStyle: 'italic' }}
          />
          <FmtBtn
            label="U"
            tip="Underline (Ctrl+U)"
            active={!!activeStyle.underline}
            disabled={!hasSelection}
            onClick={() => toggleCellFormat('underline')}
            style={{ textDecoration: 'underline' }}
          />
          <div style={{ width: '4px' }} />
          {/* Text color */}
          <ColorPickerBtn
            label="A"
            tip="Font Color"
            currentColor={activeStyle.color || '#000000'}
            onSelect={(c) => setCellFormatValue('color', c)}
          />
          {/* Fill color */}
          <ColorPickerBtn
            label="◧"
            tip="Fill Color"
            currentColor={activeStyle.fill || null}
            onSelect={(c) => setCellFormatValue('fill', c)}
          />
        </RGroup>

        <div className="ds-ribbon-sep" />

        {/* ── Alignment ─────────────────────────── */}
        <RGroup label="Alignment">
          <RBtn
            icon="alignLeft"
            tip="Align Left"
            active={activeStyle.align === 'left' || !activeStyle.align}
            disabled={!hasSelection}
            onClick={() => setCellFormatValue('align', 'left')}
          />
          <RBtn
            icon="alignCenter"
            tip="Align Center"
            active={activeStyle.align === 'center'}
            disabled={!hasSelection}
            onClick={() => setCellFormatValue('align', 'center')}
          />
          <RBtn
            icon="alignRight"
            tip="Align Right"
            active={activeStyle.align === 'right'}
            disabled={!hasSelection}
            onClick={() => setCellFormatValue('align', 'right')}
          />
        </RGroup>

        <div className="ds-ribbon-sep" />

        {/* ── Insert Rows ───────────────────────── */}
        <RGroup label="Rows">
          <RBtn icon="plusRow"  tip="Add Row"           onClick={addRow} />
          <RBtn icon="minusRow" tip="Delete Last Row"   onClick={handleDeleteRow} disabled={rowCount === 0} />
        </RGroup>

        <div className="ds-ribbon-sep" />

        {/* ── Insert Cols ───────────────────────── */}
        <RGroup label="Columns">
          <RBtn icon="plusCol"  tip="Add Column"         onClick={() => setShowAddCol(true)} />
          <RBtn icon="minusCol" tip="Delete Last Column"  onClick={deleteLastColumn} disabled={colCount === 0} />
        </RGroup>

        <div className="ds-ribbon-sep" />

        {/* ── Sort ──────────────────────────────── */}
        <RGroup label="Sort">
          <RBtn icon="sortAsc"  tip="Sort A → Z"  onClick={() => handleSort(true)}  disabled={colCount === 0} />
          <RBtn icon="sortDesc" tip="Sort Z → A"  onClick={() => handleSort(false)} disabled={colCount === 0} />
        </RGroup>

        <div className="ds-ribbon-sep" />

        {/* ── Filter ────────────────────────────── */}
        <RGroup label="Filter">
          <RBtn icon="filter" tip="Toggle Column Filters" onClick={toggleFilter} active={filterOn} disabled={colCount === 0} />
        </RGroup>

        <div className="ds-ribbon-sep" />

        {/* ── Search ────────────────────────────── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            background: '#ffffff',
            border: '1px solid var(--ds-border)',
            borderRadius: 'var(--ds-r)',
            padding: '3px 8px',
            transition: 'border-color 0.12s',
          }}
            onFocusCapture={(e) => e.currentTarget.style.borderColor = 'var(--ds-accent)'}
            onBlurCapture={(e)  => e.currentTarget.style.borderColor = 'var(--ds-border)'}
          >
            <Icon path={Icons.search} size={12} />
            <input
              value={searchText}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search…"
              style={{
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: 'var(--ds-text)',
                fontSize: '12px',
                width: '110px',
                fontFamily: 'var(--ds-font)',
              }}
            />
            {searchText && (
              <button
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ds-text-muted)', display: 'flex', padding: 0 }}
                onClick={() => handleSearch('')}
              >
                <Icon path={Icons.clearAll} size={10} />
              </button>
            )}
          </div>
        </div>

        {/* ── Spacer + stats ──────────────────── */}
        <div style={{ flex: 1 }} />
        <div style={{
          fontSize: '11px',
          color: 'var(--ds-text-muted)',
          display: 'flex',
          gap: '10px',
          alignItems: 'center',
          flexShrink: 0,
          paddingRight: '4px',
        }}>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            <strong style={{ color: 'var(--ds-text)' }}>{rowCount.toLocaleString()}</strong> rows
          </span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            <strong style={{ color: 'var(--ds-text)' }}>{colCount}</strong> cols
          </span>
        </div>
      </div>

      {/* Add column modal */}
      {showAddCol && (
        <AddColModal
          onConfirm={addColumn}
          onClose={() => setShowAddCol(false)}
        />
      )}
    </>
  );
}