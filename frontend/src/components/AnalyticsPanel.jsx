import { useState, useEffect } from 'react';
import { useWorkbook } from '../context/WorkbookContext';

/* ── Section header ───────────────────────────── */
function SectionHeader({ title, children }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: '8px',
    }}>
      <span style={{
        fontWeight: 700,
        fontSize: '11.5px',
        color: 'var(--ds-text-heading)',
        textTransform: 'uppercase',
        letterSpacing: '0.4px',
      }}>
        {title}
      </span>
      {children}
    </div>
  );
}

/* ── Select ───────────────────────────────────── */
function Select({ value, onChange, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: '100%',
        background: '#ffffff',
        border: '1px solid var(--ds-border)',
        borderRadius: 'var(--ds-r)',
        color: 'var(--ds-text)',
        padding: '5px 8px',
        outline: 'none',
        fontSize: '12px',
        fontFamily: 'var(--ds-font)',
        cursor: 'pointer',
        transition: 'border-color 0.12s',
      }}
      onFocus={(e) => { e.target.style.borderColor = 'var(--ds-accent)'; }}
      onBlur={(e)  => { e.target.style.borderColor = 'var(--ds-border)'; }}
    >
      {options.map(({ value: v, label }) => (
        <option key={v} value={v}>{label}</option>
      ))}
    </select>
  );
}

/* ── Label ────────────────────────────────────── */
function Label({ children }) {
  return (
    <label style={{
      fontSize: '10px',
      fontWeight: 700,
      color: 'var(--ds-text-muted)',
      display: 'block',
      marginBottom: '3px',
      textTransform: 'uppercase',
      letterSpacing: '0.4px',
    }}>
      {children}
    </label>
  );
}

/* ══════════════════════════════════════════════
   AnalyticsPanel
   ══════════════════════════════════════════════ */
export default function AnalyticsPanel() {
  const { activeSheet, selectedRange } = useWorkbook();
  const { rowData = [], columnDefs = [] } = activeSheet || {};

  const [isOpen,        setIsOpen]        = useState(true);
  const [stats,         setStats]         = useState(null);
  const [loadingStats,  setLoadingStats]  = useState(false);
  const [loadingChart,  setLoadingChart]  = useState(false);
  const [xCol,          setXCol]          = useState('');
  const [yCol,          setYCol]          = useState('');
  const [chartType,     setChartType]     = useState('hist');
  const [chartImg,      setChartImg]      = useState('');
  const [chartErr,      setChartErr]      = useState('');

  /* Selected columns from active range */
  const selectedCols = (() => {
    if (!selectedRange) return [];
    const startIdx = columnDefs.findIndex(c => c.field === selectedRange.startCol);
    const endIdx   = columnDefs.findIndex(c => c.field === selectedRange.endCol);
    if (startIdx === -1 || endIdx === -1) return [];
    const minIdx = Math.min(startIdx, endIdx);
    const maxIdx = Math.max(startIdx, endIdx);
    return columnDefs.slice(minIdx, maxIdx + 1).map(c => c.field);
  })();

  useEffect(() => {
    if (selectedCols.length > 0) {
      setXCol(selectedCols[0]);
      setYCol(selectedCols.length > 1 ? selectedCols[1] : '');
    } else if (columnDefs.length > 0) {
      setXCol(columnDefs[0].field);
      setYCol(columnDefs.length > 1 ? columnDefs[1].field : '');
    }
  }, [selectedRange, columnDefs]);

  /* ── Run stats ────────────────────────────────── */
  const runAnalysis = async () => {
    const cols = selectedCols.length > 0 ? selectedCols : columnDefs.map(c => c.field);
    if (cols.length === 0 || rowData.length === 0) return;
    setLoadingStats(true);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ columns: cols, data: rowData }),
      });
      if (res.ok) {
        const result = await res.json();
        setStats(result.summary);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingStats(false);
    }
  };

  /* ── Generate chart ───────────────────────────── */
  const generateChart = async () => {
    if (!xCol || rowData.length === 0) return;
    setLoadingChart(true);
    setChartErr('');
    try {
      const res = await fetch('/api/visualize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          x_col: xCol,
          y_col: yCol || null,
          chart_type: chartType,
          data: rowData,
        }),
      });
      if (res.ok) {
        const result = await res.json();
        setChartImg(result.chart_base64);
      } else {
        const err = await res.json();
        setChartErr(err.detail || 'Failed to generate plot');
      }
    } catch {
      setChartErr('Connection to Python backend failed');
    } finally {
      setLoadingChart(false);
    }
  };

  /* ── Collapsed state ──────────────────────────── */
  if (!isOpen) {
    return (
      <div
        onClick={() => setIsOpen(true)}
        style={{
          width: '30px',
          background: '#faf9f8',
          borderLeft: '1px solid var(--ds-border)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          paddingTop: '18px',
          cursor: 'pointer',
          userSelect: 'none',
          gap: '20px',
          transition: 'background 0.12s',
        }}
        onMouseEnter={(e) => e.currentTarget.style.background = '#f3f2f1'}
        onMouseLeave={(e) => e.currentTarget.style.background = '#faf9f8'}
        title="Open Analytics Panel"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--ds-accent)" strokeWidth="2.5">
          <polyline points="15 18 9 12 15 6" />
        </svg>
        <span style={{
          writingMode: 'vertical-rl',
          textTransform: 'uppercase',
          fontSize: '9px',
          fontWeight: 700,
          color: 'var(--ds-text-muted)',
          letterSpacing: '1px',
        }}>
          Analytics
        </span>
      </div>
    );
  }

  const colOptions = columnDefs.map(c => ({ value: c.field, label: c.field }));

  return (
    <div style={{
      width: '300px',
      background: '#faf9f8',
      borderLeft: '1px solid var(--ds-border)',
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      flexShrink: 0,
      userSelect: 'none',
    }}>

      {/* Panel Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '8px 12px',
        borderBottom: '2px solid var(--ds-border)',
        background: '#ffffff',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--ds-accent)" strokeWidth="2.5">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6"  y1="20" x2="6"  y2="14" />
          </svg>
          <span style={{ fontWeight: 700, fontSize: '12px', color: 'var(--ds-text-heading)' }}>
            Python Analytics
          </span>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: '20px', height: '20px', borderRadius: '3px',
            border: 'none', background: 'transparent',
            color: 'var(--ds-text-muted)', cursor: 'pointer',
            transition: 'background 0.12s',
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = 'var(--ds-surface-4)'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
          title="Collapse panel"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* Scrollable body */}
      <div style={{
        flex: 1, overflowY: 'auto',
        padding: '12px',
        display: 'flex', flexDirection: 'column', gap: '16px',
      }}>

        {/* Active Range Selection */}
        <div style={{
          background: '#ffffff',
          borderRadius: 'var(--ds-r)',
          padding: '8px 10px',
          border: '1px solid var(--ds-border)',
        }}>
          <p style={{ fontSize: '10px', color: 'var(--ds-text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px', marginBottom: '2px' }}>
            Active Range
          </p>
          <p style={{ fontWeight: 700, fontSize: '13px', color: selectedRange ? 'var(--ds-accent)' : 'var(--ds-text-muted)', fontFamily: 'var(--ds-mono)' }}>
            {selectedRange
              ? `${selectedRange.startCol}${selectedRange.startRow + 1}:${selectedRange.endCol}${selectedRange.endRow + 1}`
              : 'Entire Sheet'}
          </p>
        </div>

        {/* ── SciPy Profiling ───────────────────── */}
        <div>
          <SectionHeader title="SciPy Profiling">
            <button
              className="ds-btn ds-btn-primary"
              onClick={runAnalysis}
              disabled={loadingStats || rowData.length === 0}
              style={{ padding: '3px 8px', fontSize: '11px' }}
            >
              {loadingStats ? 'Analyzing…' : 'Profile'}
            </button>
          </SectionHeader>

          {stats ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '230px', overflowY: 'auto' }}>
              {Object.entries(stats).map(([col, data]) => (
                <div key={col} style={{
                  background: '#ffffff',
                  borderRadius: 'var(--ds-r)',
                  padding: '8px',
                  border: '1px solid var(--ds-border)',
                  fontSize: '11.5px',
                }}>
                  <div style={{
                    fontWeight: 700,
                    color: 'var(--ds-accent)',
                    borderBottom: '1px solid var(--ds-border)',
                    paddingBottom: '4px',
                    marginBottom: '6px',
                    fontSize: '12px',
                  }}>
                    Column {col}
                  </div>
                  {data.error ? (
                    <div style={{ color: 'var(--ds-red)' }}>{data.error}</div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '11px' }}>
                      {[
                        ['Mean',     data.mean?.toFixed(2)],
                        ['Median',   data.median?.toFixed(2)],
                        ['Min',      data.min?.toFixed(2)],
                        ['Max',      data.max?.toFixed(2)],
                        ['Std Dev',  data.std_dev?.toFixed(2)],
                        ['Skewness', data.skewness?.toFixed(2)],
                        ['Kurtosis', data.kurtosis?.toFixed(2)],
                        ['Count',    data.count],
                      ].map(([label, val]) => (
                        <div key={label} style={{ display: 'flex', gap: '4px' }}>
                          <span style={{ color: 'var(--ds-text-muted)' }}>{label}:</span>
                          <strong style={{ color: 'var(--ds-text-heading)' }}>{val}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--ds-text-muted)', fontSize: '12px', fontStyle: 'italic' }}>
              Select columns and click "Profile" to compute descriptive statistics.
            </p>
          )}
        </div>

        {/* ── Visualizations ────────────────────── */}
        <div style={{ borderTop: '1px solid var(--ds-border)', paddingTop: '14px' }}>
          <SectionHeader title="Visualizations" />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '10px' }}>
            {/* X Column */}
            <div>
              <Label>X-Axis Column</Label>
              <Select value={xCol} onChange={setXCol} options={colOptions} />
            </div>

            {/* Y Column (scatter only) */}
            {chartType === 'scatter' && (
              <div>
                <Label>Y-Axis Column</Label>
                <Select
                  value={yCol}
                  onChange={setYCol}
                  options={[{ value: '', label: '— None —' }, ...colOptions]}
                />
              </div>
            )}

            {/* Chart type */}
            <div>
              <Label>Chart Type</Label>
              <Select
                value={chartType}
                onChange={setChartType}
                options={[
                  { value: 'hist',    label: 'Histogram' },
                  { value: 'scatter', label: 'Scatter Plot' },
                  { value: 'line',    label: 'Line Plot' },
                  { value: 'box',     label: 'Box Plot' },
                ]}
              />
            </div>

            <button
              className="ds-btn ds-btn-primary"
              onClick={generateChart}
              disabled={loadingChart || !xCol}
              style={{ marginTop: '4px', justifyContent: 'center' }}
            >
              {loadingChart ? 'Plotting…' : '▶  Generate Plot'}
            </button>
          </div>

          {/* Chart image */}
          {chartImg ? (
            <div style={{
              background: '#ffffff',
              border: '1px solid var(--ds-border)',
              borderRadius: 'var(--ds-r)',
              padding: '6px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}>
              <img
                src={chartImg}
                alt="Python Chart"
                style={{ width: '100%', borderRadius: '2px' }}
              />
              <a
                href={chartImg}
                download={`chart_${chartType}.png`}
                style={{
                  fontSize: '11px',
                  color: 'var(--ds-accent)',
                  textDecoration: 'none',
                  marginTop: '6px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                </svg>
                Download Chart
              </a>
            </div>
          ) : chartErr ? (
            <div style={{
              background: 'var(--ds-red-dim)',
              border: '1px solid var(--ds-red)',
              borderRadius: 'var(--ds-r)',
              padding: '10px',
              color: 'var(--ds-red)',
              fontSize: '12px',
            }}>
              {chartErr}
            </div>
          ) : (
            <p style={{ color: 'var(--ds-text-muted)', fontSize: '12px', fontStyle: 'italic' }}>
              Choose a column and click "Generate Plot".
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
