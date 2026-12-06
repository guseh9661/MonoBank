'use client';

// 미리 만들어 둔 MC 음성(public/voice/*.mp3)을 차례로 재생한다.
// 음성 파일은 scripts/gen-voice.mjs 로 만든다. 파일이 없으면 그 조각만 브라우저 내장 음성으로 읽는다.
import LINES from './voiceLines.json';

const TEXT = LINES as Record<string, string>;
const cache = new Map<string, HTMLAudioElement>();
/** 404 였던 조각은 다시 받으러 가지 않는다 */
const missing = new Set<string>();
let current: HTMLAudioElement | null = null;
let seq = 0;

export type ClipId = string;

/** 주사위 결과 → 재생할 조각들: 이벤트 멘트, 합계 숫자, 더블 */
export function rollClips(r: { sum: number; doubles: boolean; event: { id: string } | null; dice: { face: number; ghost?: boolean }[] }): ClipId[] {
  const ids: ClipId[] = [];
  if (r.event && TEXT[`ev-${r.event.id}`]) ids.push(`ev-${r.event.id}`);
  ids.push(`n-${r.sum}`);
  if (r.doubles) ids.push(r.dice.find((d) => !d.ghost)?.face === 6 ? 'double66' : 'double');
  return ids;
}

function textOf(id: ClipId) {
  if (id.startsWith('n-')) return `${id.slice(2)}!`;
  return TEXT[id] ?? '';
}

function audio(id: ClipId) {
  let a = cache.get(id);
  if (!a) { a = new Audio(`/voice/${id}.mp3`); a.preload = 'auto'; cache.set(id, a); }
  return a;
}

/** 자주 쓰는 조각(숫자, 더블)을 미리 받아 둔다 */
export function preloadVoice() {
  for (let n = 2; n <= 12; n++) audio(`n-${n}`);
  audio('double'); audio('double66');
}

export function stopSpeaking() {
  seq++;
  if (current) { current.pause(); current = null; }
  try { speechSynthesis.cancel(); } catch { /* 미지원 */ }
}

function browserSay(text: string, my: number) {
  return new Promise<void>((done) => {
    try {
      if (my !== seq || !text) return done();
      const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''));
      u.lang = 'ko-KR'; u.rate = 1.15; u.pitch = 1.25;
      u.onend = () => done(); u.onerror = () => done();
      speechSynthesis.speak(u);
      setTimeout(done, 8000);
    } catch { done(); }
  });
}

function playOne(id: ClipId, my: number) {
  return new Promise<void>((done) => {
    if (missing.has(id)) { void browserSay(textOf(id), my).then(done); return; }
    const a = audio(id);
    current = a;
    a.currentTime = 0;
    const finish = () => { a.onended = null; a.onerror = null; done(); };
    a.onended = finish;
    a.onerror = () => { missing.add(id); cache.delete(id); a.onended = null; a.onerror = null; void browserSay(textOf(id), my).then(done); };
    a.play().catch(() => { a.onended = null; a.onerror = null; if (!missing.has(id)) void browserSay(textOf(id), my).then(done); });
  });
}

/** 조각들을 순서대로 재생. 새로 부르면 이전 재생은 멈춘다 */
export async function playClips(ids: ClipId[]) {
  stopSpeaking();
  const my = seq;
  for (const id of ids) {
    if (my !== seq) return;
    await playOne(id, my);
  }
}
