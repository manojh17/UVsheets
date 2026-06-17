import { WorkbookProvider } from './context/WorkbookContext';
import Home from './pages/home';
import './index.css';

export default function App() {
  return (
    <WorkbookProvider>
      <Home />
    </WorkbookProvider>
  );
}