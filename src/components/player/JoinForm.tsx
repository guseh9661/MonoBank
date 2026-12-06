'use client';

import { useMemo, useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import type { Color } from '@/lib/types';
import { COLORS, COLOR_ORDER } from '@/lib/colors';
import { api } from '@/lib/api';
import { newToken } from '@/lib/storage';
import { Button } from '@/components/ui/Button';
import { NameBadge } from '@/components/ui/Badge';

const len = (s: string) => Array.from(s.trim()).length;

export function JoinForm({ code, data, onJoined }: {
  code: string; data: RoomData; onJoined: (playerId: string, token: string) => void;
}) {
  const [nick, setNick] = useState('');
  const [pick, setPick] = useState<Color | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const taken = useMemo(() => new Set(data.players.map((p) => p.color)), [data.players]);
  const names = useMemo(() => new Set(data.players.map((p) => p.nickname)), [data.players]);
  const free = COLOR_ORDER.filter((c) => !taken.has(c));
  const color: Color | null = pick && !taken.has(pick) ? pick : free.length === 1 ? free[0] : null;
  const n = len(nick);
  const nickErr = n > 3 ? '3글자까지 쓸 수 있어요' : names.has(nick.trim()) ? '이미 사용 중인 닉네임이에요' : null;
  const full = data.players.length >= 4;
  const valid = n >= 1 && !nickErr && !!color && !full;

  const submit = async () => {
    if (!valid || !color) return;
    setBusy(true); setErr(null);
    try {
      const token = newToken();
      const p = await api.joinRoom(code, nick.trim(), color, token);
      onJoined(p.id, token);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
      data.refresh();
    }
  };

  return (
    <main className="mx-auto flex h-dvh overflow-hidden max-w-md flex-col px-6 pt-12 safe-bottom">
      <div className="anim-fade-up">
        <div className="text-[15px] font-semibold text-blue">방 {code}</div>
        <h1 className="mt-1 text-[26px] font-bold leading-snug">닉네임과 말 색을<br />정해 주세요</h1>
      </div>

      <div className="mt-8 flex h-14 items-center justify-center">
        {n > 0 && color ? <NameBadge nickname={nick.trim()} color={color} size="xl" /> : (
          <span className="text-[17px] text-[#B0B8C1]">미리보기</span>
        )}
      </div>

      <label className="mt-8 block text-[14px] font-semibold text-ink-3">닉네임 (3글자까지)</label>
      <div className={`mt-2 flex h-14 items-center rounded-2xl bg-white px-4 ring-2 transition ${nickErr ? 'ring-red' : 'ring-transparent focus-within:ring-blue'}`}>
        <input value={nick} onChange={(e) => setNick(e.target.value)} autoFocus placeholder="예: 민수"
          className="min-w-0 flex-1 bg-transparent text-[19px] font-semibold outline-none placeholder:text-[#C5CAD0]" />
        <span className={`tnum text-[14px] font-semibold ${n > 3 ? 'text-red' : 'text-sub'}`}>{n}/3</span>
      </div>
      {nickErr && <div className="mt-2 text-[14px] font-medium text-red">{nickErr}</div>}

      <label className="mt-7 block text-[14px] font-semibold text-ink-3">말 색</label>
      <div className="mt-3 grid grid-cols-4 gap-3">
        {COLOR_ORDER.map((c) => {
          const isTaken = taken.has(c);
          const on = color === c;
          const owner = data.players.find((p) => p.color === c);
          return (
            <button key={c} disabled={isTaken} onClick={() => setPick(c)}
              className="press flex flex-col items-center gap-2 disabled:cursor-not-allowed">
              <span className={`flex h-16 w-16 items-center justify-center rounded-full transition-all ${on ? 'scale-110 ring-4 ring-offset-2' : ''}`}
                style={{ background: COLORS[c].hex, opacity: isTaken ? 0.2 : 1, ['--tw-ring-color' as string]: COLORS[c].hex }}>
                {on && <svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={COLORS[c].text} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </span>
              <span className="text-[13px] font-semibold text-sub">{isTaken ? owner?.nickname ?? '선택됨' : COLORS[c].name}</span>
            </button>
          );
        })}
      </div>
      {free.length === 1 && <div className="mt-3 text-[14px] text-sub">남은 색이 하나라서 자동으로 정해졌어요.</div>}

      <div className="flex-1" />
      {err && <div className="mb-3 rounded-xl bg-[#FFEEEE] px-4 py-3 text-[14px] font-medium text-red">{err}</div>}
      {full && <div className="mb-3 text-center text-[14px] text-sub">방이 가득 찼어요</div>}
      <Button full onClick={submit} disabled={!valid} loading={busy}>입장하기</Button>
    </main>
  );
}
