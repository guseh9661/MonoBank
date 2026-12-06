'use client';
import Link from 'next/link';
import { Spinner } from './Button';

export function FullLoading({ text = '불러오는 중' }: { text?: string }) {
  return (
    <div className="flex h-dvh overflow-hidden flex-col items-center justify-center gap-4 text-sub">
      <Spinner size={32} />
      <div className="text-[15px] font-medium">{text}</div>
    </div>
  );
}

export function FullMessage({ emoji, title, body, action }: { emoji: string; title: string; body?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mx-auto flex h-dvh overflow-hidden max-w-md flex-col items-center justify-center px-8 text-center">
      <div className="text-[56px] anim-pop">{emoji}</div>
      <div className="mt-4 text-[22px] font-bold">{title}</div>
      {body && <div className="mt-2 text-[15px] leading-relaxed text-ink-3">{body}</div>}
      <div className="mt-8 w-full">{action ?? <Link href="/" className="press block h-14 rounded-2xl bg-bg leading-[56px] font-semibold text-ink-3">처음으로</Link>}</div>
    </div>
  );
}
