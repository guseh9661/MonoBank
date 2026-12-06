'use client';
import { useEffect } from 'react';

/** 전체 화면 오버레이 페이지 (뒤로가기 버튼 포함) */
export function Screen({ title, onBack, children, footer, right }: {
  title?: string; onBack?: () => void; children: React.ReactNode; footer?: React.ReactNode; right?: React.ReactNode;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white anim-slide-in">
      <header className="flex h-14 shrink-0 items-center px-2">
        {onBack && (
          <button onClick={onBack} className="press flex h-10 w-10 items-center justify-center rounded-full" aria-label="뒤로">
            <svg width="24" height="24" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#191F28" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
        <div className="flex-1 truncate px-2 text-[17px] font-semibold">{title}</div>
        {right}
      </header>
      <div className="flex-1 overflow-y-auto">{children}</div>
      {footer && <div className="shrink-0 px-5 pt-2 safe-bottom">{footer}</div>}
    </div>
  );
}

/** 아래에서 올라오는 시트 */
export function Sheet({ open, onClose, children, title }: {
  open: boolean; onClose: () => void; children: React.ReactNode; title?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/40 anim-fade-in" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-t-[28px] bg-white px-5 pt-3 safe-bottom anim-slide-up">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line" />
        {title && <div className="mb-4 text-[20px] font-bold">{title}</div>}
        {children}
      </div>
    </div>
  );
}

/** 가운데 확인창 */
export function Dialog({ open, title, body, confirmText = '확인', cancelText = '취소', onConfirm, onCancel, danger, loading }: {
  open: boolean; title: string; body?: React.ReactNode; confirmText?: string; cancelText?: string;
  onConfirm: () => void; onCancel: () => void; danger?: boolean; loading?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/40 anim-fade-in" onClick={onCancel} />
      <div className="relative w-full max-w-sm rounded-[24px] bg-white p-6 anim-pop">
        <div className="text-[20px] font-bold leading-snug">{title}</div>
        {body && <div className="mt-2 text-[15px] leading-relaxed text-ink-3">{body}</div>}
        <div className="mt-6 flex gap-2">
          <button onClick={onCancel} className="press h-12 flex-1 rounded-xl bg-bg font-semibold text-ink-3">{cancelText}</button>
          <button onClick={onConfirm} disabled={loading}
            className={`press h-12 flex-1 rounded-xl font-semibold text-white ${danger ? 'bg-red' : 'bg-blue'}`}>
            {loading ? '…' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
