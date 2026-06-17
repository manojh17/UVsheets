import { useRef, useEffect } from 'react';
import { useWorkbook } from '../context/WorkbookContext';
import AppHeader  from '../components/AppHeader';
import Toolbar    from '../components/Toolbar';
import FormulaBar from '../components/FormulaBar';
import Spreadsheet from '../components/Spreadsheet';
import AnalyticsPanel from '../components/AnalyticsPanel';
import SheetTabs  from '../components/SheetTabs';
import StatusBar  from '../components/StatusBar';

export default function Home() {
  const { undo, redo } = useWorkbook();
  const fileInputRef = useRef(null);

  /* ── Global keyboard shortcuts ───────────────── */
  useEffect(() => {
    const handler = (e) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (!ctrl) return;
      if (e.key === 'z') { e.preventDefault(); undo(); }
      if (e.key === 'y') { e.preventDefault(); redo(); }
      if (e.key === 'Z' && e.shiftKey) { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo]);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: '100%',
      background: 'var(--ds-bg)',
      overflow: 'hidden',
    }}>
      {/* ── App Header (branding + file menu) ─────── */}
      <AppHeader />

      {/* ── Toolbar (edit actions) ────────────────── */}
      <Toolbar />

      {/* ── Formula Bar ──────────────────────────── */}
      <FormulaBar />

      {/* ── Main content area ────────────────────── */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
          <Spreadsheet onRequestOpenFile={() => fileInputRef.current?.click()} />
        </div>
        <AnalyticsPanel />
      </div>

      {/* ── Sheet Tabs ───────────────────────────── */}
      <SheetTabs />

      {/* ── Status Bar ───────────────────────────── */}
      <StatusBar />
    </div>
  );
}