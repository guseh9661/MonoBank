'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { isConfigured } from '@/lib/supabase';
import { api } from '@/lib/api';
import { hostStore, newToken } from '@/lib/storage';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';

export default function Home() {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [creating, setCreating] = useState(false);

  const create = async () => {
    setCreating(true);
    try {
      const hostToken = newToken();
      const room = await api.createRoom(hostToken);
      hostStore.set(room.code, { roomId: room.id, hostToken });
      router.push(`/host/${room.code}`);
    } catch (e) {
      toast({ text: (e as Error).message, tone: 'error' });
      setCreating(false);
    }
  };

  return (
    <main className="mx-auto flex h-dvh overflow-hidden max-w-md flex-col justify-center px-5 py-5">
      <div className="anim-fade-up">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue text-[24px] shadow-[0_8px_20px_rgba(49,130,246,.35)]">🎩</div>
          <h1 className="text-[28px] font-bold leading-tight">모노뱅크</h1>
        </div>
        <p className="mt-2 text-[16px] leading-relaxed text-ink-3">
          모노폴리 전자은행 카드와 단말기를<br />스마트폰 뱅킹으로 바꿔 보세요.
        </p>
      </div>

      {!isConfigured && (
        <div className="mt-6 rounded-2xl bg-[#FFF6DE] p-4 text-[14px] leading-relaxed text-[#8A6100]">
          Supabase 환경 변수가 없어요. <b>NEXT_PUBLIC_SUPABASE_URL</b>과 <b>NEXT_PUBLIC_SUPABASE_ANON_KEY</b>를 설정해 주세요.
          (README 참고)
        </div>
      )}

      <section className="mt-5 rounded-[24px] bg-white p-4 anim-fade-up" style={{ animationDelay: '.05s' }}>
        <div className="text-[13px] font-semibold text-blue">태블릿에서</div>
        <div className="mt-1 text-[19px] font-bold">새 게임 방 만들기</div>
        <p className="mt-1 text-[14px] text-sub">태블릿이 은행 객장 전광판이 돼요. QR로 4명이 입장해요.</p>
        <Button full className="mt-3" onClick={create} loading={creating} disabled={!isConfigured}>방 만들기</Button>
      </section>

      <section className="mt-3 rounded-[24px] bg-white p-4 anim-fade-up" style={{ animationDelay: '.1s' }}>
        <div className="text-[13px] font-semibold text-blue">스마트폰에서</div>
        <div className="mt-1 text-[19px] font-bold">방 번호로 입장하기</div>
        <p className="mt-1 text-[14px] text-sub">QR 인식이 안 되면 태블릿에 보이는 4자리 번호를 입력하세요.</p>
        <div className="mt-3 flex gap-2">
          <input
            inputMode="numeric" maxLength={4} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="0000"
            className="tnum h-14 min-w-0 flex-1 rounded-2xl bg-bg px-4 text-center text-[22px] font-bold tracking-[0.4em] outline-none focus:ring-2 focus:ring-blue"
          />
          <Button variant="dark" disabled={code.length !== 4} onClick={() => router.push(`/join/${code}`)}>입장</Button>
        </div>
      </section>

      <Link href="/dice" className="press mt-3 flex items-center justify-between rounded-[24px] bg-white px-4 py-3.5 anim-fade-up" style={{ animationDelay: '.15s' }}>
        <div>
          <div className="text-[17px] font-bold">🎲 주사위만 굴려 보기</div>
          <div className="mt-0.5 text-[14px] text-sub">3D 주사위와 깜짝 이벤트</div>
        </div>
        <svg width="20" height="20" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="#B0B8C1" strokeWidth="2.2" strokeLinecap="round" /></svg>
      </Link>
    </main>
  );
}
