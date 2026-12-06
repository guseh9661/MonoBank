'use client';
import { createContext, useCallback, useContext, useRef, useState } from 'react';

interface ToastItem { id: number; text: string; emoji?: string; tone?: 'default' | 'error' }
const Ctx = createContext<(t: Omit<ToastItem, 'id'>) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-2), { ...t, id }]);
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 3200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex flex-col items-center gap-2 p-3 pt-[max(12px,env(safe-area-inset-top))]">
        {items.map((t) => (
          <div key={t.id}
            className={`anim-toast pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3.5 text-[15px] font-semibold shadow-[0_8px_24px_rgba(0,0,0,.12)] ${t.tone === 'error' ? 'bg-[#FFEEEE] text-red' : 'bg-ink/95 text-white'}`}
            style={{ animation: 'toastIn .35s cubic-bezier(.2,.9,.3,1.1) both' }}>
            {t.emoji && <span className="text-[20px]">{t.emoji}</span>}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
