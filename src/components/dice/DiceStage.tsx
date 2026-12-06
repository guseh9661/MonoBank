'use client';

import { useEffect, useRef, useState } from 'react';
import { DiceEngine, type RollResult, type Side } from '@/dice/engine';
import { speak, stopSpeaking } from '@/lib/speak';
import { Facing } from './sides';
import type { DiceSettings } from '@/dice/settings';

const PIP_EMOJI = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export type StageEvent =
  | { type: 'start'; side: Side }
  | { type: 'result'; result: RollResult }
  | { type: 'hint'; text: string | null };

export function DiceStage({ settings, onToggleSound, compact, rotate, onEvent, onReady }: {
  settings: DiceSettings; onToggleSound?: () => void; compact?: boolean;
  /** 결과와 자막을 던진 사람 쪽으로 돌린다 (태블릿 전광판) */
  rotate?: boolean;
  onEvent?: (e: StageEvent) => void;
  onReady?: (engine: DiceEngine | null) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const engineRef = useRef<DiceEngine | null>(null);
  const settingsRef = useRef(settings);
  const [result, setResult] = useState<RollResult | null>(null);
  const [rolling, setRolling] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ color: string; ms: number; k: number } | null>(null);
  const [gray, setGray] = useState(false);
  const [typed, setTyped] = useState('');
  const [side, setSide] = useState<Side>('S');
  const onEventRef = useRef(onEvent);
  const onReadyRef = useRef(onReady);
  useEffect(() => { onEventRef.current = onEvent; onReadyRef.current = onReady; });

  useEffect(() => { settingsRef.current = settings; }, [settings]);

  useEffect(() => {
    if (!host.current) return;
    const engine = new DiceEngine(host.current, {
      onRollStart: (s) => { setSide(s); setRolling(true); setResult(null); setTyped(''); stopSpeaking(); onEventRef.current?.({ type: 'start', side: s }); },
      onResult: (r) => {
        setRolling(false);
        setResult(r);
        if (r.narration && settingsRef.current.voice) void speak(r.narration);
        onEventRef.current?.({ type: 'result', result: r });
      },
      onHint: (t) => { setHint(t); onEventRef.current?.({ type: 'hint', text: t }); },
      onFlash: (color, ms) => setFlash({ color, ms, k: Math.random() }),
      onGray: setGray,
    });
    engineRef.current = engine;
    (window as unknown as { __monobankDice?: DiceEngine }).__monobankDice = engine;
    const forced = new URLSearchParams(window.location.search).get('event');
    if (forced) engine.force(forced);
    onReadyRef.current?.(engine);
    return () => { onReadyRef.current?.(null); engine.dispose(); engineRef.current = null; stopSpeaking(); };
  }, []);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.sound.enabled = settings.sound;
    e.rate = settings.rate;
  }, [settings]);

  // 나레이션 타자 효과
  useEffect(() => {
    if (!result?.narration) return;
    const text = result.narration;
    let i = 0;
    const t = setInterval(() => { i++; setTyped(text.slice(0, i)); if (i >= text.length) clearInterval(t); }, 32);
    return () => clearInterval(t);
  }, [result]);

  const boxcars = result?.doubles && result.dice.find((d) => !d.ghost)?.face === 6;

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      <div ref={host} className="absolute inset-0 transition-[filter] duration-500" style={{ filter: gray ? 'grayscale(1) contrast(1.1)' : 'none' }} />

      {flash && (
        <div key={flash.k} className="pointer-events-none absolute inset-0"
          style={{ background: flash.color, animation: `flashOut ${flash.ms}ms ease-out forwards` }}
          onAnimationEnd={() => setFlash(null)} />
      )}

      {rotate && (
        <div className="pointer-events-none absolute inset-0" style={{ containerType: 'size' }}>
          {!result && !rolling && (
            <div className="absolute inset-0 flex items-center justify-center text-[44px]" style={{ animation: 'pulse 1.6s ease infinite' }}>🎲</div>
          )}
          {(['S', 'W', 'N', 'E'] as Side[]).map((sd) => (
            <Facing key={sd} side={sd}>
              <EdgeCaption result={rolling ? null : result} typed={typed} hint={hint} thrower={sd === side} idle={!result && !rolling} />
            </Facing>
          ))}
        </div>
      )}

      {!rotate && (
      <div className="pointer-events-none absolute inset-0" style={{ containerType: 'size' }}>
      <Facing side="S">
      {/* 결과 */}
      {result && !rolling && (
        <div className={`pointer-events-none absolute inset-x-0 top-4 flex flex-col items-center anim-pop ${compact ? 'top-2' : ''}`}>
          <div className="flex items-center gap-3 rounded-[26px] bg-white/92 px-5 py-3 shadow-[0_8px_30px_rgba(0,0,0,.08)] backdrop-blur">
            <div className="flex gap-1.5">
              {result.dice.map((d, i) => (
                <div key={i} className={`flex flex-col items-center rounded-2xl px-2.5 py-1.5 ${d.ghost ? 'bg-[#EEF4FF]' : d.zero ? 'bg-[#FFEEEE]' : 'bg-bg'}`}>
                  <span className={`text-[26px] leading-none ${d.zero ? 'line-through opacity-40' : ''}`}>{PIP_EMOJI[d.face]}</span>
                  {d.tag && <span className={`mt-0.5 text-[11px] font-bold ${d.ghost ? 'text-[#5B6BA6]' : d.zero ? 'text-red' : 'text-blue'}`}>{d.tag}{d.ghost ? d.face : ''}</span>}
                </div>
              ))}
              {result.bonus !== 0 && (
                <div className="flex flex-col items-center justify-center rounded-2xl bg-[#E5F8EF] px-2.5 py-1.5 text-[13px] font-bold text-green">🐌<span>+{result.bonus}</span></div>
              )}
            </div>
            <div className="h-10 w-px bg-line" />
            <div className="tnum text-[52px] font-extrabold leading-none text-ink">{result.sum}</div>
          </div>
          {result.doubles && (
            <div className="mt-3 rounded-full px-5 py-2 text-[22px] font-black tracking-wide text-white anim-pop"
              style={{ background: 'linear-gradient(135deg,#FFB800,#FF7A00)', boxShadow: '0 8px 24px rgba(255,140,0,.35)' }}>
              {boxcars ? '🔥 6·6 DOUBLE!' : 'DOUBLE! 한 번 더'}
            </div>
          )}
        </div>
      )}

      {/* 처음 안내 */}
      {!result && !rolling && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <div className="text-[44px]" style={{ animation: 'pulse 1.6s ease infinite' }}>🎲</div>
          <div className="mt-2 text-[17px] font-bold text-ink-3">화면을 위로 밀거나 터치해서 던지세요</div>
          <div className="mt-1 text-[14px] text-sub">세게 밀수록 멀리 굴러가요</div>
        </div>
      )}

      {/* 참여형 이벤트 안내 */}
      {hint && (
        <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center px-4">
          <div className="rounded-full bg-blue px-5 py-3 text-center text-[17px] font-bold text-white shadow-[0_8px_24px_rgba(49,130,246,.4)] anim-pop">{hint}</div>
        </div>
      )}

      {/* 나레이션 자막 */}
      {result?.narration && !rolling && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4">
          <div className="max-w-[640px] rounded-2xl bg-ink/85 px-5 py-3.5 text-center text-[16px] font-semibold leading-relaxed text-white backdrop-blur anim-fade-up">
            {result.event && <span className="mr-1.5">{result.event.emoji}</span>}
            <span className={typed.length < result.narration.length ? 'caret' : ''}>{typed}</span>
          </div>
        </div>
      )}

      </Facing>
      </div>
      )}

      {onToggleSound && (
        <button onClick={onToggleSound} aria-label="소리"
          className="press absolute bottom-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[18px] shadow-sm">
          {settings.sound ? '🔊' : '🔇'}
        </button>
      )}
    </div>
  );
}

/**
 * 태블릿 전광판용: 각 자리 가장자리 쪽에 그 사람을 향한 작은 결과·자막.
 * 네 방향에 같은 내용을 띄워서 누구나 자기 쪽에서 읽을 수 있게 한다.
 */
function EdgeCaption({ result, typed, hint, thrower, idle }: {
  result: RollResult | null; typed: string; hint: string | null; thrower: boolean; idle: boolean;
}) {
  return (
    <div className="absolute inset-x-0 bottom-2.5 flex flex-col items-center gap-1.5 px-14">
      {hint && (
        <div className="rounded-full bg-blue px-4 py-1.5 text-center text-[13px] font-bold text-white shadow-[0_6px_18px_rgba(49,130,246,.35)] anim-pop">{hint}</div>
      )}
      {idle && <div className="rounded-full bg-bg/90 px-3 py-1 text-[12px] font-semibold text-sub">내 쪽에서 밀거나 폰의 주사위 버튼으로 던지세요</div>}
      {result && (
        <div className="flex max-w-full items-center gap-2.5 rounded-2xl bg-ink/85 px-3.5 py-2 text-white backdrop-blur anim-fade-up">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-[20px] leading-none">{result.dice.map((d) => PIP_EMOJI[d.face]).join('')}</span>
            <span className="tnum text-[24px] font-extrabold leading-none">{result.sum}</span>
            {result.doubles && <span className="rounded-full bg-[#FF9500] px-2 py-0.5 text-[11px] font-black">DOUBLE</span>}
            {thrower && <span className="text-[11px] font-semibold text-white/50">내 굴림</span>}
          </div>
          {result.narration && (
            <div className="min-w-0 border-l border-white/20 pl-2.5 text-[12.5px] font-semibold leading-snug">
              {result.event && <span className="mr-1">{result.event.emoji}</span>}{typed}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
