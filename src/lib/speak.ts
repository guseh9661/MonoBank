'use client';

// 나레이션 읽기: Gemini 음성(/api/tts)을 먼저 쓰고, 안 되면 브라우저 내장 음성으로 읽는다.

let current: HTMLAudioElement | null = null;
let seq = 0;
/** 서버에 키가 없으면 다시 묻지 않는다 */
let geminiOff = false;
/** 한도 초과면 잠깐 쉰다 */
let pauseUntil = 0;

export function stopSpeaking() {
  seq++;
  if (current) { current.pause(); current = null; }
  try { speechSynthesis.cancel(); } catch { /* 미지원 */ }
}

function browserSpeak(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR'; u.rate = 1.15; u.pitch = 1.25;
    speechSynthesis.speak(u);
  } catch { /* 미지원 */ }
}

export async function speak(text: string) {
  stopSpeaking();
  const my = seq;
  const clean = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
  if (!clean) return;
  if (geminiOff || Date.now() < pauseUntil) { browserSpeak(clean); return; }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch('/api/tts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean }), signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (my !== seq) return; // 그새 다음 굴림이 시작됨
    if (!res.ok) {
      if (res.status === 501) geminiOff = true;
      if (res.status === 429) pauseUntil = Date.now() + 60_000;
      browserSpeak(clean);
      return;
    }
    const url = URL.createObjectURL(await res.blob());
    if (my !== seq) { URL.revokeObjectURL(url); return; }
    const a = new Audio(url);
    a.onended = () => URL.revokeObjectURL(url);
    current = a;
    await a.play();
  } catch {
    if (my === seq) browserSpeak(clean);
  }
}
