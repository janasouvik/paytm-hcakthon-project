import React from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/format';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={cn(
      'rounded-[10px] border border-surface-border bg-surface-card p-5 shadow-card',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export const CardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, className }) => (
  <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-2', className)}>
    <div>
      <h3 className="text-[15px] font-semibold text-ink-primary">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-ink-secondary">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}) => {
  const variants = {
    primary: 'bg-navy-900 text-white hover:bg-navy-800 border border-transparent',
    secondary:
      'bg-white text-ink-primary border border-surface-border hover:bg-surface-subtle',
    accent:
      'bg-brand-blueDark text-white hover:bg-[#007196] border border-transparent',
    danger: 'bg-status-error text-white hover:bg-[#b83b3b] border border-transparent',
    ghost: 'bg-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
  };

  const sizes = {
    sm: 'h-8 px-3 text-xs rounded-md',
    md: 'h-9 px-4 text-sm rounded-lg',
    lg: 'h-11 px-5 text-sm rounded-lg',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export const Badge: React.FC<{
  variant?: 'neutral' | 'success' | 'warning' | 'error' | 'info';
  children: React.ReactNode;
  className?: string;
}> = ({ variant = 'neutral', children, className }) => {
  const styles = {
    neutral: 'bg-surface-subtle text-ink-secondary border-surface-border',
    success: 'bg-status-successSoft text-status-success border-[#bfe3d5]',
    warning: 'bg-status-warningSoft text-[#9c6411] border-[#f4d8a8]',
    error: 'bg-status-errorSoft text-status-error border-[#f3c4c4]',
    info: 'bg-brand-blueSoft text-[#065875] border-[#b7e8f9]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
};

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className,
  ...props
}) => (
  <input
    className={cn(
      'h-9 w-full rounded-lg border border-surface-border bg-white px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20 disabled:bg-surface-subtle',
      className
    )}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className,
  children,
  ...props
}) => (
  <select
    className={cn(
      'h-9 rounded-lg border border-surface-border bg-white px-3 text-sm text-ink-primary focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/20',
      className
    )}
    {...props}
  >
    {children}
  </select>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-lg bg-[#E9EEF4]', className)} />
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg rounded-xl border border-surface-border bg-white p-6 shadow-elevated">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink-primary">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-ink-secondary hover:bg-surface-subtle"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-navy-900/40"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="h-full w-full max-w-md overflow-y-auto border-l border-surface-border bg-white p-6 shadow-elevated">
        <div className="mb-5 flex items-center justify-between border-b border-surface-border pb-3">
          <h3 className="text-base font-semibold text-ink-primary">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-lg p-1 text-ink-secondary hover:bg-surface-subtle"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
