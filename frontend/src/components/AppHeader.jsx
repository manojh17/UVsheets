import { useRef } from 'react';
import { useWorkbook } from '../context/WorkbookContext';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { saveAs } from 'file-saver';

/* ── Logo SVG — Excel-style grid icon ─────────── */
function Logo() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      {/* White grid sheet */}
      <rect x="2" y="1" width="16" height="18" rx="2" fill="rgba(255,255,255,0.95)" />
      {/* Green header row */}
      <rect x="2" y="1" width="16" height="5" rx="2" fill="rgba(255,255,255,0.25)" />
      {/* Grid lines */}
      <line x1="8"  y1="6"  x2="8"  y2="19" stroke="rgba(255,255,255,0.30)" strokeWidth="1"/>
      <line x1="13" y1="6"  x2="13" y2="19" stroke="rgba(255,255,255,0.30)" strokeWidth="1"/>
      <line x1="2"  y1="11" x2="18" y2="11" stroke="rgba(255,255,255,0.30)" strokeWidth="1"/>
      <line x1="2"  y1="15" x2="18" y2="15" stroke="rgba(255,255,255,0.30)" strokeWidth="1"/>
      {/* X mark */}
      <text x="5" y="17" fontSize="8" fontWeight="800" fill="rgba(255,255,255,0.90)" fontFamily="Arial">X</text>
    </svg>
  );
}

/* ══════════════════════════════════════════════
   AppHeader
   ══════════════════════════════════════════════ */
export default function AppHeader() {
  const { importData, newEmptySpreadsheet, getActiveSheetData } = useWorkbook();
  const fileInputRef = useRef(null);

  /* ── File open ───────────────────────────────── */
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();

    const getColLetter = (idx) => {
      let letter = '';
      while (idx >= 0) {
        letter = String.fromCharCode((idx % 26) + 65) + letter;
        idx = Math.floor(idx / 26) - 1;
      }
      return letter;
    };

    if (ext === 'csv') {
      Papa.parse(file, {
        header: false,
        skipEmptyLines: true,
        complete: ({ data }) => {
          if (!data.length) return;
          const maxCols = Math.max(...data.map((r) => r.length));
          const columnDefs = Array.from({ length: maxCols }, (_, i) => ({
            field: getColLetter(i),
            headerName: getColLetter(i),
          }));
          const rows = data.map((row) => {
            const obj = {};
            columnDefs.forEach((col, idx) => {
              obj[col.field] = row[idx] ?? '';
            });
            return obj;
          });
          importData(rows, columnDefs);
        },
      });
    } else if (ext === 'xlsx' || ext === 'xls') {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const wb = XLSX.read(ev.target.result, { type: 'binary' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (!raw.length) return;
        const maxCols = Math.max(...raw.map((r) => r.length));
        const columnDefs = Array.from({ length: maxCols }, (_, i) => ({
          field: getColLetter(i),
          headerName: getColLetter(i),
        }));
        const rows = raw.map((row) => {
          const obj = {};
          columnDefs.forEach((col, idx) => {
            obj[col.field] = row[idx] ?? '';
          });
          return obj;
        });
        importData(rows, columnDefs);
      };
      reader.readAsBinaryString(file);
    }
    e.target.value = '';
  };

  /* ── Save CSV ────────────────────────────────── */
  const saveCSV = () => {
    const { rowData } = getActiveSheetData();
    if (!rowData.length) return;
    const csv = Papa.unparse(rowData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, 'datasheet.csv');
  };

  /* ── Save XLSX ───────────────────────────────── */
  const saveXLSX = () => {
    const { rowData, name } = getActiveSheetData();
    if (!rowData.length) return;
    const ws = XLSX.utils.json_to_sheet(rowData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, name || 'Sheet1');
    XLSX.writeFile(wb, 'datasheet.xlsx');
  };

  return (
    <header style={{
      display: 'flex',
      alignItems: 'center',
      height: '46px',
      background: 'var(--ds-header-bg)',
      padding: '0 12px',
      flexShrink: 0,
      userSelect: 'none',
      boxShadow: '0 1px 4px rgba(0,0,0,0.18)',
    }}>
      {/* Brand */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginRight: '20px' }}>
        <Logo />
        <span style={{
          fontSize: '15px',
          fontWeight: 700,
          color: '#ffffff',
          letterSpacing: '-0.2px',
          fontFamily: "'Calibri', 'Inter', sans-serif",
        }}>
          DataSheet
        </span>
        <span style={{
          fontSize: '9px',
          fontWeight: 700,
          color: 'rgba(255,255,255,0.70)',
          background: 'rgba(255,255,255,0.15)',
          padding: '1px 5px',
          borderRadius: '3px',
          letterSpacing: '0.6px',
        }}>
          BETA
        </span>
      </div>

      {/* Nav menu */}
      <nav style={{ display: 'flex', alignItems: 'center', gap: '1px', flex: 1 }}>
        <button
          className="ds-btn-header-ghost"
          onClick={() => fileInputRef.current?.click()}
        >
          Open
        </button>
        <button
          className="ds-btn-header-ghost"
          onClick={newEmptySpreadsheet}
        >
          New
        </button>
        <button
          className="ds-btn-header-ghost"
          onClick={saveCSV}
        >
          Save CSV
        </button>
        <button
          className="ds-btn-header-ghost"
          onClick={saveXLSX}
        >
          Save Excel
        </button>
      </nav>

      {/* Right — version badge */}
      <div style={{
        fontSize: '10px',
        color: 'rgba(255,255,255,0.55)',
        padding: '2px 8px',
        borderRadius: '3px',
        border: '1px solid rgba(255,255,255,0.18)',
        background: 'rgba(255,255,255,0.08)',
      }}>
        Python-Powered
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
    </header>
  );
}
