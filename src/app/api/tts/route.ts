// Gemini TTS 프록시: 나레이션 문장을 받아 WAV 음성으로 돌려준다.
// API 키(GEMINI_API_KEY)는 서버에만 두고 브라우저로 내보내지 않는다.
// 키가 없거나 무료 한도를 넘으면 오류를 돌려주고, 브라우저는 내장 음성으로 대신 읽는다.

const MODELS = (process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts,gemini-3.1-flash-tts-preview')
  .split(',').map((s) => s.trim()).filter(Boolean);
const VOICE = process.env.GEMINI_TTS_VOICE || 'Fenrir';
const STYLE = '보드게임 예능 프로그램의 진행 MC처럼 텐션 최고로 높게, 신나고 과장된 말투로, 빠르고 힘차게 외치듯 한국어로 읽어 주세요. 숫자는 특히 강조해서:';

// 같은 문장을 반복 요청하지 않도록 서버 인스턴스 메모리에 잠깐 보관
const cache = new Map<string, Uint8Array>();

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'no_key' }, { status: 501 });

  let text = '';
  try { text = String((await req.json())?.text ?? '').trim(); } catch { /* */ }
  if (!text || text.length > 300) return Response.json({ error: 'bad_text' }, { status: 400 });

  const hit = cache.get(text);
  if (hit) return wav(hit);

  let lastStatus = 502;
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${STYLE} ${text}` }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
        },
      }),
    }).catch(() => null);
    if (!res) continue;
    if (!res.ok) { lastStatus = res.status; continue; }
    const json = await res.json().catch(() => null);
    const b64: string | undefined = json?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: { data?: string } }) => p.inlineData?.data)?.inlineData?.data;
    if (!b64) continue;
    const pcm = Uint8Array.from(Buffer.from(b64, 'base64'));
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    cache.set(text, pcm);
    return wav(pcm);
  }
  // 429 = 무료 한도 초과
  return Response.json({ error: 'tts_failed' }, { status: lastStatus === 429 ? 429 : 502 });
}

/** 24kHz 16bit mono PCM → WAV */
function wav(pcm: Uint8Array) {
  const rate = 24000;
  const h = new DataView(new ArrayBuffer(44));
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) h.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); str(8, 'WAVE');
  str(12, 'fmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true);
  str(36, 'data'); h.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(h.buffer), 0);
  out.set(pcm, 44);
  return new Response(out, { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' } });
}
