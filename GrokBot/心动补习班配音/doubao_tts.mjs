// 豆包语音 V3 单向流式 HTTP 合成（声音复刻/音色设计的 S_ 音色）。Node >= 18（内置 fetch）。
// 环境变量：新版控制台 VOLC_TTS_API_KEY；旧版控制台 VOLC_TTS_APPID + VOLC_TTS_TOKEN
// 用法：node doubao_tts.mjs 桃音 "哼哼！不愧是本爱神！" out.mp3
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const URL_ = "https://openspeech.bytedance.com/api/v3/tts/unidirectional";
const END_OK = 20000000;
const HERE = path.dirname(fileURLToPath(import.meta.url));

export function loadVoices() {
  return JSON.parse(fs.readFileSync(path.join(HERE, "voices.json"), "utf8"));
}

export function authHeaders(resourceId = process.env.VOLC_TTS_RESOURCE_ID || "seed-icl-2.0") {
  const h = {
    "Content-Type": "application/json",
    "X-Api-Resource-Id": resourceId,
    "X-Api-Request-Id": crypto.randomUUID(),
  };
  if (process.env.VOLC_TTS_API_KEY) {
    h["X-Api-Key"] = process.env.VOLC_TTS_API_KEY;
  } else if (process.env.VOLC_TTS_APPID && process.env.VOLC_TTS_TOKEN) {
    h["X-Api-App-Id"] = process.env.VOLC_TTS_APPID;
    h["X-Api-Access-Key"] = process.env.VOLC_TTS_TOKEN;
  } else {
    throw new Error("缺少凭证：设置 VOLC_TTS_API_KEY，或同时设置 VOLC_TTS_APPID 和 VOLC_TTS_TOKEN");
  }
  return h;
}

// 从一个文本缓冲区里切出完整的 JSON 对象（兼容 NDJSON 与粘连对象）
function* drainJson(state) {
  while (true) {
    state.buf = state.buf.replace(/^\s+/, "");
    if (!state.buf) return;
    // 逐字符找配对的右花括号（忽略字符串内的括号）
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let i = 0; i < state.buf.length; i++) {
      const c = state.buf[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) return; // 对象不完整，等下一块
    yield JSON.parse(state.buf.slice(0, end + 1));
    state.buf = state.buf.slice(end + 1);
  }
}

export async function synthesize(text, speaker, { format = "mp3", sampleRate = 24000, speechRate = 0, loudnessRate = 0 } = {}) {
  const body = {
    user: { uid: "xindong-buxiban" },
    req_params: {
      text,
      speaker,
      audio_params: { format, sample_rate: sampleRate, speech_rate: speechRate, loudness_rate: loudnessRate },
    },
  };
  const resp = await fetch(URL_, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
  const logid = resp.headers.get("x-tt-logid") || "";
  if (!resp.ok) throw new Error(`HTTP ${resp.status} logid=${logid} body=${(await resp.text()).slice(0, 500)}`);

  const chunks = [];
  const state = { buf: "" };
  let finished = false;
  const decoder = new TextDecoder();
  const handle = (obj) => {
    const code = obj.code ?? 0;
    if (code === END_OK) { finished = true; return; }
    if (code !== 0) throw new Error(`TTS 错误 code=${code} message=${obj.message} logid=${logid}`);
    if (obj.data) chunks.push(Buffer.from(obj.data, "base64"));
  };
  for await (const part of resp.body) {
    state.buf += decoder.decode(part, { stream: true });
    for (const obj of drainJson(state)) handle(obj);
  }
  state.buf += decoder.decode();
  for (const obj of drainJson(state)) handle(obj);

  if (!finished) throw new Error(`流未正常结束（没收到 code=20000000） logid=${logid}`);
  if (!chunks.length) throw new Error(`没有收到音频数据 logid=${logid}`);
  return { audio: Buffer.concat(chunks), logid };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [character, text, out] = process.argv.slice(2);
  if (!character || !text || !out) {
    console.log('用法: node doubao_tts.mjs <角色名> "<文本>" <输出文件>');
    process.exit(1);
  }
  const speaker = loadVoices().characters[character].speaker;
  const { audio, logid } = await synthesize(text, speaker);
  fs.writeFileSync(out, audio);
  console.log(`ok ${character} ${speaker} -> ${out} (${audio.length} bytes) logid=${logid}`);
}
