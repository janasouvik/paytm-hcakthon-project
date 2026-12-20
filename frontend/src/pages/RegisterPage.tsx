import React from 'react';
import { Link } from 'react-router-dom';
import { SignUp } from '@clerk/react';
import { BarChart3 } from 'lucide-react';

export const RegisterPage: React.FC = () => {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-canvas px-4 py-10">
      <Link to="/" className="mb-6 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-white">
          <BarChart3 className="h-5 w-5 text-brand-blue" />
        </div>
        <span className="text-lg font-bold tracking-tight text-navy-900">VyaparIQ</span>
      </Link>

      <SignUp
        routing="path"
        path="/register"
        signInUrl="/login"
        fallbackRedirectUrl="/dashboard"
      />
    </div>
  );
};
