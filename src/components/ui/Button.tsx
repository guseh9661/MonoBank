'use client';
import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'gray' | 'danger' | 'ghost' | 'dark';
type Size = 'lg' | 'md' | 'sm';

const V: Record<Variant, string> = {
  primary: 'bg-blue text-white active:bg-blue-dark disabled:bg-[#C9DFFC]',
  secondary: 'bg-blue-soft text-blue-dark disabled:opacity-50',
  gray: 'bg-bg text-ink-3 disabled:opacity-50',
  danger: 'bg-[#FFEEEE] text-red disabled:opacity-50',
  ghost: 'bg-transparent text-ink-3',
  dark: 'bg-ink text-white disabled:opacity-40',
};
const S: Record<Size, string> = {
  lg: 'h-14 rounded-2xl text-[17px] px-5',
  md: 'h-12 rounded-xl text-[15px] px-4',
  sm: 'h-9 rounded-lg text-[14px] px-3',
};

export function Button({
  variant = 'primary', size = 'lg', full, loading, className = '', children, disabled, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; full?: boolean; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={`press inline-flex items-center justify-center gap-2 font-semibold ${V[variant]} ${S[size]} ${full ? 'w-full' : ''} ${className}`}
    >
      {loading ? <Spinner light={variant === 'primary' || variant === 'dark'} /> : children}
    </button>
  );
}

export function Spinner({ light, size = 20 }: { light?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin">
      <circle cx="12" cy="12" r="9" fill="none" stroke={light ? 'rgba(255,255,255,.35)' : '#E5E8EB'} strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke={light ? '#fff' : '#3182F6'} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
