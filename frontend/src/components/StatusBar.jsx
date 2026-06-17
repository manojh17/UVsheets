import { useMemo } from 'react';
import { useWorkbook } from '../context/WorkbookContext';

/* ── Stat chip ────────────────────────────────── */
function Stat({ label, value, highlight = false }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
      <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: '11px' }}>{label}:</span>
      <span style={{
        fontSize: '11px',
        fontWeight: 700,
        color: highlight ? '#a9d18e' : 'rgba(255,255,255,0.90)',
        fontVariantNumeric: 'tabular-nums',
      }}>
        {value}
      </span>
    </div>
  );
}

/* ── Vertical divider ────────────────────────── */
function Sep() {
  return (
    <div style={{
      width: '1px', height: '12px',
      background: 'rgba(255,255,255,0.20)',
      flexShrink: 0,
    }} />
  );
}

/* ══════════════════════════════════════════════
   StatusBar — Excel green
   ══════════════════════════════════════════════ */
export default function StatusBar() {
  const { activeSheet, selectedCell, selectedRange, sheets, activeSheetId } = useWorkbook();

  const rowCount = activeSheet?.rowData?.length ?? 0;
  const colCount = activeSheet?.columnDefs?.length ?? 0;
  const sheetIdx = sheets.findIndex((s) => s.id === activeSheetId);

  /* Build display range string */
  const rangeLabel = useMemo(() => {
    if (!selectedRange) return null;
    const { startCol, startRow, endCol, endRow } = selectedRange;
    if (startCol === endCol && startRow === endRow) {
      return `${startCol}${startRow + 1}`;
    }
    return `${startCol}${startRow + 1}:${endCol}${endRow + 1}`;
  }, [selectedRange]);

  /* Compute selection stats from numeric values in selected column */
  const stats = useMemo(() => {
    if (!selectedCell || !activeSheet?.rowData?.length) return null;
    const { colId } = selectedCell;
    const values = activeSheet.rowData
      .map((r) => r[colId])
      .filter((v) => v !== '' && v != null && !isNaN(Number(v)))
      .map(Number);
    if (values.length === 0) return null;
    const sum = values.reduce((a, b) => a + b, 0);
    const avg = sum / values.length;
    const min = Math.min(...values);
    const max = Math.max(...values);
    return {
      count: values.length,
      sum:   Number.isInteger(sum) ? sum : parseFloat(sum.toFixed(4)),
      avg:   parseFloat(avg.toFixed(2)),
      min,
      max,
    };
  }, [selectedCell, activeSheet]);

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      height: '22px',
      background: '#217346',
      borderTop: '1px solid #1a5c38',
      padding: '0 12px',
      gap: '14px',
      flexShrink: 0,
    }}>
      {/* Ready badge */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
        <div style={{
          width: '6px', height: '6px',
          borderRadius: '50%',
          background: '#a9d18e',
          boxShadow: '0 0 4px rgba(169,209,142,0.7)',
          flexShrink: 0,
        }} />
        <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.80)', fontWeight: 600 }}>
          Ready
        </span>
      </div>

      <Sep />

      {/* Sheet info */}
      <Stat label="Sheet" value={`${sheetIdx + 1} / ${sheets.length}`} />
      <Stat label="Rows"  value={rowCount.toLocaleString()} />
      <Stat label="Cols"  value={colCount} />

      {/* Active range label */}
      {rangeLabel && (
        <>
          <Sep />
          <div style={{
            fontSize: '11px',
            color: 'rgba(255,255,255,0.90)',
            fontFamily: 'var(--ds-mono)',
            background: 'rgba(0,0,0,0.18)',
            padding: '1px 7px',
            borderRadius: '2px',
            fontWeight: 600,
          }}>
            {rangeLabel}
          </div>
        </>
      )}

      {/* Selection stats */}
      {stats && (
        <>
          <Sep />
          <Stat label="Sum"   value={stats.sum}   highlight />
          <Stat label="Avg"   value={stats.avg}   highlight />
          <Stat label="Min"   value={stats.min} />
          <Stat label="Max"   value={stats.max} />
          <Stat label="Count" value={stats.count} />
        </>
      )}

      <div style={{ flex: 1 }} />

      {/* Right — Python indicator */}
      <div style={{
        fontSize: '10px',
        color: 'rgba(255,255,255,0.55)',
        fontWeight: 600,
        letterSpacing: '0.3px',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
      }}>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="2">
          <circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/>
        </svg>
        Python-backed · Pandas + NumPy
      </div>
    </div>
  );
}
