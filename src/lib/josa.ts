// 숫자/단어 뒤에 붙는 한국어 조사 처리
const NUM_BATCHIM: Record<string, 'none' | 'rieul' | 'other'> = {
  '0': 'other', '1': 'rieul', '2': 'none', '3': 'other', '4': 'none',
  '5': 'none', '6': 'other', '7': 'rieul', '8': 'rieul', '9': 'none',
};

function batchim(word: string): 'none' | 'rieul' | 'other' {
  const ch = word.trim().slice(-1);
  if (!ch) return 'none';
  if (ch in NUM_BATCHIM) return NUM_BATCHIM[ch];
  const code = ch.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return 'none';
  const jong = (code - 0xac00) % 28;
  if (jong === 0) return 'none';
  if (jong === 8) return 'rieul';
  return 'other';
}

/** josa(3, '을/를') -> "3을" */
export function josa(word: string | number, pair: '을/를' | '이/가' | '은/는' | '과/와' | '으로/로' | '이에요/예요'): string {
  const w = String(word);
  const b = batchim(w);
  const [withB, withoutB] = pair.split('/');
  if (pair === '으로/로') return w + (b === 'other' ? withB : withoutB);
  return w + (b === 'none' ? withoutB : withB);
}
