'use client';

import { useEffect, useRef, useState } from 'react';
import type { RoomData } from '@/lib/useRoom';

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

/**
 * 메인 화면에 붙는 주사위 리모컨. 판을 위로 밀거나 누르면 태블릿에서 굴러가고,
 * 결과(누가 던졌든)가 여기에 뜬다.
 */
export function DiceRemote({ data, meId }: { data: RoomData; meId: string }) {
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
      listen('dice:busy', (p) => { if (p.to === meId) { setMsg('아직 굴러가는 중이에요'); setSt((s) => (s.k === 'sent' ? { k: 'idle' } : s)); } }),
    ];
    return () => offs.forEach((f) => f());
  }, [listen, meId]);

  useEffect(() => {
    if (st.k !== 'sent') return;
    const t = setTimeout(() => { setSt({ k: 'idle' }); setMsg('태블릿이 응답하지 않아요'); }, 4000);
    return () => clearTimeout(t);
  }, [st]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3000);
    return () => clearTimeout(t);
  }, [msg]);

  const canThrow = st.k === 'idle' || st.k === 'result';

  const onDown = (e: React.PointerEvent) => {
    if (!canThrow) return;
    e.preventDefault(); // 글자 선택·끌어서 놓기가 시작되면 pointercancel 이 나서 던지기가 취소된다
    // 위로 밀다가 판 밖에서 손을 떼도 던져지도록 포인터를 붙잡아 둔다
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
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

  // 참여형 이벤트 중에는 판 대신 원격 터치 버튼
  if (hint) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-[24px] bg-blue p-4 text-center text-white anim-pop">
        <div className="text-[16px] font-bold">{hint}</div>
        {timestop ? (
          <div className="mt-3 grid w-full grid-cols-2 gap-2">
            {[0, 1].map((i) => (
              <button key={i} onClick={() => send('dice:tap', { die: i })} className="press h-16 rounded-2xl bg-white text-[17px] font-bold text-blue">주사위 {i + 1} 바꾸기</button>
            ))}
          </div>
        ) : (
          <button onClick={() => send('dice:tap', {})} className="press mt-3 h-20 w-full rounded-2xl bg-white text-[22px] font-black text-blue">지금 멈춰!</button>
        )}
      </div>
    );
  }

  return (
    <div ref={pad} onDragStart={(e) => e.preventDefault()} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { down.current = null; }}
      className={`relative flex min-h-0 flex-1 touch-none select-none flex-col items-center justify-center overflow-hidden rounded-[24px] px-4 text-center transition-colors ${canThrow ? 'bg-blue text-white' : 'bg-white text-ink'}`}>
      {st.k === 'result' && (
        <div className="anim-pop">
          <div className="text-[12px] font-semibold opacity-70">{st.by === meId ? '내가 던진 결과' : name(st.by) ? `${name(st.by)}님이 던진 결과` : '주사위 결과'}</div>
          <div className="mt-1 flex items-center justify-center gap-2">
            <span className="text-[30px] leading-none">{st.r.dice.map((d) => PIP[d.face]).join('')}</span>
            <span className="tnum text-[44px] font-extrabold leading-none">{st.r.sum}</span>
            {st.r.doubles && <span className="rounded-full bg-[#FF9500] px-2 py-0.5 text-[12px] font-black text-white">DOUBLE</span>}
          </div>
          {st.r.narration && <div className="mx-auto mt-1.5 line-clamp-2 max-w-[300px] text-[12.5px] font-medium leading-snug opacity-85">{st.r.event?.emoji} {st.r.narration}</div>}
        </div>
      )}
      {st.k === 'rolling' && (
        <>
          <div className="text-[36px]" style={{ animation: 'pulse .8s ease infinite' }}>🎲</div>
          <div className="mt-1 text-[16px] font-bold">{st.by === meId ? '내 주사위가' : name(st.by) ? `${name(st.by)}님 주사위가` : '주사위가'} 굴러가는 중</div>
          <div className="text-[13px] text-sub">태블릿을 보세요!</div>
        </>
      )}
      {st.k === 'sent' && <div className="text-[16px] font-bold opacity-80">태블릿으로 보내는 중…</div>}
      {canThrow && (
        <div className={`flex flex-col items-center ${st.k === 'result' ? 'mt-3 border-t border-white/20 pt-2.5' : ''}`}>
          {st.k === 'idle' && <span className="text-[34px]">🎲</span>}
          <div className={`${st.k === 'idle' ? 'mt-1 text-[20px]' : 'text-[16px]'} font-extrabold`}>주사위 굴리기</div>
          <div className="text-[12px] opacity-75">위로 밀거나 톡 누르세요</div>
        </div>
      )}
      {msg && <div className="absolute inset-x-3 bottom-3 rounded-xl bg-[#FFF6DE] px-3 py-1.5 text-[13px] font-medium text-[#8A6100]">{msg}</div>}
    </div>
  );
}
