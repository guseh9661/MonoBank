'use client';

import { useEffect, useRef, useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import { Screen } from '@/components/ui/Screen';

const PIP = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

interface RemoteDie { face: number; tag: string | null; ghost: boolean; zero: boolean }
interface RemoteResult {
  dice: RemoteDie[]; sum: number; doubles: boolean; bonus: number; narration: string | null;
  event: { name: string; emoji: string } | null;
}

type State =
  | { k: 'idle' }
  | { k: 'sent' }
  | { k: 'rolling'; by: string | null }
  | { k: 'result'; r: RemoteResult; by: string | null };

/** 폰을 주사위 리모컨으로 쓴다. 던지면 태블릿에서 굴러가고 결과가 여기에도 뜬다 */
export function DicePad({ data, meId, onClose }: { data: RoomData; meId: string; onClose: () => void }) {
  const [st, setSt] = useState<State>({ k: 'idle' });
  const [hint, setHint] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const byRef = useRef<string | null>(null);
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const pad = useRef<HTMLDivElement>(null);
  const { send, listen } = data;

  useEffect(() => {
    const offs = [
      listen('dice:start', (p) => { byRef.current = (p.by as string) ?? null; setMsg(null); setHint(null); setSt({ k: 'rolling', by: byRef.current }); }),
      listen('dice:result', (p) => { setHint(null); setSt({ k: 'result', r: p as unknown as RemoteResult, by: byRef.current }); if (navigator.vibrate) navigator.vibrate(p.doubles ? [40, 60, 40] : 25); }),
      listen('dice:hint', (p) => setHint((p.text as string) ?? null)),
      listen('dice:busy', (p) => { if (p.to === meId) { setMsg('아직 주사위가 굴러가는 중이에요'); setSt((s) => (s.k === 'sent' ? { k: 'idle' } : s)); } }),
    ];
    return () => offs.forEach((f) => f());
  }, [listen, meId]);

  // 보냈는데 태블릿이 반응이 없으면 알려 준다
  useEffect(() => {
    if (st.k !== 'sent') return;
    const t = setTimeout(() => { setSt({ k: 'idle' }); setMsg('태블릿이 응답하지 않아요. 태블릿 화면이 켜져 있는지 확인해 주세요.'); }, 4000);
    return () => clearTimeout(t);
  }, [st]);

  const canThrow = st.k === 'idle' || st.k === 'result';

  const onDown = (e: React.PointerEvent) => {
    if (!canThrow) return;
    down.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  const onUp = (e: React.PointerEvent) => {
    const d = down.current;
    down.current = null;
    if (!d || !canThrow) return;
    const rect = pad.current?.getBoundingClientRect();
    const xn = rect ? (d.x - rect.left) / Math.max(1, rect.width) : 0.5;
    send('dice:throw', { by: meId, dx: e.clientX - d.x, dy: e.clientY - d.y, dt: performance.now() - d.t, xn });
    if (navigator.vibrate) navigator.vibrate(15);
    setMsg(null);
    setSt({ k: 'sent' });
  };

  const name = (id: string | null) => (id ? data.playerById.get(id)?.nickname : null);
  const timestop = hint?.startsWith('⏸️');

  return (
    <Screen title="주사위" onBack={onClose}>
      <div className="flex h-full flex-col px-4 pb-6">
        {/* 결과 / 상태 */}
        <div className="flex min-h-[220px] flex-col items-center justify-center rounded-[28px] bg-bg px-5 py-6 text-center">
          {st.k === 'idle' && <><div className="text-[44px]">🎲</div><div className="mt-2 text-[17px] font-bold text-ink-3">아래 판을 위로 밀어서 던지세요</div><div className="mt-1 text-[14px] text-sub">태블릿에서 굴러가요 · 세게 밀수록 멀리</div></>}
          {st.k === 'sent' && <div className="text-[17px] font-bold text-ink-3">태블릿으로 보내는 중…</div>}
          {st.k === 'rolling' && (
            <>
              <div className="text-[44px]" style={{ animation: 'pulse .8s ease infinite' }}>🎲</div>
              <div className="mt-2 text-[17px] font-bold">{st.by === meId ? '내 주사위가' : name(st.by) ? `${name(st.by)}님의 주사위가` : '주사위가'} 굴러가는 중</div>
              <div className="mt-1 text-[14px] text-sub">태블릿을 보세요!</div>
            </>
          )}
          {st.k === 'result' && (
            <div className="anim-pop">
              {name(st.by) && <div className="mb-2 text-[14px] font-semibold text-sub">{st.by === meId ? '내가 던진 결과' : `${name(st.by)}님이 던진 결과`}</div>}
              <div className="flex items-center justify-center gap-3">
                <div className="flex gap-1.5">
                  {st.r.dice.map((d, i) => (
                    <div key={i} className={`flex flex-col items-center rounded-2xl px-2.5 py-1.5 ${d.ghost ? 'bg-[#EEF4FF]' : d.zero ? 'bg-[#FFEEEE]' : 'bg-white'}`}>
                      <span className={`text-[34px] leading-none ${d.zero ? 'line-through opacity-40' : ''}`}>{PIP[d.face]}</span>
                      {d.tag && <span className="mt-0.5 text-[11px] font-bold text-blue">{d.tag}{d.ghost ? d.face : ''}</span>}
                    </div>
                  ))}
                  {st.r.bonus !== 0 && <div className="flex flex-col items-center justify-center rounded-2xl bg-[#E5F8EF] px-2.5 text-[13px] font-bold text-green">🐌<span>+{st.r.bonus}</span></div>}
                </div>
                <div className="h-12 w-px bg-line" />
                <div className="tnum text-[60px] font-extrabold leading-none">{st.r.sum}</div>
              </div>
              {st.r.doubles && <div className="mt-3 inline-block rounded-full px-4 py-1.5 text-[17px] font-black text-white" style={{ background: 'linear-gradient(135deg,#FFB800,#FF7A00)' }}>DOUBLE! 한 번 더</div>}
              {st.r.narration && <div className="mt-3 rounded-2xl bg-ink/85 px-4 py-3 text-[14px] font-semibold leading-relaxed text-white">{st.r.event?.emoji} {st.r.narration}</div>}
            </div>
          )}
          {msg && <div className="mt-3 rounded-xl bg-[#FFF6DE] px-3 py-2 text-[14px] font-medium text-[#8A6100]">{msg}</div>}
        </div>

        {/* 참여형 이벤트: 원격 터치 */}
        {hint && (
          <div className="mt-3 rounded-[24px] bg-blue p-4 text-center text-white anim-pop">
            <div className="text-[16px] font-bold">{hint}</div>
            {timestop ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[0, 1].map((i) => (
                  <button key={i} onClick={() => send('dice:tap', { die: i })} className="press h-14 rounded-2xl bg-white text-[17px] font-bold text-blue">주사위 {i + 1} 바꾸기</button>
                ))}
              </div>
            ) : (
              <button onClick={() => send('dice:tap', {})} className="press mt-3 h-14 w-full rounded-2xl bg-white text-[19px] font-black text-blue">지금 멈춰!</button>
            )}
          </div>
        )}

        {/* 던지는 판 */}
        <div ref={pad} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { down.current = null; }}
          className={`mt-3 flex min-h-[260px] flex-1 touch-none select-none flex-col items-center justify-center rounded-[28px] border-2 border-dashed transition-colors ${canThrow ? 'border-blue/40 bg-blue-soft text-blue' : 'border-line bg-bg text-sub'}`}>
          <svg width="40" height="40" viewBox="0 0 24 24" className={canThrow ? 'animate-bounce' : ''}><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <div className="mt-2 text-[18px] font-bold">{canThrow ? '위로 밀어서 던지기' : '굴러가는 중…'}</div>
          <div className="mt-1 text-[13px] opacity-70">톡 누르면 아무 방향으로 던져요</div>
        </div>
      </div>
    </Screen>
  );
}
