import React, { useEffect, useId, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../../utils/format';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={cn(
      'rounded-[22px] border border-[#E5EDF3] bg-white p-6 text-[#172B4D] shadow-card',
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
  <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', className)}>
    <div className="min-w-0">
      <h2 className="text-[16px] font-semibold tracking-tight text-[#002970]">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-[#718096]">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const ChartContainer: React.FC<{
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, badge, action, footer, className, children }) => (
  <Card className={cn('flex flex-col', className)}>
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[16px] font-semibold tracking-tight text-[#002970]">{title}</h2>
          {badge}
        </div>
        {subtitle && <p className="mt-0.5 text-xs text-[#718096]">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    <div className="flex-1">{children}</div>
    {footer && (
      <div className="mt-4 border-t border-[#E5EDF3] pt-3 text-xs text-[#718096]">{footer}</div>
    )}
  </Card>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost' | 'pillWhite';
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
    primary: 'bg-[#00BAF2] text-[#002970] hover:bg-[#19C4F7] border border-transparent font-semibold',
    secondary:
      'bg-white text-[#172B4D] border border-[#E5EDF3] hover:bg-[#F2FAFD]',
    accent:
      'bg-[#002970] text-white hover:bg-[#172B75] border border-transparent',
    danger: 'bg-[#DC4545] text-white hover:bg-[#C23434] border border-transparent',
    ghost: 'bg-transparent text-[#718096] hover:bg-[#F2FAFD] hover:text-[#172B4D]',
    pillWhite:
      'bg-white text-[#002970] hover:bg-[#E6F8FE] border border-white/60 shadow-card font-semibold',
  };

  const sizes = {
    sm: 'h-8 px-3.5 text-xs rounded-full',
    md: 'h-9 px-4 text-xs sm:text-sm rounded-full',
    lg: 'h-11 px-5 text-sm rounded-full',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00BAF2] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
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
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ variant = 'neutral', dot = false, children, className }) => {
  const styles = {
    neutral: 'bg-[#F2FAFD] text-[#718096] border-[#E5EDF3]',
    success: 'bg-[#E8F5EF] text-[#16845B] border-[#BFE3D5]',
    warning: 'bg-[#E6F8FE] text-[#172B75] border-[#B8E6FA]',
    error: 'bg-[#FDECEC] text-[#DC4545] border-[#F5C4C4]',
    info: 'bg-[#E6F8FE] text-[#002970] border-[#B8E6FA]',
  };
  const dotColors = {
    neutral: 'bg-[#718096]',
    success: 'bg-[#16845B]',
    warning: 'bg-[#007FC4]',
    error: 'bg-[#DC4545]',
    info: 'bg-[#00BAF2]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
        styles[variant],
        className
      )}
    >
      {dot && (
        <span className={cn('h-1.5 w-1.5 rounded-full', dotColors[variant])} aria-hidden="true" />
      )}
      {children}
    </span>
  );
};

export const StatusIndicator: React.FC<{
  status: string;
  tone?: 'neutral' | 'success' | 'warning' | 'error' | 'info';
}> = ({ status, tone = 'neutral' }) => (
  <Badge variant={tone} dot>
    {status}
  </Badge>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className,
  ...props
}) => (
  <input
    className={cn(
      'h-9 w-full rounded-[11px] border border-[#E5EDF3] bg-white px-3 text-sm text-[#172B4D] placeholder:text-[#718096] transition-colors focus:border-[#00BAF2] focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20 disabled:bg-[#F2FAFD]',
      className
    )}
    {...props}
  />
);

export const SearchInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className,
  ...props
}) => (
  <div className={cn('relative', className)}>
    <Search
      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#718096]"
      aria-hidden="true"
    />
    <Input className="pl-8 text-xs" {...props} />
  </div>
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className,
  children,
  ...props
}) => (
  <select
    className={cn(
      'h-9 rounded-[11px] border border-[#E5EDF3] bg-white px-3 text-sm text-[#172B4D] transition-colors focus:border-[#00BAF2] focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20',
      className
    )}
    {...props}
  >
    {children}
  </select>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-[20px] bg-white/80', className)} />
);

function handleDialogLightDismiss(
  dialog: HTMLDialogElement,
  e: React.PointerEvent<HTMLDialogElement>,
  pressedOutsideRef: React.MutableRefObject<boolean>,
  onClose: () => void,
  phase: 'down' | 'up'
) {
  const rect = dialog.getBoundingClientRect();
  const isOutside =
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom;
  if (phase === 'down') {
    pressedOutsideRef.current = isOutside;
  } else if (pressedOutsideRef.current && isOutside) {
    pressedOutsideRef.current = false;
    onClose();
  }
}

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
}> = ({ open, onClose, title, children, className }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        if (dialogRef.current) {
          handleDialogLightDismiss(dialogRef.current, e, pressedOutsideRef, onClose, 'down');
        }
      }}
      onPointerUp={(e) => {
        if (dialogRef.current) {
          handleDialogLightDismiss(dialogRef.current, e, pressedOutsideRef, onClose, 'up');
        }
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className={cn(
        'm-auto w-full max-w-lg rounded-[22px] border border-[#E5EDF3] bg-white p-6 text-[#172B4D] shadow-elevated',
        className
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 id={titleId} className="text-base font-semibold text-[#002970]">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="rounded-full p-1.5 text-[#718096] hover:bg-[#F2FAFD] hover:text-[#172B4D]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {children}
    </dialog>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  confirmVariant?: 'primary' | 'accent' | 'danger';
  loading?: boolean;
}> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  loading = false,
}) => (
  <Modal open={open} onClose={onClose} title={title}>
    <p className="text-xs leading-relaxed text-[#718096]">{description}</p>
    <div className="mt-5 flex justify-end gap-2">
      <Button type="button" variant="secondary" size="sm" onClick={onClose} autoFocus>
        Cancel
      </Button>
      <Button
        type="button"
        variant={confirmVariant}
        size="sm"
        onClick={onConfirm}
        disabled={loading}
      >
        {loading ? 'Processing...' : confirmLabel}
      </Button>
    </div>
  </Modal>
);

export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        if (dialogRef.current) {
          handleDialogLightDismiss(dialogRef.current, e, pressedOutsideRef, onClose, 'down');
        }
      }}
      onPointerUp={(e) => {
        if (dialogRef.current) {
          handleDialogLightDismiss(dialogRef.current, e, pressedOutsideRef, onClose, 'up');
        }
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="ml-auto mr-0 my-0 h-dvh max-h-dvh w-full max-w-md overflow-y-auto rounded-l-[22px] border-l border-[#E5EDF3] bg-white p-6 text-[#172B4D] shadow-elevated"
    >
      <div className="mb-5 flex items-center justify-between border-b border-[#E5EDF3] pb-3">
        <h1 id={titleId} className="text-base font-semibold text-[#002970]">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close drawer"
          className="rounded-full p-1.5 text-[#718096] hover:bg-[#F2FAFD] hover:text-[#172B4D]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {children}
    </dialog>
  );
};
