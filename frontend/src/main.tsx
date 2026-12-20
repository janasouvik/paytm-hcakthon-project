import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { ClerkProvider } from '@clerk/react';
import App from './App';
import './index.css';

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

const ClerkProviderWithRouter: React.FC<{ publishableKey: string }> = ({ publishableKey }) => {
  const navigate = useNavigate();

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/login"
      signUpUrl="/register"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      afterSignOutUrl="/"
    >
      <App />
    </ClerkProvider>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {PUBLISHABLE_KEY ? (
      <BrowserRouter>
        <ClerkProviderWithRouter publishableKey={PUBLISHABLE_KEY} />
      </BrowserRouter>
    ) : (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas px-4">
        <div className="max-w-md rounded-xl border border-surface-border bg-white p-6 text-sm text-ink-primary shadow-sm">
          <h1 className="text-base font-semibold text-navy-900">Clerk Publishable Key Required</h1>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
            Set <code className="rounded bg-surface-subtle px-1 py-0.5">VITE_CLERK_PUBLISHABLE_KEY</code>{' '}
            in <code className="rounded bg-surface-subtle px-1 py-0.5">frontend/.env</code> and
            restart the dev server.
          </p>
        </div>
      </div>
    )}
  </React.StrictMode>
);
