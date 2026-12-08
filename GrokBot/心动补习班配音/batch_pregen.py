#!/usr/bin/env python3
"""固定剧情台词批量预生成 + 本地缓存。

输入 lines.json（数组），每项:
  {"id": "ch1_001", "character": "桃音", "text": "哼哼！不愧是本爱神！"}
  可选 "speech_rate" / "loudness_rate" / "pitch"

缓存键 = sha1(speaker | 影响声音的参数 | 文本)。同一角色同一句话只合成一次；
台词或音色 ID 改了会自动重新合成。manifest.json 记录 id -> 文件，供游戏按剧情行号取音频。

用法:
  python batch_pregen.py lines.json --out ./voice_cache [--dry-run] [--concurrency 2]
"""
import argparse
import hashlib
import json
import os
import sys
import threading
from concurrent.futures import ThreadPoolExecutor

import requests

from doubao_tts import load_voices, synthesize

AUDIO_PARAMS = {"format": "mp3", "sample_rate": 24000}
_lock = threading.Lock()


def cache_key(speaker, text, extra):
    payload = json.dumps({"speaker": speaker, "audio": AUDIO_PARAMS, "extra": extra, "text": text},
                         ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(payload.encode("utf-8")).hexdigest()[:20]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("lines")
    ap.add_argument("--out", default="./voice_cache")
    ap.add_argument("--dry-run", action="store_true", help="只列出将要合成的条目，不调用接口、不花钱")
    ap.add_argument("--concurrency", type=int, default=2, help="并发数；正式版默认 10 并发，建议保守")
    args = ap.parse_args()

    voices = load_voices()["characters"]
    with open(args.lines, encoding="utf-8") as f:
        lines = json.load(f)
    os.makedirs(args.out, exist_ok=True)
    manifest_path = os.path.join(args.out, "manifest.json")
    manifest = {}
    if os.path.exists(manifest_path):
        with open(manifest_path, encoding="utf-8") as f:
            manifest = json.load(f)

    jobs = []
    for ln in lines:
        ch = ln["character"]
        if ch not in voices:
            print(f"skip {ln['id']}: 未知角色 {ch}", file=sys.stderr)
            continue
        speaker = voices[ch]["speaker"]
        extra = {k: ln[k] for k in ("speech_rate", "loudness_rate", "pitch") if k in ln}
        key = cache_key(speaker, ln["text"], extra)
        fname = f"{ch}_{key}.{AUDIO_PARAMS['format']}"
        fpath = os.path.join(args.out, fname)
        manifest[ln["id"]] = {"character": ch, "speaker": speaker, "file": fname, "text": ln["text"]}
        if not (os.path.exists(fpath) and os.path.getsize(fpath) > 0):
            jobs.append((ln, speaker, extra, fpath))

    print(f"共 {len(lines)} 句，需要合成 {len(jobs)} 句，缓存命中 {len(lines) - len(jobs)} 句")
    if args.dry_run:
        for ln, speaker, _, _ in jobs:
            print(f"  would synth {ln['id']} {ln['character']} {speaker}: {ln['text']}")
        return

    session = requests.Session()  # 连接复用

    def run(job):
        ln, speaker, extra, fpath = job
        audio, logid = synthesize(ln["text"], speaker, session=session, **extra)
        tmp = fpath + ".part"
        with open(tmp, "wb") as f:
            f.write(audio)
        os.replace(tmp, fpath)
        with _lock:
            print(f"  ok {ln['id']} -> {os.path.basename(fpath)} logid={logid}")

    with ThreadPoolExecutor(max_workers=max(1, args.concurrency)) as ex:
        list(ex.map(run, jobs))  # 任一失败会抛出，已完成的文件仍保留在缓存里

    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"manifest -> {manifest_path}")


if __name__ == "__main__":
    main()
