'use client';

import { useEffect, useRef } from 'react';
import type { RoomData } from '@/lib/useRoom';
import { formatWon } from '@/lib/money';
import { nameOf } from '@/lib/txText';
import { getCategory } from '@/lib/categories';
import { useToast } from '@/components/ui/Toast';

/** 입금/요청/거절/취소 알림 (토스트 + 진동) */
export function useNotifications(data: RoomData, meId: string | null) {
  const toast = useToast();
  const seen = useRef<Map<string, string> | null>(null);
  const isBanker = !!meId && data.room?.banker_id === meId;

  useEffect(() => {
    if (!meId || data.loading) return;
    if (seen.current === null) {
      seen.current = new Map(data.txs.map((t) => [t.id, t.status]));
      return;
    }
    const m = data.playerById;
    for (const t of data.txs) {
      const prev = seen.current.get(t.id);
      if (prev === t.status) continue;
      seen.current.set(t.id, t.status);
      const cat = getCategory(t.category);
      const amt = formatWon(t.amount);
      const vib = (p: number | number[]) => { if (navigator.vibrate) navigator.vibrate(p); };

      const stealCat = t.category === 'steal' || t.category === 'steal_fine';
      if (stealCat && t.requested_by === meId) continue; // 훔친 본인은 결과 화면으로 본다
      if (t.status === 'completed' && t.category === 'steal' && t.from_player === meId) {
        toast({ emoji: '🦹', text: `${nameOf(t.to_player, m)}님이 내 돈 ${amt}을 훔쳐 갔어요!`, tone: 'error' });
        vib([200, 80, 200]);
      } else if (t.status === 'completed' && t.category === 'steal_fine' && t.to_player === meId) {
        toast({ emoji: '🚨', text: `${nameOf(t.from_player, m)}님이 훔치다 걸려서 배상금 ${amt}이 들어왔어요` });
        vib([60, 40, 60]);
      } else if (t.status === 'completed' && t.to_player === meId && t.from_player !== meId) {
        if (t.category === 'start') toast({ emoji: '🎉', text: `시작 자금 ${amt}이 들어왔어요` });
        else if (t.category === 'salary') toast({ emoji: '💰', text: `월급 ${amt}이 들어왔어요` });
        else toast({ emoji: cat.emoji, text: `${nameOf(t.from_player, m)}${t.from_player ? '님이' : '에서'} ${amt}을 보냈어요` });
        vib([60, 40, 60]);
      } else if (t.status === 'requested' && t.from_player === meId && !prev) {
        toast({ emoji: '🔔', text: `${nameOf(t.requested_by, m)}님이 ${amt}을 요청했어요` });
        vib([30, 30, 30, 30, 30]);
      } else if (t.status === 'requested' && !t.from_player && isBanker && !prev) {
        toast({ emoji: '🏦', text: `${nameOf(t.requested_by, m)}님이 은행에 ${amt}을 요청했어요` });
        vib(50);
      } else if (t.status === 'rejected' && t.requested_by === meId) {
        toast({ emoji: '🙅', text: `${amt} 요청이 거절됐어요`, tone: 'error' });
      } else if (t.status === 'cancelled' && prev === 'completed' && (t.to_player === meId || t.from_player === meId)) {
        toast({ emoji: '↩️', text: `${amt} 거래가 취소됐어요` });
      }
    }
  }, [data.txs, data.loading, data.playerById, meId, isBanker, toast]);

  // 은행장이 됐을 때
  const wasBanker = useRef<boolean | null>(null);
  useEffect(() => {
    if (!meId || !data.room) return;
    if (wasBanker.current === false && isBanker) toast({ emoji: '👑', text: '은행장이 되었어요! 은행 탭이 열렸어요' });
    wasBanker.current = isBanker;
  }, [isBanker, meId, data.room, toast]);
}
