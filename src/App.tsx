import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAppStore } from '@/store/useAppStore';
import { AppShell } from '@/components/layout/AppShell';
import { ToastContainer } from '@/components/ui/ToastContainer';
import { DashboardPage } from '@/pages/DashboardPage';
import { LineagePage } from '@/pages/LineagePage';
import { ReceivingPage } from '@/pages/ReceivingPage';
import { GradingPage } from '@/pages/GradingPage';
import { ProcessingPage } from '@/pages/ProcessingPage';
import { QualityPage } from '@/pages/QualityPage';
import { DispatchPage } from '@/pages/DispatchPage';
import { AccountsPage } from '@/pages/AccountsPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { AssistantPage } from '@/pages/AssistantPage';
import { CommunicationsPage } from '@/pages/CommunicationsPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function App() {
  const theme = useAppStore((s) => s.data.settings.theme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/lineage" element={<LineagePage />} />
          <Route path="/receiving" element={<ReceivingPage />} />
          <Route path="/grading" element={<GradingPage />} />
          <Route path="/processing" element={<ProcessingPage />} />
          <Route path="/quality" element={<QualityPage />} />
          <Route path="/dispatch" element={<DispatchPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/communications" element={<CommunicationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <ToastContainer />
    </BrowserRouter>
  );
}

export default App;
