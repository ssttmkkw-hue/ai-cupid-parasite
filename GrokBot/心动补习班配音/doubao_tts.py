#!/usr/bin/env python3
"""豆包语音 V3 单向流式 HTTP 合成（用于声音复刻/音色设计的 S_ 音色）。

依赖: pip install requests
环境变量（二选一鉴权方式）:
  新版控制台: VOLC_TTS_API_KEY                       -> 请求头 X-Api-Key
  旧版控制台: VOLC_TTS_APPID + VOLC_TTS_TOKEN        -> 请求头 X-Api-App-Id / X-Api-Access-Key
可选:
  VOLC_TTS_RESOURCE_ID  默认 seed-icl-2.0（声音复刻/音色设计音色）

用法:
  python doubao_tts.py 桃音 "哼哼！不愧是本爱神！" out.mp3
"""
import base64
import json
import os
import sys
import uuid

import requests

URL = "https://openspeech.bytedance.com/api/v3/tts/unidirectional"
HERE = os.path.dirname(os.path.abspath(__file__))
END_OK = 20000000  # 流结束的成功码


def load_voices(path=os.path.join(HERE, "voices.json")):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def auth_headers(resource_id=None):
    h = {
        "Content-Type": "application/json",
        "X-Api-Resource-Id": resource_id or os.environ.get("VOLC_TTS_RESOURCE_ID", "seed-icl-2.0"),
        "X-Api-Request-Id": str(uuid.uuid4()),
    }
    api_key = os.environ.get("VOLC_TTS_API_KEY")
    if api_key:
        h["X-Api-Key"] = api_key
    else:
        appid, token = os.environ.get("VOLC_TTS_APPID"), os.environ.get("VOLC_TTS_TOKEN")
        if not (appid and token):
            raise RuntimeError("缺少凭证：设置 VOLC_TTS_API_KEY，或同时设置 VOLC_TTS_APPID 和 VOLC_TTS_TOKEN")
        h["X-Api-App-Id"] = appid
        h["X-Api-Access-Key"] = token
    return h


def _iter_json_objects(lines):
    """响应是按行分隔的 JSON（NDJSON）；用 raw_decode 兼容一行里粘连多个对象的情况。"""
    dec = json.JSONDecoder()
    for line in lines:
        s = line.decode("utf-8", "replace") if isinstance(line, bytes) else line
        i = 0
        while i < len(s):
            while i < len(s) and s[i].isspace():
                i += 1
            if i >= len(s):
                break
            obj, i = dec.raw_decode(s, i)
            yield obj


def synthesize(text, speaker, *, fmt="mp3", sample_rate=24000, speech_rate=0,
               loudness_rate=0, pitch=None, session=None):
    """返回 (音频字节, logid)。失败抛异常。"""
    req_params = {
        "text": text,
        "speaker": speaker,
        "audio_params": {
            "format": fmt,
            "sample_rate": sample_rate,
            "speech_rate": speech_rate,      # [-50,100]，100=2倍速，-50=0.5倍速
            "loudness_rate": loudness_rate,  # [-50,100]
        },
    }
    if pitch is not None:  # 音调 [-12,12]，放在 additions（JSON 字符串）里
        req_params["additions"] = json.dumps({"post_process": {"pitch": int(pitch)}})
    body = {"user": {"uid": "xindong-buxiban"}, "req_params": req_params}

    sess = session or requests
    resp = sess.post(URL, headers=auth_headers(), json=body, stream=True, timeout=60)
    logid = resp.headers.get("X-Tt-Logid", "")
    if resp.status_code != 200:
        raise RuntimeError(f"HTTP {resp.status_code} logid={logid} body={resp.text[:500]}")

    chunks, finished = [], False
    for obj in _iter_json_objects(resp.iter_lines()):
        code = obj.get("code", 0)
        if code == END_OK:
            finished = True
            break
        if code != 0:
            raise RuntimeError(f"TTS 错误 code={code} message={obj.get('message')} logid={logid}")
        if obj.get("data"):
            chunks.append(base64.b64decode(obj["data"]))
    if not finished:
        raise RuntimeError(f"流未正常结束（没收到 code=20000000） logid={logid}")
    if not chunks:
        raise RuntimeError(f"没有收到音频数据 logid={logid}")
    return b"".join(chunks), logid


def main():
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    character, text, out = sys.argv[1:4]
    voices = load_voices()
    speaker = voices["characters"][character]["speaker"]
    audio, logid = synthesize(text, speaker)
    with open(out, "wb") as f:
        f.write(audio)
    print(f"ok {character} {speaker} -> {out} ({len(audio)} bytes) logid={logid}")


if __name__ == "__main__":
    main()
