import React from 'react';
import { Link } from 'react-router-dom';
import { SignIn } from '@clerk/react';
import { ShieldCheck } from 'lucide-react';
import { BrandMark } from '../components/shared/BrandMark';
import { PaytmMatrixBackground } from '../components/background/PaytmMatrixBackground';

export const LoginPage: React.FC = () => {
  return (
    <div className="pocket-gradient-canvas flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <PaytmMatrixBackground />
      <div className="relative z-10 flex flex-col items-center">
        <Link to="/" className="mb-6">
          <BrandMark size="lg" tone="light" subtitle="Merchant Intelligence" />
        </Link>

        <SignIn
          routing="path"
          path="/login"
          signUpUrl="/register"
          fallbackRedirectUrl="/dashboard"
          appearance={{
            variables: {
              colorPrimary: '#002970',
              colorBackground: '#FFFFFF',
              borderRadius: '1.25rem',
              fontFamily: 'Manrope, Inter, sans-serif',
            },
          }}
        />

        <p className="mt-5 inline-flex items-center gap-1.5 text-[11px] text-white/85">
          <ShieldCheck className="h-3.5 w-3.5 text-white" aria-hidden="true" />
          Authenticated workspace · Load synthetic demo data anytime from your dashboard
        </p>
      </div>
    </div>
  );
};
