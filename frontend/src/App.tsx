import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { DatasetProvider } from '@/context/DatasetContext';
import { AIAssistant } from '@/pages/AIAssistant';
import { Anomalies } from '@/pages/Anomalies';
import { Dashboard } from '@/pages/Dashboard';
import { DecisionSupport } from '@/pages/DecisionSupport';
import { NotFound } from '@/pages/NotFound';
import { Reports } from '@/pages/Reports';

export function App() {
  return (
    <ErrorBoundary fallbackTitle="Application encountered an unexpected error">
      <DatasetProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/anomalies" element={<Anomalies />} />
              <Route path="/decision-support" element={<DecisionSupport />} />
              <Route path="/assistant" element={<AIAssistant />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/index.html" element={<Navigate to="/" replace />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </DatasetProvider>
    </ErrorBoundary>
  );
}

export default App;
