import { useRef, useCallback, useEffect, useMemo } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { AgGridProvider } from 'ag-grid-react';
import { AllCommunityModule } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-theme-quartz.css';
import { useWorkbook } from '../context/WorkbookContext';

/* ── Empty state ──────────────────────────────── */
function EmptyState({ onOpenFile, onNewSheet }) {
  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#f3f2f1',
      gap: '28px',
      padding: '40px',
    }}>
      {/* Hero icon */}
      <div style={{
        width: '84px', height: '84px',
        borderRadius: '8px',
        background: '#ffffff',
        border: '2px solid #d2d2d2',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
      }}>
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#107c41" strokeWidth="1.5">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <line x1="9"  y1="3"  x2="9"  y2="21" />
          <line x1="15" y1="3"  x2="15" y2="21" />
          <line x1="3"  y1="9"  x2="21" y2="9" />
          <line x1="3"  y1="15" x2="21" y2="15" />
        </svg>
      </div>

      {/* Text */}
      <div style={{ textAlign: 'center', maxWidth: '360px' }}>
        <h1 style={{
          fontSize: '20px', fontWeight: 700,
          color: '#201f1e',
          letterSpacing: '-0.3px',
          marginBottom: '8px',
          fontFamily: "'Calibri', 'Inter', sans-serif",
        }}>
          Welcome to DataSheet
        </h1>
        <p style={{ color: '#605e5c', fontSize: '13px', lineHeight: 1.6 }}>
          Open a CSV or Excel file to view and edit your data,
          or create a blank spreadsheet to get started.
        </p>
      </div>

      {/* Action cards */}
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
        <ActionCard
          icon={
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
            </svg>
          }
          title="Open File"
          desc="CSV, XLSX, XLS"
          accent="#2b579a"
          accentDim="rgba(43, 87, 154, 0.08)"
          onClick={onOpenFile}
        />
        <ActionCard
          icon={
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 18v-6M9 15h6" />
            </svg>
          }
          title="New Spreadsheet"
          desc="26 columns · 100 rows"
          accent="#107c41"
          accentDim="rgba(16, 124, 65, 0.08)"
          onClick={onNewSheet}
        />
      </div>

      {/* Supported formats */}
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        {['.csv', '.xlsx', '.xls'].map((fmt) => (
          <span key={fmt} style={{
            fontSize: '11px',
            color: '#605e5c',
            background: '#ffffff',
            padding: '2px 8px',
            borderRadius: '3px',
            border: '1px solid #d2d2d2',
            fontFamily: 'var(--ds-mono)',
          }}>
            {fmt}
          </span>
        ))}
        <span style={{ fontSize: '11px', color: '#605e5c', marginLeft: '4px' }}>supported</span>
      </div>
    </div>
  );
}

function ActionCard({ icon, title, desc, accent, accentDim, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: '10px',
        width: '156px', padding: '18px 14px',
        background: '#ffffff',
        border: '1px solid #d2d2d2',
        borderRadius: '6px',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        outline: 'none',
        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = accent;
        e.currentTarget.style.background = accentDim;
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = `0 4px 12px rgba(0,0,0,0.12)`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = '#d2d2d2';
        e.currentTarget.style.background = '#ffffff';
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
      }}
    >
      <div style={{ color: accent }}>{icon}</div>
      <div>
        <div style={{ fontWeight: 700, color: '#201f1e', fontSize: '13px', marginBottom: '2px' }}>
          {title}
        </div>
        <div style={{ fontSize: '11px', color: '#605e5c' }}>{desc}</div>
      </div>
    </button>
  );
}

/* ══════════════════════════════════════════════
   Spreadsheet
   ══════════════════════════════════════════════ */
export default function Spreadsheet({ onRequestOpenFile }) {
  const {
    activeSheet,
    selectedCell,
    setSelectedCell,
    selectedRange,
    setSelectedRange,
    evaluatedCache,
    gridApiRef,
    newEmptySpreadsheet,
  } = useWorkbook();

  const { id: sheetId, rowData = [], columnDefs = [], cellStyles = {} } = activeSheet || {};

  const isDraggingRef = useRef(false);

  /* ── Register global mouseup ──────────────────── */
  useEffect(() => {
    const handleMouseUp = () => { isDraggingRef.current = false; };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  /* ── Range checks ─────────────────────────────── */
  const isCellInRange = useCallback((rowIndex, colId) => {
    if (!selectedRange) return false;
    const { startRow, startCol, endRow, endCol } = selectedRange;
    const startColIdx = columnDefs.findIndex(c => c.field === startCol);
    const endColIdx   = columnDefs.findIndex(c => c.field === endCol);
    const colIdx      = columnDefs.findIndex(c => c.field === colId);
    if (startColIdx === -1 || endColIdx === -1 || colIdx === -1) return false;
    const minRow = Math.min(startRow, endRow), maxRow = Math.max(startRow, endRow);
    const minCol = Math.min(startColIdx, endColIdx), maxCol = Math.max(startColIdx, endColIdx);
    return rowIndex >= minRow && rowIndex <= maxRow && colIdx >= minCol && colIdx <= maxCol;
  }, [selectedRange, columnDefs]);

  const isRangeEdge = useCallback((rowIndex, colId, edge) => {
    if (!selectedRange) return false;
    const { startRow, startCol, endRow, endCol } = selectedRange;
    const startColIdx = columnDefs.findIndex(c => c.field === startCol);
    const endColIdx   = columnDefs.findIndex(c => c.field === endCol);
    const colIdx      = columnDefs.findIndex(c => c.field === colId);
    if (startColIdx === -1 || endColIdx === -1 || colIdx === -1) return false;
    const minRow = Math.min(startRow, endRow), maxRow = Math.max(startRow, endRow);
    const minCol = Math.min(startColIdx, endColIdx), maxCol = Math.max(startColIdx, endColIdx);
    if (rowIndex < minRow || rowIndex > maxRow || colIdx < minCol || colIdx > maxCol) return false;
    if (edge === 'top')    return rowIndex === minRow;
    if (edge === 'bottom') return rowIndex === maxRow;
    if (edge === 'left')   return colIdx === minCol;
    if (edge === 'right')  return colIdx === maxCol;
    return false;
  }, [selectedRange, columnDefs]);

  /* Refresh on range/style change */
  useEffect(() => {
    if (gridApiRef.current) gridApiRef.current.refreshCells({ force: true });
  }, [selectedRange, cellStyles, gridApiRef]);

  /* ── Mouse handlers ───────────────────────────── */
  const onCellMouseDown = useCallback((event) => {
    if (event.rowIndex == null || !event.column) return;
    const colId  = event.column.getId();
    const rowIdx = event.rowIndex;
    isDraggingRef.current = true;
    setSelectedRange({ startRow: rowIdx, startCol: colId, endRow: rowIdx, endCol: colId });
    const row = rowData[rowIdx];
    setSelectedCell({ rowIndex: rowIdx, colId, value: row ? row[colId] : '' });
  }, [rowData, setSelectedCell, setSelectedRange]);

  const onCellMouseOver = useCallback((event) => {
    if (!isDraggingRef.current || event.rowIndex == null || !event.column) return;
    const colId  = event.column.getId();
    const rowIdx = event.rowIndex;
    setSelectedRange(prev => prev ? { ...prev, endRow: rowIdx, endCol: colId } : null);
  }, [setSelectedRange]);

  /* ── Grid ready ──────────────────────────────── */
  const onGridReady = useCallback((params) => {
    gridApiRef.current = params.api;
  }, [gridApiRef]);

  /* ── Default Column Definition ────────────────── */
  const defaultColDef = useMemo(() => ({
    editable: true,
    sortable: true,
    filter: true,
    resizable: true,
    minWidth: 80,
    flex: 1,
    valueFormatter: (params) => {
      const raw = params.value;
      if (typeof raw === 'string' && raw.startsWith('=')) {
        const cacheKey = `${sheetId}_${params.rowIndex}_${params.column.getId()}`;
        const cached = evaluatedCache[cacheKey];
        return cached !== undefined ? cached : '…';
      }
      return raw;
    },
    cellStyle: (params) => {
      const key = `${params.rowIndex}_${params.column.getId()}`;
      const s = cellStyles?.[key] || {};
      return {
        fontWeight:      s.bold      ? 'bold'      : 'normal',
        fontStyle:       s.italic    ? 'italic'    : 'normal',
        textDecoration:  s.underline ? 'underline' : 'none',
        textAlign:       s.align     || 'left',
        color:           s.color     || 'var(--ds-text)',
        backgroundColor: s.fill      || 'transparent',
      };
    },
    cellClassRules: {
      'ds-range-selected':        (p) => isCellInRange(p.rowIndex, p.column.getId()),
      'ds-range-selected-top':    (p) => isRangeEdge(p.rowIndex, p.column.getId(), 'top'),
      'ds-range-selected-bottom': (p) => isRangeEdge(p.rowIndex, p.column.getId(), 'bottom'),
      'ds-range-selected-left':   (p) => isRangeEdge(p.rowIndex, p.column.getId(), 'left'),
      'ds-range-selected-right':  (p) => isRangeEdge(p.rowIndex, p.column.getId(), 'right'),
    },
  }), [sheetId, evaluatedCache, isCellInRange, isRangeEdge, cellStyles]);

  /* ── Row number pinned column ─────────────────── */
  const enhancedCols = useMemo(() => {
    const rowNumberCol = {
      headerName: '',
      valueGetter: 'node.rowIndex + 1',
      width: 46,
      minWidth: 46,
      maxWidth: 46,
      pinned: 'left',
      lockPosition: 'left',
      suppressNavigable: true,
      editable: false,
      sortable: false,
      filter: false,
      resizable: false,
      cellStyle: {
        backgroundColor: '#f3f2f1',
        borderRight: '2px solid #d2d2d2',
        textAlign: 'center',
        color: '#605e5c',
        fontWeight: '600',
        fontSize: '11px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      },
    };
    return [rowNumberCol, ...columnDefs.map((col) => ({ ...col }))];
  }, [columnDefs]);

  const isEmpty = columnDefs.length === 0;

  if (isEmpty) {
    return (
      <EmptyState
        onOpenFile={onRequestOpenFile}
        onNewSheet={newEmptySpreadsheet}
      />
    );
  }

  return (
    <AgGridProvider modules={[AllCommunityModule]}>
      <div
        className="ag-theme-quartz"
        style={{ flex: 1, width: '100%', minHeight: 0 }}
      >
        <AgGridReact
          rowData={rowData}
          columnDefs={enhancedCols}
          suppressRowClickSelection={true}
          enableCellTextSelection={false}
          defaultColDef={defaultColDef}
          rowHeight={22}
          headerHeight={25}
          suppressMovableColumns={false}
          suppressColumnVirtualisation={false}
          animateRows={false}
          onGridReady={onGridReady}
          onCellMouseDown={onCellMouseDown}
          onCellMouseOver={onCellMouseOver}
          getRowStyle={() => ({
            borderBottom: '1px solid #e8e8e8',
          })}
        />
      </div>
    </AgGridProvider>
  );
}