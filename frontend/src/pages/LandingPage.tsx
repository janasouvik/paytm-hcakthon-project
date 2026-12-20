import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Show, SignInButton, SignUpButton, UserButton, useAuth } from '@clerk/react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { authApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { Badge, Button, Card } from '../components/ui/primitives';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { isSignedIn } = useAuth();
  const { setProfile } = useAppStore();
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLaunchDemo = async () => {
    setError('');
    if (!isSignedIn) {
      navigate('/register');
      return;
    }
    setDemoLoading(true);
    try {
      const res = await authApi.loadDemoData();
      setProfile(res.user, res.merchant);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample data right now.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary">
      {/* Top Navbar */}
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white">
              <BarChart3 className="h-4 w-4 text-brand-blue" />
            </div>
            <span className="text-base font-bold tracking-tight text-navy-900">VyaparIQ</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Show when="signed-in">
              <Link to="/dashboard">
                <Button variant="primary" size="sm">
                  Open Workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
              <UserButton />
            </Show>
            <Show when="signed-out">
              <SignInButton mode="redirect" forceRedirectUrl="/dashboard">
                <Button variant="secondary" size="sm">
                  Sign in
                </Button>
              </SignInButton>
              <SignUpButton mode="redirect" forceRedirectUrl="/dashboard">
                <Button variant="primary" size="sm">
                  Sign up
                </Button>
              </SignUpButton>
            </Show>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-surface-border bg-white py-14 sm:py-20">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Badge variant="info" className="mb-4">
              Paytm Build for India · Payments: Win Acceptance & Engagement
            </Badge>
            <h1 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
              Your Business. Your Numbers. Your Next Move.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-ink-secondary">
              VyaparIQ is an AI payment growth partner for Indian merchants. Understand payment
              acceptance across UPI, QR, Cards, Wallets, and POS, isolate revenue leakage, simulate
              MDR-smart payment mixes, and measure every approved action.
            </p>
            {error && (
              <p className="mt-3 rounded-lg border border-[#f3c4c4] bg-status-errorSoft px-3 py-2 text-xs text-status-error">
                {error}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={handleLaunchDemo} disabled={demoLoading}>
                {demoLoading ? 'Starting Aarav Electronics Demo...' : 'Launch Demo: Aarav Electronics'}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Link to="/register">
                <Button variant="secondary" size="lg">
                  Create Merchant Account
                </Button>
              </Link>
            </div>
            <p className="mt-3 text-xs text-ink-secondary">
              Instant sandbox access with 520+ synthetic transactions across 90 days. No external
              API key required.
            </p>
          </div>

          {/* Crisp Structured Dashboard Preview */}
          <div className="lg:col-span-6">
            <Card className="border-surface-border bg-surface-canvas p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between border-b border-surface-border pb-2.5">
                <div>
                  <p className="text-xs font-semibold text-ink-primary">
                    Aarav Electronics · Bengaluru
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    Sample Prototype Overview (30-Day Synthetic Snapshot)
                  </p>
                </div>
                <Badge variant="warning">Demo Preview</Badge>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-surface-border bg-white p-3">
                  <span className="text-[11px] text-ink-secondary">Payment Success Rate</span>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="tabular-nums text-lg font-bold text-ink-primary">91.4%</span>
                    <span className="text-[11px] font-medium text-status-error">-2.4 pts</span>
                  </div>
                </div>
                <div className="rounded-lg border border-surface-border bg-white p-3">
                  <span className="text-[11px] text-ink-secondary">Net Merchant Proceeds</span>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="tabular-nums text-lg font-bold text-ink-primary">₹34.8L</span>
                    <span className="text-[11px] font-medium text-status-success">After MDR</span>
                  </div>
                </div>
              </div>
              <div className="mt-3 rounded-lg border border-surface-border bg-white p-3.5">
                <div className="flex items-center justify-between text-xs font-medium text-ink-primary">
                  <span>Detected Channel Issue · Credit Cards</span>
                  <Badge variant="error">23% Failure Spike</Badge>
                </div>
                <p className="mt-1.5 text-xs text-ink-secondary">
                  3DS timeouts on evening high-ticket electronics orders. Recommended: Enable
                  one-tap UPI Intent fallback & shift 15% mix to Dynamic QR.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Closed-Loop Architecture Strip */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="mb-8">
          <h2 className="text-xl font-semibold text-navy-900">
            Closed-Loop Payment Growth Architecture
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Every insight flows from verified transaction math to human-approved execution and
            before-and-after impact verification.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: CreditCard,
              title: '1. Multi-Channel Intelligence',
              desc: 'Track gross value, failure rates, configurable MDR assumptions, refunds, and net proceeds across UPI, QR, Cards, Wallets, and POS.',
            },
            {
              icon: AlertOctagon,
              title: '2. Deterministic Leakage Radar',
              desc: 'Isolate repeated customer failures, evening gateway timeouts, and single-rail dependency—separating observed facts from suspected causes.',
            },
            {
              icon: Bot,
              title: '3. Grounded AI Growth Advisor',
              desc: 'Ask natural-language questions backed strictly by MongoDB aggregations. Zero fabricated financial numbers.',
            },
            {
              icon: Sliders,
              title: '4. What-If Mix Simulator',
              desc: 'Model shifting card share to UPI/QR or improving POS acceptance and see net proceeds and MDR cost deltas in real time.',
            },
            {
              icon: CheckCircle2,
              title: '5. Human-Approved Actions',
              desc: 'Review, approve, schedule, or run simulated merchant workflows—never executing unapproved or hidden changes.',
            },
            {
              icon: Activity,
              title: '6. Before-and-After Impact Tracker',
              desc: 'Measure simulated post-action acceptance lift and MDR savings against verified baseline periods.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="p-5">
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-brand-blueSoft text-navy-900">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-ink-primary">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{item.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-surface-border bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-ink-secondary sm:px-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-status-success" />
            <span>
              VyaparIQ Prototype · Synthetic demo data & configurable MDR assumptions only.
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-ink-primary">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-ink-primary">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
