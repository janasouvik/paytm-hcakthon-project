import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@clerk/react';
import { authApi, setAuthTokenGetter } from './services/api';
import { useAppStore } from './store/useAppStore';
import { ToastProvider } from './components/shared/Toast';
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
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SmartCheckoutPage } from './pages/SmartCheckoutPage';
import { CheckoutPaymentPage } from './pages/CheckoutPaymentPage';
import { CheckoutResultPage } from './pages/CheckoutResultPage';
import { RewardsPage } from './pages/RewardsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

const ClerkAuthBridge: React.FC = () => {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { user, setProfile, setAuthSyncError, clearProfile } = useAppStore();

  useEffect(() => {
    setAuthTokenGetter(() => getToken());
    return () => setAuthTokenGetter(null);
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn || !userId) {
      clearProfile();
      return;
    }

    if (user?.clerkUserId === userId) return;

    let cancelled = false;
    authApi
      .sync()
      .then((res) => {
        if (!cancelled) {
          setProfile(res.user, res.merchant);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAuthSyncError(
            err instanceof Error
              ? err.message
              : 'Unable to synchronize merchant profile with backend.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, userId, user?.clerkUserId, setProfile, setAuthSyncError, clearProfile]);

  return null;
};

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas text-xs text-ink-secondary">
        Loading workspace...
      </div>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const ROUTE_DOC_TITLES: Record<string, string> = {
  '/': 'pocket — Intelligent Payment Growth for Every Merchant',
  '/login': 'Sign In | pocket',
  '/register': 'Create Account | pocket',
  '/dashboard': 'Merchant Overview | pocket',
  '/payments': 'Payment Intelligence | pocket',
  '/transactions': 'Transaction History | pocket',
  '/checkout/payment': 'Customer Checkout | pocket',
  '/checkout/result': 'Payment Result | pocket',
  '/checkout': 'Smart Checkout | pocket',
  '/rewards': 'Paytm Loyalty & Rewards | pocket',
  '/advisor': 'AI Growth Advisor | pocket',
  '/leakage': 'Revenue Leakage | pocket',
  '/simulator': 'What-If Simulator | pocket',
  '/actions': 'Growth Actions | pocket',
  '/merchants': 'Merchant Segments | pocket',
  '/impact': 'Impact Tracker | pocket',
  '/upload': 'Data Upload | pocket',
  '/reports': 'Financial Reports | pocket',
  '/settings': 'Settings | pocket',
};

const DocumentTitleSync: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const matched = Object.keys(ROUTE_DOC_TITLES).find((p) =>
      p === '/' ? pathname === '/' : pathname.startsWith(p)
    );
    document.title =
      (matched && ROUTE_DOC_TITLES[matched]) ||
      'pocket — Intelligent Payment Growth for Every Merchant';
  }, [pathname]);
  return null;
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <DocumentTitleSync />
          <ClerkAuthBridge />
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login/*" element={<LoginPage />} />
          <Route path="/register/*" element={<RegisterPage />} />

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
            <Route path="/checkout" element={<SmartCheckoutPage />} />
            <Route path="/checkout/payment/:orderId" element={<CheckoutPaymentPage />} />
            <Route path="/checkout/result/:orderId" element={<CheckoutResultPage />} />
            <Route path="/rewards" element={<RewardsPage />} />
            <Route path="/upload" element={<DataUploadPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
