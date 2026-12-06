'use client';

import { useEffect, useState } from 'react';
import { isConfigured } from '@/lib/supabase';
import { api } from '@/lib/api';
import { hostStore, type HostSession } from '@/lib/storage';
import { useRoom } from '@/lib/useRoom';
import { useWakeLock } from '@/lib/useWakeLock';
import { FullLoading, FullMessage } from '@/components/ui/States';
import { Lobby } from './Lobby';
import { BankerSelect } from './BankerSelect';
import { Board } from './Board';
import { Ended } from './Ended';
import { RejoinPrompt } from './RejoinPrompt';

export function HostApp({ code }: { code: string }) {
  const [session, setSession] = useState<HostSession | null | undefined>(undefined);
  useWakeLock(true);

  useEffect(() => {
    if (!isConfigured) { setSession(null); return; }
    const s = hostStore.get(code);
    if (!s) { setSession(null); return; }
    api.checkHost(s.roomId, s.hostToken)
      .then((ok) => setSession(ok ? s : null))
      .catch(() => setSession(s)); // 네트워크 오류면 일단 진행 (재시도는 useRoom 이 함)
  }, [code]);

  const data = useRoom(session?.roomId ?? null, session ? 'host' : null);

  if (!isConfigured) return <FullMessage emoji="⚙️" title="서버 설정이 필요해요" body="Supabase 환경 변수를 설정해 주세요." />;
  if (session === undefined) return <FullLoading />;
  if (session === null) {
    return (
      <FullMessage emoji="🔒" title="이 기기는 방장 태블릿이 아니에요"
        body={<>방을 만든 태블릿에서만 은행 전광판을 열 수 있어요.<br />플레이어라면 QR을 찍거나 방 번호로 입장해 주세요.</>} />
    );
  }
  if (data.loading && !data.room) return <FullLoading text="방에 연결하는 중" />;
  if (!data.room) return <FullMessage emoji="🫥" title="방을 찾을 수 없어요" body={data.error ?? undefined} />;

  const { room } = data;
  return (
    <>
      {room.status === 'lobby' && <Lobby code={code} session={session} data={data} />}
      {room.status === 'choosing_banker' && <BankerSelect session={session} data={data} />}
      {room.status === 'playing' && <Board code={code} session={session} data={data} />}
      {room.status === 'ended' && <Ended data={data} />}
      {room.status !== 'ended' && <RejoinPrompt session={session} data={data} />}
    </>
  );
}
