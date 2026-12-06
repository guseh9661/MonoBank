import { COLORS } from '@/lib/colors';
import type { Color } from '@/lib/types';

/** 말 색 배경 + 닉네임 뱃지 (노랑은 검정 글씨) */
export function NameBadge({ nickname, color, size = 'md', crown }: {
  nickname: string; color: Color; size?: 'sm' | 'md' | 'lg' | 'xl'; crown?: boolean;
}) {
  const c = COLORS[color];
  const s = {
    sm: 'text-[12px] px-2 h-6',
    md: 'text-[14px] px-2.5 h-7',
    lg: 'text-[17px] px-3 h-9',
    xl: 'text-[24px] px-4 h-12',
  }[size];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-bold leading-none whitespace-nowrap ${s}`}
      style={{ background: c.hex, color: c.text }}>
      {crown && <span aria-label="은행장">👑</span>}
      {nickname}
    </span>
  );
}

/** 동그란 아바타 (첫 글자) */
export function Avatar({ nickname, color, size = 44, bank }: { nickname?: string; color?: Color; size?: number; bank?: boolean }) {
  if (bank) {
    return (
      <span className="inline-flex items-center justify-center rounded-full bg-ink text-white shrink-0"
        style={{ width: size, height: size, fontSize: size * 0.45 }}>🏦</span>
    );
  }
  const c = COLORS[color ?? 'B'];
  return (
    <span className="inline-flex items-center justify-center rounded-full font-bold shrink-0"
      style={{ width: size, height: size, background: c.hex, color: c.text, fontSize: size * 0.38 }}>
      {nickname?.slice(0, 1)}
    </span>
  );
}

export function EmojiCircle({ emoji, size = 40, bg = '#F2F4F6' }: { emoji: string; size?: number; bg?: string }) {
  return (
    <span className="inline-flex items-center justify-center rounded-full shrink-0"
      style={{ width: size, height: size, background: bg, fontSize: size * 0.48 }}>{emoji}</span>
  );
}
