'use client';

import { useState } from 'react';
import type { RoomData } from '@/lib/useRoom';
import type { HostSession } from '@/lib/storage';
import { prefStore } from '@/lib/storage';
import { api } from '@/lib/api';
import { Sheet, Dialog } from '@/components/ui/Screen';
import { NameBadge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { Toggle } from '@/components/ui/Toggle';
import { RATE_LABEL, type DiceSettings, type EventRate } from '@/dice/settings';
import { EVENT_CATALOG, TIER_LABEL } from '@/dice/catalog';
import type { Side } from '@/dice/engine';

const SIDES: [Side, string][] = [['S', '아래'], ['W', '왼쪽'], ['N', '위'], ['E', '오른쪽']];

export function HostMenu({ open, onClose, session, data, settings, onSettings, seats, onMoveSeat }: {
  open: boolean; onClose: () => void; session: HostSession; data: RoomData;
  settings: DiceSettings; onSettings: (s: DiceSettings) => void;
  seats: Record<string, Side>; onMoveSeat: (playerId: string, side: Side) => void;
}) {
  const [view, setView] = useState<'main' | 'banker' | 'dex' | 'seats'>('main');
  const [ending, setEnding] = useState(false);
  const toast = useToast();
  const dex: string[] = open ? prefStore.get('dex', []) : [];

  const close = () => { setView('main'); onClose(); };
  const setBanker = async (id: string) => {
    try { await api.setBanker(session.roomId, session.hostToken, id); toast({ emoji: '👑', text: '은행장을 바꿨어요' }); close(); }
    catch (e) { toast({ text: (e as Error).message, tone: 'error' }); }
  };
  const end = async () => {
    try { await api.endRoom(session.roomId, session.hostToken); }
    catch (e) { toast({ text: (e as Error).message, tone: 'error' }); }
    setEnding(false);
  };

  return (
    <>
      <Sheet open={open} onClose={close} title={view === 'main' ? '설정' : view === 'banker' ? '은행장 바꾸기' : view === 'seats' ? '자리 배치' : `이벤트 도감 ${dex.length}/${EVENT_CATALOG.length}`}>
        {view === 'main' && (
          <div className="space-y-1 pb-2">
            <Row label="효과음"><Toggle on={settings.sound} onChange={(v) => onSettings({ ...settings, sound: v })} /></Row>
            <Row label="음성 나레이션" sub="Gemini 음성으로 자막을 읽어 줘요 (안 되면 기기 내장 음성)"><Toggle on={settings.voice} onChange={(v) => onSettings({ ...settings, voice: v })} /></Row>
            <div className="py-3">
              <div className="text-[16px] font-semibold">깜짝 이벤트</div>
              <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-bg p-1">
                {(Object.keys(RATE_LABEL) as EventRate[]).map((r) => (
                  <button key={r} onClick={() => onSettings({ ...settings, rate: r })}
                    className={`h-10 rounded-lg text-[14px] font-semibold ${settings.rate === r ? 'bg-white text-ink shadow-sm' : 'text-sub'}`}>{RATE_LABEL[r]}</button>
                ))}
              </div>
            </div>
            <MenuLink label="🧭 자리 배치" onClick={() => setView('seats')} />
            <MenuLink label="🎲 이벤트 도감" onClick={() => setView('dex')} />
            <MenuLink label="👑 은행장 바꾸기" onClick={() => setView('banker')} />
            <MenuLink label="게임 끝내기" danger onClick={() => setEnding(true)} />
          </div>
        )}
        {view === 'banker' && (
          <div className="grid grid-cols-2 gap-2 pb-2">
            {data.players.map((p) => (
              <button key={p.id} onClick={() => setBanker(p.id)} disabled={p.id === data.room?.banker_id}
                className="press flex h-16 items-center justify-center rounded-2xl bg-bg disabled:opacity-40">
                <NameBadge nickname={p.nickname} color={p.color} size="lg" crown={p.id === data.room?.banker_id} />
              </button>
            ))}
            <button onClick={() => setView('main')} className="col-span-2 h-12 font-semibold text-sub">뒤로</button>
          </div>
        )}
        {view === 'seats' && (
          <div className="pb-2">
            <div className="mb-3 text-[14px] text-sub">태블릿을 기준으로 각자 앉은 쪽을 골라 주세요. 그쪽을 향해 금액과 주사위 결과가 보여요.</div>
            <div className="space-y-2">
              {data.players.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-bg p-2 pl-3">
                  <div className="w-20"><NameBadge nickname={p.nickname} color={p.color} /></div>
                  <div className="grid flex-1 grid-cols-4 gap-1">
                    {SIDES.map(([s, label]) => (
                      <button key={s} onClick={() => onMoveSeat(p.id, s)}
                        className={`h-10 rounded-lg text-[14px] font-semibold ${seats[p.id] === s ? 'bg-ink text-white' : 'bg-white text-ink-3'}`}>{label}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <button onClick={() => setView('main')} className="mt-2 h-12 w-full font-semibold text-sub">뒤로</button>
          </div>
        )}
        {view === 'dex' && (
          <div className="pb-2">
            <div className="grid max-h-[50vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
              {EVENT_CATALOG.map((e) => {
                const found = dex.includes(e.id);
                return (
                  <div key={e.id} className={`flex flex-col items-center rounded-2xl p-3 text-center ${found ? 'bg-bg' : 'bg-bg/60'}`}>
                    <div className="text-[30px]" style={{ filter: found ? 'none' : 'grayscale(1) brightness(0)', opacity: found ? 1 : 0.15 }}>{e.emoji}</div>
                    <div className="mt-1 text-[13px] font-bold">{found ? e.name : '???'}</div>
                    <div className={`text-[11px] font-semibold ${e.tier === 'legendary' ? 'text-[#D69E00]' : e.tier === 'rare' ? 'text-[#8B5CF6]' : 'text-sub'}`}>{TIER_LABEL[e.tier]}</div>
                  </div>
                );
              })}
            </div>
            <button onClick={() => setView('main')} className="mt-2 h-12 w-full font-semibold text-sub">뒤로</button>
          </div>
        )}
      </Sheet>
      <Dialog open={ending} title="게임을 끝낼까요?" body="최종 순위를 보여 주고 방이 닫혀요. 되돌릴 수 없어요."
        confirmText="끝내기" danger onConfirm={end} onCancel={() => setEnding(false)} />
    </>
  );
}

function Row({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-3">
      <div><div className="text-[16px] font-semibold">{label}</div>{sub && <div className="text-[13px] text-sub">{sub}</div>}</div>
      {children}
    </div>
  );
}
function MenuLink({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`press flex h-14 w-full items-center justify-between rounded-xl px-1 text-[16px] font-semibold ${danger ? 'text-red' : ''}`}>
      {label}
      {!danger && <svg width="18" height="18" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="#B0B8C1" strokeWidth="2.2" strokeLinecap="round" /></svg>}
    </button>
  );
}
