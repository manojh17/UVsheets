import {
  createContext,
  useContext,
  useState,
  useRef,
  useCallback,
  useEffect,
} from 'react';

export const WorkbookContext = createContext(null);
export const useWorkbook = () => useContext(WorkbookContext);

/* ── ID helpers ──────────────────────────────── */
let _sid = 1;
const nextId = () => `s${_sid++}`;

const createSheet = (name) => ({
  id: nextId(),
  name: name ?? `Sheet${_sid - 1}`,
  rowData: [],
  columnDefs: [],
  cellStyles: {},   // { "rowIndex_colId": { bold, italic, underline, align, color, fill } }
});

const HISTORY_LIMIT = 60;

/* ── Snapshot helpers ────────────────────────── */
const snap = (sheets, activeSheetId) =>
  ({ sheets: JSON.parse(JSON.stringify(sheets)), activeSheetId });

/* ── Empty spreadsheet factory ───────────────── */
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const buildEmptyGrid = (cols = 26, rows = 100) => {
  const columnDefs = ALPHA.slice(0, cols).map((c) => ({
    field: c,
    headerName: c,
  }));
  const rowData = Array.from({ length: rows }, () => {
    const row = {};
    ALPHA.slice(0, cols).forEach((c) => { row[c] = ''; });
    return row;
  });
  return { columnDefs, rowData };
};

/* ════════════════════════════════════════════════
   Provider
   ════════════════════════════════════════════════ */
export function WorkbookProvider({ children }) {
  const initialSheet = createSheet('Sheet1');

  const [sheets, setSheets] = useState([initialSheet]);
  const [activeSheetId, setActiveSheetId] = useState(initialSheet.id);

  /* Theme is always light */
  const theme = 'light';

  /* Cell selection state */
  const [selectedCell, setSelectedCell] = useState(null);
  const [selectedRange, setSelectedRange] = useState(null);

  /* Live refs — always track latest selection for use inside callbacks */
  const selectedCellRef  = useRef(null);
  const selectedRangeRef = useRef(null);

  /* Keep refs in sync with state */
  useEffect(() => { selectedCellRef.current  = selectedCell;  }, [selectedCell]);
  useEffect(() => { selectedRangeRef.current = selectedRange; }, [selectedRange]);

  /* Evaluated formula cache */
  const [evaluatedCache, setEvaluatedCache] = useState({});

  /* Grid API ref */
  const gridApiRef = useRef(null);

  /* ── History (undo / redo) ─────────────────── */
  const histRef = useRef([]);
  const futRef  = useRef([]);
  const [histLen, setHistLen] = useState(0);
  const [futLen,  setFutLen]  = useState(0);

  /* keep refs always current */
  const sheetsRef   = useRef(sheets);
  const activeIdRef = useRef(activeSheetId);
  useEffect(() => { sheetsRef.current   = sheets;        }, [sheets]);
  useEffect(() => { activeIdRef.current = activeSheetId; }, [activeSheetId]);

  /* Always apply light theme */
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('theme-dark');
    root.classList.add('theme-light');
  }, []);

  const pushHistory = useCallback(() => {
    const entry = snap(sheetsRef.current, activeIdRef.current);
    histRef.current = [...histRef.current.slice(-(HISTORY_LIMIT - 1)), entry];
    futRef.current  = [];
    setHistLen(histRef.current.length);
    setFutLen(0);
  }, []);

  const undo = useCallback(() => {
    if (histRef.current.length === 0) return;
    const prev = histRef.current[histRef.current.length - 1];
    histRef.current = histRef.current.slice(0, -1);
    futRef.current  = [snap(sheetsRef.current, activeIdRef.current), ...futRef.current.slice(0, HISTORY_LIMIT - 1)];
    setSheets(prev.sheets);
    setActiveSheetId(prev.activeSheetId);
    setHistLen(histRef.current.length);
    setFutLen(futRef.current.length);
    setEvaluatedCache({});
  }, []);

  const redo = useCallback(() => {
    if (futRef.current.length === 0) return;
    const next = futRef.current[0];
    futRef.current  = futRef.current.slice(1);
    histRef.current = [...histRef.current.slice(-(HISTORY_LIMIT - 1)), snap(sheetsRef.current, activeIdRef.current)];
    setSheets(next.sheets);
    setActiveSheetId(next.activeSheetId);
    setHistLen(histRef.current.length);
    setFutLen(futRef.current.length);
    setEvaluatedCache({});
  }, []);

  /* ── Active sheet helper ───────────────────── */
  const activeSheet = sheets.find((s) => s.id === activeSheetId) || sheets[0];

  /* Mutate only the active sheet */
  const mutate = useCallback((updater) => {
    pushHistory();
    setSheets((prev) =>
      prev.map((s) => (s.id === activeIdRef.current ? { ...s, ...updater(s) } : s))
    );
  }, [pushHistory]);

  /* ── Build selection key list from current refs ── */
  const buildSelectionKeys = useCallback(() => {
    const keys      = [];
    const sRange    = selectedRangeRef.current;
    const sCell     = selectedCellRef.current;
    const sheet     = sheetsRef.current.find(s => s.id === activeIdRef.current);
    const colDefs   = sheet?.columnDefs ?? [];

    if (sRange && colDefs.length > 0) {
      const sCI = colDefs.findIndex(c => c.field === sRange.startCol);
      const eCI = colDefs.findIndex(c => c.field === sRange.endCol);
      if (sCI !== -1 && eCI !== -1) {
        const minR = Math.min(sRange.startRow, sRange.endRow);
        const maxR = Math.max(sRange.startRow, sRange.endRow);
        const minC = Math.min(sCI, eCI);
        const maxC = Math.max(sCI, eCI);
        for (let r = minR; r <= maxR; r++) {
          for (let ci = minC; ci <= maxC; ci++) {
            keys.push(`${r}_${colDefs[ci].field}`);
          }
        }
      }
    }
    if (keys.length === 0 && sCell) {
      keys.push(`${sCell.rowIndex}_${sCell.colId}`);
    }
    return keys;
  }, []);

  /* ── Toggle a boolean cell format (bold, italic, underline) ── */
  const toggleCellFormat = useCallback((formatKey) => {
    const keys = buildSelectionKeys();
    if (keys.length === 0) return;

    setSheets((prev) => {
      const sheet = prev.find(s => s.id === activeIdRef.current);
      if (!sheet) return prev;
      const cellStyles = { ...(sheet.cellStyles || {}) };
      // Determine new value: flip based on first selected cell's current value
      const firstVal = !!(cellStyles[keys[0]]?.[formatKey]);
      const newVal   = !firstVal;
      keys.forEach(k => {
        cellStyles[k] = { ...(cellStyles[k] || {}), [formatKey]: newVal };
      });
      return prev.map(s =>
        s.id === activeIdRef.current ? { ...s, cellStyles } : s
      );
    });
    setTimeout(() => gridApiRef.current?.refreshCells({ force: true }), 0);
  }, [buildSelectionKeys]);

  /* ── Set a cell format value (align, color, fill) ── */
  const setCellFormatValue = useCallback((formatKey, value) => {
    const keys = buildSelectionKeys();
    if (keys.length === 0) return;

    setSheets((prev) => {
      const sheet = prev.find(s => s.id === activeIdRef.current);
      if (!sheet) return prev;
      const cellStyles = { ...(sheet.cellStyles || {}) };
      keys.forEach(k => {
        cellStyles[k] = { ...(cellStyles[k] || {}), [formatKey]: value };
      });
      return prev.map(s =>
        s.id === activeIdRef.current ? { ...s, cellStyles } : s
      );
    });
    setTimeout(() => gridApiRef.current?.refreshCells({ force: true }), 0);
  }, [buildSelectionKeys]);

  /* ── Get active cell's current style ─────────── */
  const getActiveCellStyle = useCallback(() => {
    const sCell = selectedCellRef.current;
    if (!sCell) return {};
    const sheet = sheetsRef.current.find(s => s.id === activeIdRef.current);
    if (!sheet) return {};
    const key = `${sCell.rowIndex}_${sCell.colId}`;
    return sheet.cellStyles?.[key] || {};
  }, []);

  /* ── Fast Batch Sheet-level Evaluation ─────── */
  const reevaluateActiveSheet = useCallback(async () => {
    const dataToEval = activeSheet?.rowData;
    const colsToEval = activeSheet?.columnDefs?.map(c => c.field);
    if (!dataToEval || !colsToEval || dataToEval.length === 0 || colsToEval.length === 0) return;

    try {
      const response = await fetch('/api/evaluate-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: dataToEval, columns: colsToEval }),
      });
      if (response.ok) {
        const result = await response.json();
        const newCache = {};
        Object.entries(result.cache).forEach(([key, val]) => {
          newCache[`${activeSheetId}_${key}`] = val;
        });
        setEvaluatedCache(newCache);
        gridApiRef.current?.refreshCells({ force: true });
      }
    } catch (err) {
      console.error('Failed batch evaluation:', err);
    }
  }, [activeSheet, activeSheetId]);

  useEffect(() => {
    reevaluateActiveSheet();
  }, [activeSheetId, activeSheet?.rowData, reevaluateActiveSheet]);

  /* ── Sheet-level data import ───────────────── */
  const importData = useCallback((rowData, columnDefs) => {
    pushHistory();
    setSheets((prev) =>
      prev.map((s) =>
        s.id === activeIdRef.current ? { ...s, rowData, columnDefs } : s
      )
    );
  }, [pushHistory]);

  /* ── New empty spreadsheet ─────────────────── */
  const newEmptySpreadsheet = useCallback(() => {
    const { columnDefs, rowData } = buildEmptyGrid(26, 100);
    pushHistory();
    setSheets((prev) =>
      prev.map((s) =>
        s.id === activeIdRef.current ? { ...s, columnDefs, rowData } : s
      )
    );
  }, [pushHistory]);

  /* ── Row mutations ─────────────────────────── */
  const addRow = useCallback(() => {
    mutate((s) => {
      const emptyRow = {};
      s.columnDefs.forEach((c) => { emptyRow[c.field] = ''; });
      return { rowData: [...s.rowData, emptyRow] };
    });
  }, [mutate]);

  const deleteLastRow = useCallback(() => {
    mutate((s) => ({ rowData: s.rowData.slice(0, -1) }));
  }, [mutate]);

  const deleteSelectedRow = useCallback((rowIndex) => {
    mutate((s) => ({
      rowData: s.rowData.filter((_, i) => i !== rowIndex),
    }));
  }, [mutate]);

  /* ── Column mutations ──────────────────────── */
  const addColumn = useCallback((name) => {
    mutate((s) => {
      const colName = name || `Col${s.columnDefs.length + 1}`;
      return {
        columnDefs: [...s.columnDefs, { field: colName, headerName: colName }],
        rowData: s.rowData.map((r) => ({ ...r, [colName]: '' })),
      };
    });
  }, [mutate]);

  const deleteLastColumn = useCallback(() => {
    mutate((s) => {
      if (s.columnDefs.length === 0) return s;
      const last = s.columnDefs[s.columnDefs.length - 1];
      return {
        columnDefs: s.columnDefs.slice(0, -1),
        rowData: s.rowData.map(({ [last.field]: _removed, ...rest }) => rest),
      };
    });
  }, [mutate]);

  /* ── Cell value update ──────────────────────── */
  const updateCellValue = useCallback((rowIndex, field, value) => {
    mutate((s) => ({
      rowData: s.rowData.map((r, i) =>
        i === rowIndex ? { ...r, [field]: value } : r
      ),
    }));
  }, [mutate]);

  /* ── Sort ──────────────────────────────────── */
  const sortByColumn = useCallback((field, asc = true) => {
    mutate((s) => ({
      rowData: [...s.rowData].sort((a, b) => {
        const av = a[field] ?? '';
        const bv = b[field] ?? '';
        const an = Number(av), bn = Number(bv);
        if (!isNaN(an) && !isNaN(bn)) return asc ? an - bn : bn - an;
        return asc
          ? String(av).localeCompare(String(bv))
          : String(bv).localeCompare(String(av));
      }),
    }));
  }, [mutate]);

  /* ── Sheet management ──────────────────────── */
  const addSheet = useCallback(() => {
    const s = createSheet();
    setSheets((prev) => [...prev, s]);
    setActiveSheetId(s.id);
  }, []);

  const deleteSheet = useCallback((id) => {
    setSheets((prev) => {
      if (prev.length <= 1) return prev;
      const idx = prev.findIndex((s) => s.id === id);
      const next = prev.filter((s) => s.id !== id);
      if (id === activeIdRef.current) {
        setActiveSheetId(next[Math.max(0, idx - 1)].id);
      }
      return next;
    });
  }, []);

  const renameSheet = useCallback((id, name) => {
    setSheets((prev) => prev.map((s) => (s.id === id ? { ...s, name } : s)));
  }, []);

  /* ── Export helpers ────────────────────────── */
  const getActiveSheetData = useCallback(() => {
    return sheetsRef.current.find((s) => s.id === activeIdRef.current) || sheetsRef.current[0];
  }, []);

  /* ── Context value ─────────────────────────── */
  return (
    <WorkbookContext.Provider
      value={{
        sheets,
        activeSheet,
        activeSheetId,
        setActiveSheetId,
        theme,
        selectedCell,
        setSelectedCell,
        selectedRange,
        setSelectedRange,
        evaluatedCache,
        reevaluateActiveSheet,
        gridApiRef,
        // formatting
        toggleCellFormat,
        setCellFormatValue,
        getActiveCellStyle,
        // data
        importData,
        newEmptySpreadsheet,
        updateCellValue,
        getActiveSheetData,
        // rows
        addRow,
        deleteLastRow,
        deleteSelectedRow,
        // columns
        addColumn,
        deleteLastColumn,
        // sort
        sortByColumn,
        // sheets
        addSheet,
        deleteSheet,
        renameSheet,
        // history
        undo,
        redo,
        canUndo: histLen > 0,
        canRedo: futLen > 0,
      }}
    >
      {children}
    </WorkbookContext.Provider>
  );
}
