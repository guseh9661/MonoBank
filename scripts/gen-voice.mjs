// 나레이션 음성을 Gemini TTS 로 미리 만들어 public/voice/*.mp3 로 저장한다.
//   node --env-file=.env.local scripts/gen-voice.mjs [--only id1,id2] [--force] [--batch 8]
//
// 무료 한도가 모델당 하루 10회뿐이라, 여러 문장을 한 번에 읽게 한 뒤 무음 구간에서 잘라 나눈다.
// 잘린 개수가 문장 수와 다르면 그 묶음은 버리고 다음에 다시 시도한다.
// 이미 있는 파일은 건너뛰므로 한도에 걸리면 다음 날 다시 돌리면 이어서 만든다.
// ffmpeg 가 PATH 에 있거나 FFMPEG 환경 변수로 경로를 알려 줘야 한다.
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY = process.env.GEMINI_API_KEY;
const MODELS = (process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts,gemini-3.1-flash-tts-preview').split(',').map((s) => s.trim());
const VOICE = process.env.GEMINI_TTS_VOICE || 'Fenrir';
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const OUT = new URL('../public/voice/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const STYLE = '보드게임 예능 프로그램의 진행 MC처럼 텐션 최고로 높게, 신나고 과장된 말투로, 빠르고 힘차게 외치듯 한국어로 읽어 주세요.';
const NUM_STYLE = '보드게임 예능 MC가 주사위 숫자를 발표하듯, 아주 신나고 힘차게 짧게 외쳐 주세요.';
const BATCH_RULE = '아래 줄들을 위에서부터 순서대로 하나씩 읽되, 줄과 줄 사이에는 반드시 2초 동안 완전히 조용히 쉬어 주세요. 번호나 다른 말은 덧붙이지 마세요.';

// 한자어 수 읽기 (0~99)
const D = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const hangul = (n) => (n === 0 ? '영' : n >= 10 ? (n >= 20 ? D[Math.floor(n / 10)] : '') + '십' + D[n % 10] : D[n]);

const lines = JSON.parse(readFileSync(new URL('../src/lib/voiceLines.json', import.meta.url), 'utf8'));
const jobs = Object.entries(lines).map(([id, text]) => ({ id, text, num: false }));
for (let n = 0; n <= 36; n++) jobs.push({ id: `n-${n}`, text: `${hangul(n)}!`, num: true });

const args = process.argv.slice(2);
const arg = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const only = arg('--only')?.split(',') ?? null;
const force = args.includes('--force');
const BATCH = Number(arg('--batch') || 8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileOf = (id) => new URL(`${id}.mp3`, OUT);

/** 하루 한도에 걸린 모델은 이번 실행에서 다시 부르지 않는다 */
const exhausted = new Set();

async function tts(prompt) {
  for (let attempt = 0; attempt < 4; attempt++) {
    let wait = 0;
    for (const model of MODELS) {
      if (exhausted.has(model)) continue;
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const b64 = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
        if (b64) return Buffer.from(b64, 'base64');
        console.warn(`  ${model}: 오디오 없음`);
        continue;
      }
      const body = await res.text();
      if (res.status === 429) {
        if (/PerDay/i.test(body)) { exhausted.add(model); console.warn(`  ${model}: 오늘 무료 한도 끝`); continue; }
        const m = body.match(/"retryDelay":\s*"(\d+)s"/);
        console.warn(`  ${model}: 분당 한도, ${m ? m[1] : 30}초 후 재시도`);
        wait = Math.max(wait, (m ? Number(m[1]) : 30) * 1000 + 1000);
      } else {
        console.warn(`  ${model}: ${res.status} ${body.slice(0, 200)}`);
      }
    }
    if (!wait) return null;
    await sleep(wait);
  }
  return null;
}

/** PCM 안에서 말소리 구간들 [start, end] (초) 를 찾는다 */
export function speechSegments(pcmFile, minSilence = 0.8) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', pcmFile,
    '-af', `silencedetect=noise=-40dB:d=${minSilence}`, '-f', 'null', '-'], { encoding: 'utf8' });
  const total = readFileSync(pcmFile).length / 48000;
  const segs = [];
  let cur = 0;
  for (const m of r.stderr.matchAll(/silence_(start|end): ([\d.]+)/g)) {
    const t = Number(m[2]);
    if (m[1] === 'start') { if (t - cur > 0.15) segs.push([cur, t]); }
    else cur = t;
  }
  if (total - cur > 0.15) segs.push([cur, total]);
  return segs;
}

export function encode(pcmFile, outFile, from, to) {
  const pad = 0.06;
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', pcmFile,
    ...(from != null ? ['-ss', String(Math.max(0, from - pad)), '-to', String(to + pad)] : []),
    '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
    '-b:a', '64k', outFile]);
}

/** 묶음 PCM 을 문장 수만큼 잘라 저장. 성공하면 true */
export function splitInto(pcmFile, outFiles) {
  if (outFiles.length === 1) { encode(pcmFile, outFiles[0]); return true; }
  // 무음 길이 기준을 바꿔 가며 문장 수와 딱 맞게 잘리는 값을 찾는다
  for (const d of [0.8, 1.0, 0.6, 1.3, 0.5]) {
    const segs = speechSegments(pcmFile, d);
    if (segs.length === outFiles.length) {
      segs.forEach(([a, b], i) => encode(pcmFile, outFiles[i], a, b));
      return true;
    }
    console.warn(`  무음 ${d}초 기준 ${segs.length}조각 (필요 ${outFiles.length})`);
  }
  return false;
}

async function runBatch(batch) {
  const style = batch[0].num ? NUM_STYLE : STYLE;
  const prompt = batch.length === 1
    ? `${style} 이 말만 읽으세요: ${batch[0].text}`
    : `${style} ${BATCH_RULE}\n\n${batch.map((j) => j.text).join('\n\n')}`;
  console.log(`[${batch.map((j) => j.id).join(', ')}]`);
  const pcm = await tts(prompt);
  if (!pcm) return false;
  const raw = join(tmpdir(), `monobank-voice-${process.pid}.pcm`);
  writeFileSync(raw, pcm);
  try {
    if (splitInto(raw, batch.map((j) => fileURLToPath(fileOf(j.id))))) return true;
    // 다음에 문장을 하나씩 다시 시도하도록 남겨 두고, 원본은 확인용으로 보관
    writeFileSync(join(tmpdir(), `monobank-fail-${batch[0].id}.pcm`), pcm);
    console.warn('  나누기 실패 — 이 묶음은 건너뜀 (--batch 를 줄여 다시 돌려 보세요)');
    return false;
  } finally { unlinkSync(raw); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!KEY) { console.error('GEMINI_API_KEY 가 없어요 (.env.local)'); process.exit(1); }
  const todo = jobs.filter((j) => (!only || only.includes(j.id)) && (force || !existsSync(fileOf(j.id))));
  const groups = [];
  for (const kind of [false, true]) {
    const list = todo.filter((j) => j.num === kind);
    const size = kind ? BATCH * 2 : BATCH; // 숫자는 짧아서 더 많이 묶는다
    for (let i = 0; i < list.length; i += size) groups.push(list.slice(i, i + size));
  }
  for (const g of groups) {
    if (exhausted.size === MODELS.length) break;
    await runBatch(g);
  }
  const missing = jobs.filter((j) => !existsSync(fileOf(j.id))).map((j) => j.id);
  console.log(missing.length ? `남은 것 ${missing.length}개: ${missing.join(', ')}` : '모든 음성 완성!');
  if (exhausted.size === MODELS.length && missing.length) console.log('오늘 무료 한도를 다 썼어요. 내일(태평양 시간 자정 이후) 다시 실행하면 이어서 만들어요.');
}
