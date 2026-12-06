'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { loadDiceSettings, saveDiceSettings, DEFAULT_DICE_SETTINGS, RATE_LABEL, type DiceSettings, type EventRate } from '@/dice/settings';

const DiceStage = dynamic(() => import('./DiceStage').then((m) => m.DiceStage), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sub">주사위 준비 중…</div>,
});

export function DiceStandalone() {
  const [s, setS] = useState<DiceSettings>(DEFAULT_DICE_SETTINGS);
  useEffect(() => { setS(loadDiceSettings()); }, []);
  const update = (n: DiceSettings) => { setS(n); saveDiceSettings(n); };

  return (
    <main className="flex h-dvh flex-col gap-3 p-3">
      <header className="flex flex-wrap items-center gap-2 rounded-[22px] bg-white px-4 py-3">
        <Link href="/" className="press flex h-9 w-9 items-center justify-center rounded-full bg-bg" aria-label="처음으로">
          <svg width="20" height="20" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#191F28" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
        <div className="flex-1 text-[17px] font-bold">🎲 주사위</div>
        <div className="flex items-center gap-1 rounded-xl bg-bg p-1">
          {(Object.keys(RATE_LABEL) as EventRate[]).map((r) => (
            <button key={r} onClick={() => update({ ...s, rate: r })}
              className={`h-8 rounded-lg px-2.5 text-[13px] font-semibold ${s.rate === r ? 'bg-white text-ink shadow-sm' : 'text-sub'}`}>{r === 'off' ? '이벤트 끄기' : RATE_LABEL[r]}</button>
          ))}
        </div>
        <button onClick={() => update({ ...s, voice: !s.voice })} className={`press h-9 rounded-xl px-3 text-[13px] font-semibold ${s.voice ? 'bg-blue-soft text-blue-dark' : 'bg-bg text-sub'}`}>🗣️ 음성</button>
      </header>
      <section className="relative min-h-0 flex-1 overflow-hidden rounded-[28px] bg-white">
        <DiceStage settings={s} onToggleSound={() => update({ ...s, sound: !s.sound })} />
      </section>
    </main>
  );
}
