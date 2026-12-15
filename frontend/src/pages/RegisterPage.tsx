import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BarChart3 } from 'lucide-react';
import { authApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { Button, Card, Input, Select } from '../components/ui/primitives';

const registerSchema = z.object({
  name: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  businessName: z.string().min(2, 'Enter your business name'),
  category: z.string().min(2, 'Select a category'),
  city: z.string().min(2, 'Enter your city'),
});

type RegisterForm = z.infer<typeof registerSchema>;

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { setAuth } = useAppStore();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { category: 'Electronics Retail' },
  });

  const onSubmit = async (values: RegisterForm) => {
    setServerError('');
    try {
      const res = await authApi.register(values);
      setAuth(res.token, res.user, res.merchant);
      navigate('/upload');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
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

      <Card className="w-full max-w-md p-6">
        <h1 className="text-lg font-semibold text-ink-primary">Create merchant workspace</h1>
        <p className="mt-1 text-xs text-ink-secondary">
          Register your business and import CSV transactions to analyze your payment mix.
        </p>

        {serverError && (
          <div className="mt-4 rounded-lg border border-[#f3c4c4] bg-status-errorSoft px-3 py-2 text-xs text-status-error">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-primary">Full Name</label>
            <Input placeholder="Aarav Mehta" {...register('name')} />
            {errors.name && <p className="mt-1 text-xs text-status-error">{errors.name.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-primary">Work Email</label>
            <Input type="email" placeholder="owner@store.in" {...register('email')} />
            {errors.email && (
              <p className="mt-1 text-xs text-status-error">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-primary">Password</label>
            <Input type="password" placeholder="Minimum 6 characters" {...register('password')} />
            {errors.password && (
              <p className="mt-1 text-xs text-status-error">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-primary">
              Business Name
            </label>
            <Input placeholder="Shree Ganesh Traders" {...register('businessName')} />
            {errors.businessName && (
              <p className="mt-1 text-xs text-status-error">{errors.businessName.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-primary">Category</label>
              <Select className="w-full" {...register('category')}>
                <option value="Electronics Retail">Electronics Retail</option>
                <option value="Grocery & Daily Needs">Grocery & Daily Needs</option>
                <option value="Food & Beverage">Food & Beverage</option>
                <option value="Fashion Retail">Fashion Retail</option>
                <option value="Healthcare & Pharmacy">Healthcare & Pharmacy</option>
                <option value="Services">Services</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-primary">City</label>
              <Input placeholder="Bengaluru" {...register('city')} />
              {errors.city && (
                <p className="mt-1 text-xs text-status-error">{errors.city.message}</p>
              )}
            </div>
          </div>

          <Button type="submit" className="mt-2 w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Creating workspace...' : 'Create Account'}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-ink-secondary">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-brand-blueDark hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
};
