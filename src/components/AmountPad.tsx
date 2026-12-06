'use client';

import { useState } from 'react';
import { formatGame, formatWon, toWon, type Unit } from '@/lib/money';

function trimNum(v: number): string {
  const r = Math.round(v * 1000) / 1000;
  return String(r);
}

/**
 * 게임 단위(K/M)로 입력하고, 위에는 원화로 크게 + 게임 단위로 작게 보여 주는 금액 입력기.
 * +1/+10/+100 으로 숫자를 만들고 K 또는 M 을 눌러 단위를 정한다.
 */
export function AmountPad({
  title, hint, maxWon, confirmText = '다음', onConfirm, loading, initialWon,
}: {
  title: React.ReactNode;
  hint?: React.ReactNode;
  maxWon?: number;
  confirmText?: string;
  onConfirm: (won: number) => void;
  loading?: boolean;
  initialWon?: number;
}) {
  const init = (() => {
    if (!initialWon) return { num: '', unit: null as Unit | null };
    if (initialWon >= 1_000_000) return { num: trimNum(initialWon / 1_000_000), unit: 'M' as Unit };
    return { num: trimNum(initialWon / 1_000), unit: 'K' as Unit };
  })();
  const [num, setNum] = useState(init.num);
  const [unit, setUnit] = useState<Unit | null>(init.unit);

  const won = unit && num ? toWon(num, unit) : 0;
  const over = maxWon !== undefined && won > maxWon;
  const valid = won > 0 && !over;

  const press = (k: string) => {
    if (navigator.vibrate) navigator.vibrate(8);
    if (k === '⌫') return setNum((n) => n.slice(0, -1));
    if (k === '.') return setNum((n) => (n.includes('.') ? n : (n || '0') + '.'));
    setNum((n) => {
      if (n.includes('.') && n.split('.')[1].length >= 3) return n;
      if (n === '0') return k;
      if (n.replace('.', '').length >= 7) return n;
      return n + k;
    });
  };
  const add = (v: number) => {
    if (navigator.vibrate) navigator.vibrate(8);
    setNum((n) => {
      const next = (parseFloat(n || '0') || 0) + v;
      return next > 9_999_999 ? n : trimNum(next);
    });
  };
  const reset = () => { setNum(''); setUnit(null); };
  const pickUnit = (u: Unit) => { if (num && parseFloat(num) > 0) setUnit(u); };

  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pt-2">
        <div className="text-[22px] font-bold leading-snug">{title}</div>
        {hint && <div className="mt-1 text-[15px] text-sub">{hint}</div>}
      </div>

      {/* 금액 표시 */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-4 text-center min-h-[150px]">
        {!num ? (
          <div className="text-[30px] font-bold text-[#D1D6DB]">금액을 입력하세요</div>
        ) : unit ? (
          <>
            <div key={won} className={`tnum text-[40px] font-bold leading-tight ${over ? 'text-red anim-shake' : 'text-ink anim-pulse'}`}>
              {formatWon(won)}
            </div>
            <div className="tnum mt-1 text-[18px] font-semibold text-sub">{formatGame(won)}</div>
          </>
        ) : (
          <>
            <div className="tnum text-[40px] font-bold leading-tight text-ink-3 caret">{num}</div>
            <div className="mt-1 text-[16px] font-semibold text-blue">K 또는 M을 눌러 단위를 정하세요</div>
          </>
        )}
        {over && <div className="mt-2 text-[15px] font-semibold text-red">잔액이 부족해요</div>}
      </div>

      {/* 빠른 더하기 */}
      <div className="grid grid-cols-3 gap-2 px-5">
        {[1, 10, 100].map((v) => (
          <button key={v} onClick={() => add(v)}
            className="press h-11 rounded-xl bg-bg text-[16px] font-semibold text-ink-2">+{v}</button>
        ))}
      </div>

      {/* 키패드 */}
      <div className="grid grid-cols-3 px-3 pt-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => (
          <button key={k} onClick={() => press(k)}
            className="press h-[54px] rounded-xl text-[26px] font-semibold text-ink active:bg-bg">
            {k === '⌫' ? (
              <svg className="mx-auto" width="28" height="28" viewBox="0 0 24 24"><path d="M9 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5-6 5-6z M12 10l4 4 M16 10l-4 4" fill="none" stroke="#333D4B" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" /></svg>
            ) : k}
          </button>
        ))}
      </div>

      {/* 초기화 / 단위 */}
      <div className="grid grid-cols-3 gap-2 px-5 pt-1">
        <button onClick={reset} className="press h-12 rounded-xl bg-bg text-[15px] font-semibold text-ink-3">초기화</button>
        {(['K', 'M'] as Unit[]).map((u) => (
          <button key={u} onClick={() => pickUnit(u)}
            className={`press h-12 rounded-xl text-[20px] font-bold ${unit === u ? 'bg-blue text-white' : 'bg-blue-soft text-blue-dark'}`}>
            {u}
          </button>
        ))}
      </div>

      <div className="px-5 pt-3 safe-bottom">
        <button disabled={!valid || loading} onClick={() => onConfirm(won)}
          className="press h-14 w-full rounded-2xl bg-blue text-[17px] font-semibold text-white disabled:bg-[#C9DFFC]">
          {loading ? '처리 중…' : confirmText}
        </button>
      </div>
    </div>
  );
}
