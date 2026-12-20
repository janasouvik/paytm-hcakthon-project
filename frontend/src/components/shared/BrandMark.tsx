import React from 'react';
import { cn } from '../../utils/format';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
  subtitle?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 'sm',
  tone = 'light',
  subtitle = 'Merchant Intelligence',
}) => {
  const boxSize =
    size === 'lg' ? 'h-9 w-9 text-xl' : size === 'md' ? 'h-8 w-8 text-lg' : 'h-8 w-8 text-lg';
  const textSize = size === 'lg' ? 'text-lg' : size === 'md' ? 'text-base' : 'text-[15px]';

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={cn(
          'flex items-center justify-center rounded-xl font-bold leading-none select-none transition-colors',
          tone === 'light'
            ? 'bg-white text-[#002970]'
            : 'bg-gradient-to-br from-[#002970] via-[#007FC4] to-[#00BAF2] text-white',
          boxSize
        )}
        aria-hidden="true"
      >
        <span className="-mt-0.5 lowercase">p</span>
      </div>
      <div className="leading-tight">
        <span
          className={cn(
            'block font-bold tracking-tight',
            tone === 'light' ? 'text-white' : 'text-[#002970]',
            textSize
          )}
        >
          pocket
        </span>
        {subtitle && (
          <span
            className={cn(
              'block text-[10px] font-medium',
              tone === 'light' ? 'text-white/75' : 'text-[#718096]'
            )}
          >
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
};
