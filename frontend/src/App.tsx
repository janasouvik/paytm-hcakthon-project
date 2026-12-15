import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAppStore } from './store/useAppStore';
import { DashboardShell } from './layouts/DashboardShell';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { PaymentIntelligencePage } from './pages/PaymentIntelligencePage';
import { AiAdvisorPage } from './pages/AiAdvisorPage';
import { RevenueLeakagePage } from './pages/RevenueLeakagePage';
import { SimulatorPage } from './pages/SimulatorPage';
import { GrowthActionsPage } from './pages/GrowthActionsPage';
import { MerchantSegmentationPage } from './pages/MerchantSegmentationPage';
import { ImpactTrackerPage } from './pages/ImpactTrackerPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { DataUploadPage } from './pages/DataUploadPage';
import { SettingsPage } from './pages/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const token = useAppStore((s) => s.token);
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            element={
              <ProtectedRoute>
                <DashboardShell />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/payments" element={<PaymentIntelligencePage />} />
            <Route path="/advisor" element={<AiAdvisorPage />} />
            <Route path="/leakage" element={<RevenueLeakagePage />} />
            <Route path="/simulator" element={<SimulatorPage />} />
            <Route path="/actions" element={<GrowthActionsPage />} />
            <Route path="/merchants" element={<MerchantSegmentationPage />} />
            <Route path="/impact" element={<ImpactTrackerPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/upload" element={<DataUploadPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
