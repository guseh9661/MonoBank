export type Unit = 'K' | 'M';

/** 게임 단위 입력 → 원 단위 정수 (1K = 1,000원, 1M = 1,000,000원) */
export function toWon(value: string | number, unit: Unit): number {
  const n = typeof value === 'number' ? value : parseFloat(value || '0');
  if (!isFinite(n)) return 0;
  return Math.round(n * (unit === 'M' ? 1_000_000 : 1_000));
}

/** 원 → "1억 2,000만 원" */
export function formatWon(won: number, withUnit = true): string {
  const neg = won < 0;
  const abs = Math.abs(Math.round(won));
  const eok = Math.floor(abs / 100_000_000);
  const man = Math.floor((abs % 100_000_000) / 10_000);
  const rest = abs % 10_000;
  const parts: string[] = [];
  if (eok) parts.push(`${eok.toLocaleString('ko-KR')}억`);
  if (man) parts.push(`${man.toLocaleString('ko-KR')}만`);
  if (rest || parts.length === 0) parts.push(rest.toLocaleString('ko-KR'));
  return (neg ? '-' : '') + parts.join(' ') + (withUnit ? ' 원' : '');
}

/** 원 → "1.5M" / "600K" (게임 단위, 보드 표기와 동일하게 정규화) */
export function formatGame(won: number): string {
  const neg = won < 0;
  const abs = Math.abs(won);
  const s = abs >= 1_000_000 ? `${+(abs / 1_000_000).toFixed(3)}M` : `${+(abs / 1_000).toFixed(3)}K`;
  return (neg ? '-' : '') + s;
}
