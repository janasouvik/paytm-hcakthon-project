import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, BarChart3 } from 'lucide-react';
import { authApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { Button, Card, Input, Modal } from '../components/ui/primitives';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { setAuth } = useAppStore();
  const [serverError, setServerError] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginForm) => {
    setServerError('');
    try {
      const res = await authApi.login(values);
      setAuth(res.token, res.user, res.merchant);
      navigate('/dashboard');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };

  const handleDemoLogin = async () => {
    setServerError('');
    setDemoLoading(true);
    try {
      const res = await authApi.demoLogin();
      setAuth(res.token, res.user, res.merchant);
      navigate('/dashboard');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    try {
      const res = await authApi.forgotPassword(forgotEmail);
      setForgotMessage(res.message);
    } catch (err) {
      setForgotMessage(err instanceof Error ? err.message : 'Unable to submit request');
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-canvas px-4 py-10">
      <Link to="/" className="mb-6 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-white">
          <BarChart3 className="h-5 w-5 text-brand-blue" />
        </div>
        <span className="text-lg font-bold tracking-tight text-navy-900">VyaparIQ</span>
      </Link>

      <div className="w-full max-w-md space-y-4">
        {/* Instant Demo Card for Hackathon Judges */}
        <Card className="border-[#b7e8f9] bg-brand-blueSoft p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-navy-900">Instant Judge / Demo Access</p>
              <p className="mt-0.5 text-xs text-[#065875]">
                Explore Aarav Electronics (Bengaluru) with 90 days of synthetic data.
              </p>
            </div>
            <Button size="sm" onClick={handleDemoLogin} disabled={demoLoading}>
              {demoLoading ? 'Entering...' : 'Demo Login'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>

        <Card className="p-6">
          <h1 className="text-lg font-semibold text-ink-primary">Sign in to your workspace</h1>
          <p className="mt-1 text-xs text-ink-secondary">
            Access your merchant payment mix, AI advisor, and impact tracker.
          </p>

          {serverError && (
            <div className="mt-4 rounded-lg border border-[#f3c4c4] bg-status-errorSoft px-3 py-2 text-xs text-status-error">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-primary">
                Work Email
              </label>
              <Input
                type="email"
                placeholder="demo@aaravelectronics.in"
                {...register('email')}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-status-error">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-ink-primary">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMessage('');
                    setForgotOpen(true);
                  }}
                  className="text-xs font-medium text-brand-blueDark hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <Input type="password" placeholder="••••••••" {...register('password')} />
              {errors.password && (
                <p className="mt-1 text-xs text-status-error">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-ink-secondary">
            New merchant?{' '}
            <Link to="/register" className="font-medium text-brand-blueDark hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>

      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Reset Password (Prototype)">
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          <p className="text-xs text-ink-secondary">
            Enter your registered email. In prototype mode, reset confirmation is simulated locally
            without sending external emails.
          </p>
          <Input
            type="email"
            required
            placeholder="merchant@business.in"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
          />
          {forgotMessage && (
            <p className="rounded-lg border border-[#bfe3d5] bg-status-successSoft p-2.5 text-xs text-status-success">
              {forgotMessage}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setForgotOpen(false)}>
              Close
            </Button>
            <Button type="submit" size="sm">
              Request Reset
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
