import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Show, SignInButton, SignUpButton, UserButton, useAuth } from '@clerk/react';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { authApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { BrandMark } from '../components/shared/BrandMark';
import { Badge, Button, Card } from '../components/ui/primitives';
import { PaytmMatrixBackground } from '../components/background/PaytmMatrixBackground';

const CAPABILITIES = [
  {
    step: '01',
    title: 'Multi-Channel Payment Ledger',
    detail:
      'Consolidates UPI, Dynamic QR, Debit Card, Credit Card, Wallets, and POS volume, acceptance rates, refunds, and configurable MDR assumptions.',
  },
  {
    step: '02',
    title: 'Deterministic Leakage Detection',
    detail:
      'Isolates repeated customer failures, time-window gateway timeouts, and single-rail dependency—separating observed ledger facts from hypotheses.',
  },
  {
    step: '03',
    title: 'Grounded AI Payment Advisor',
    detail:
      'Answers merchant questions via Sarvam AI / Gemini backed strictly by verified MongoDB aggregations, with zero fabricated financial figures.',
  },
  {
    step: '04',
    title: 'What-If Payment Mix Simulator',
    detail:
      'Models shifting card volume to UPI/QR or improving POS acceptance and projects net proceeds and MDR cost deltas mathematically.',
  },
  {
    step: '05',
    title: 'Human-Approved Growth Actions',
    detail:
      'Requires explicit merchant review before scheduling or running simulated rollouts—never modifying live payment flows without approval.',
  },
  {
    step: '06',
    title: 'Before-and-After Impact Tracker',
    detail:
      'Tracks simulated post-action acceptance lift and MDR savings against baseline windows alongside merchant cohort segmentation.',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { isSignedIn } = useAuth();
  const { setProfile } = useAppStore();
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState('');

  const handleExploreSample = async () => {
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
    <div className="pocket-gradient-canvas min-h-screen text-[#172B4D]">
      <PaytmMatrixBackground />
      <header className="relative z-20 bg-transparent">
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between px-4 sm:px-6 lg:px-10">
          <BrandMark size="md" tone="light" subtitle="Merchant Intelligence" />
          <div className="flex items-center gap-2.5">
            <Show when="signed-in">
              <Link to="/dashboard">
                <Button variant="pillWhite" size="sm">
                  Open Dashboard
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
              <UserButton />
            </Show>
            <Show when="signed-out">
              <SignInButton mode="redirect" forceRedirectUrl="/dashboard">
                <button
                  type="button"
                  className="rounded-full px-3.5 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/15 hover:text-white"
                >
                  Sign in
                </button>
              </SignInButton>
              <SignUpButton mode="redirect" forceRedirectUrl="/dashboard">
                <Button variant="pillWhite" size="sm">
                  Get Started
                </Button>
              </SignUpButton>
            </Show>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-[1380px] px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-white/80">
              Merchant payment intelligence and business growth
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-[44px] sm:leading-[1.14]">
              Intelligent Payment Growth for Every Merchant.
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/85">
              Track payment acceptance across UPI, QR, Cards, Wallets, and POS, isolate revenue
              leakage, simulate MDR-smart payment mixes, and measure every approved action.
            </p>

            {error && (
              <p className="mt-4 rounded-[14px] bg-white px-4 py-2.5 text-xs font-medium text-[#DC4545]">
                {error}
              </p>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Show when="signed-in">
                <Button
                  variant="pillWhite"
                  size="lg"
                  onClick={() => void handleExploreSample()}
                  disabled={demoLoading}
                >
                  {demoLoading ? 'Preparing Workspace...' : 'Open Merchant Dashboard'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Show>
              <Show when="signed-out">
                <Link to="/register">
                  <Button variant="pillWhite" size="lg">
                    Create Merchant Account
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link to="/login">
                  <button
                    type="button"
                    className="h-11 rounded-full border border-white/30 bg-white/15 px-5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                  >
                    Sign in
                  </button>
                </Link>
              </Show>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                90-day synthetic merchant dataset included
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                Deterministic ledger math + Sarvam AI grounding
              </span>
            </div>
          </div>

          {/* Translucent Warm-White Floating Balance Summary Panel */}
          <div className="lg:col-span-5">
            <div className="rounded-[24px] border border-white/30 bg-white/15 p-6 text-white backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-white/85">Merchant Payment Volume</span>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  Sample Preview
                </span>
              </div>
              <p className="mt-3 tabular-nums text-3xl font-semibold tracking-tight sm:text-4xl">
                ₹34,80,420
              </p>
              <p className="mt-1.5 text-xs text-white/85">
                <span className="font-semibold text-white">+2.46%</span> vs prior 30-day window ·
                Aarav Electronics
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/20 pt-4 text-xs">
                <div>
                  <span className="text-white/75">Payment Success Rate</span>
                  <p className="mt-0.5 tabular-nums text-base font-semibold">91.4%</p>
                </div>
                <div>
                  <span className="text-white/75">Est. MDR Cost (Assumed)</span>
                  <p className="mt-0.5 tabular-nums text-base font-semibold">₹41,280</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* White Floating Capability Grid */}
        <section className="mt-12 rounded-[24px] bg-white p-6 shadow-card sm:p-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-[#E5EDF3] pb-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#007FC4]">
                Closed-Loop Intelligence
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#002970]">
                Built for Indian merchant payment operations
              </h2>
            </div>
            <Badge variant="neutral">Synthetic demo data &amp; configurable MDR</Badge>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item) => (
              <Card key={item.step} className="rounded-[18px] border-[#E5EDF3] bg-[#F2FAFD] p-5 shadow-none">
                <span className="font-mono text-xs font-semibold text-[#007FC4]">{item.step}</span>
                <h3 className="mt-2 text-sm font-semibold text-[#002970]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#718096]">{item.detail}</p>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/20 bg-black/10 py-5 text-white/85">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 text-xs sm:px-6 lg:px-10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-white" aria-hidden="true" />
            <span>pocket · Synthetic demo data &amp; configurable MDR assumptions only.</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-white">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-white">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
