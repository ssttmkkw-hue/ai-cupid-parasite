# 《心动补习班》角色音色与豆包语音合成（TTS）调用指南（给 AI 看）

> 适用对象：接手《心动补习班》（仓库 `ssttmkkw-hue/ai-cupid-parasite`）配音/语音功能的 AI 编码代理。
> 平台：火山引擎（国内站）豆包语音，新版控制台，项目 `default`。
> 文档日期：2026-12-08（JST）。官方接口文档会更新，调用前请再核对下文引用的官方链接。
> 本文不含任何手机号、API Key、Access Token。凭证只从环境变量读取。

---

## 0. 30 秒结论

1. **角色音色 = 控制台「我的音色 → 预付费」里的槽位**，槽位 ID 形如 `S_xxxxxxxxx`，就是 API 里的 `speaker`（旧接口叫 `voice_type`）。角色→ID 映射见第 1 节和 `voices.json`。
2. **合成接口推荐用 V3 单向流式 HTTP**：`POST https://openspeech.bytedance.com/api/v3/tts/unidirectional`。
3. **这些自定义音色（声音复刻/音色设计）要用资源 ID `X-Api-Resource-Id: seed-icl-2.0`**，不要用 `seed-tts-2.0`（那是官方预置 2.0 音色）。
4. **鉴权**：新版控制台用 `X-Api-Key`；旧版控制台用 `X-Api-App-Id` + `X-Api-Access-Key`。
5. **响应是按行分隔的 JSON 流（NDJSON）**：`code=0` 且有 `data` 的行是 base64 音频块，按顺序拼接；`code=20000000` 表示合成结束。不要直接 `response.json()`。
6. **目前控制台显示语音服务「未开通」**，也还没有创建 API Key。正式 API 调用前需要开通服务、创建 API Key，**这两步都要先得到 kk 同意**。
7. 同一角色永远用同一个音色 ID，不随场景随机换音色（声线卡 V0.13「制作」要求）。

---

## 1. 角色音色表

全部位于：新版控制台 → 音色库 → **我的音色 → 预付费**。类型：音色设计（文生音色）。
共 **12 个预付费槽位 × 每个 15 次设计/复刻次数**；后付费音色 0 个。

| 编号 | 角色 | 槽位 ID = `speaker` | 「我的音色」状态 | 说明 |
|---|---|---|---|---|
| 000 | 桃音（独立女主） | `S_bVrKvEEn2` | ✅ 已命名「桃音」 | 保存的是 **桃音v2 效果3** |
| F02 | 唐可可 | `S_3LSJvEEn2` | ✅ 已命名「唐可可」 | 保存的是槽位里最后一次生成的设计；**具体是试听里的第几段未核实** |
| F06 | 温宁 | `S_t8cJvEEn2` | ✅ 已命名「温宁」 | 保存的是槽位里最后一次生成的设计；**具体是第几段未核实**。温宁取代已删除的角色「乔奕」，乔奕的旧试听不要再用 |
| F11 | 白映月 | `S_t6FIvEEn2` | ⬜ 已设计，未选定、未命名 | 利落版（活动策划），kk 尚未挑选 |
| F01 | 苏糖 | `S_XDAJvEEn2` | ⬜ 已设计，未命名 | kk 尚未反馈 |
| F08 | 阮梨 | `S_n1UIvEEn2` | ⬜ 已设计，未命名 | kk 尚未反馈 |
| M01 | 陈默 | `S_dO3IvEEn2` | ⬜ 已设计，未命名 | kk 尚未挑选 |
| M02 | 顾言川 | `S_VuIHvEEn2` | ⬜ 已设计，未命名 | kk 尚未挑选 |
| M03 | 陆阳 | `S_XvsHvEEn2` | ⬜ 已设计，未命名 | kk 尚未挑选 |
| M04 | 许知远 | `S_ZwcHvEEn2` | ⬜ 已设计，未命名 | kk 尚未挑选 |
| M05 | 沈一舟 | `S_ZuFGvEEn2` | ⬜ 已设计，未命名 | kk 尚未挑选 |
| — | （桃音v3 实验） | `S_bNjIvEEn2` | 实验，未保存 | **不要当作桃音使用** |

**必须理解的槽位规则**
- 一个槽位**永远只保存它最后一次生成的设计**。在同一槽位重新生成（重新设计/复刻）会**覆盖**之前的设计，之前的效果无法从槽位找回。
- 「保存到我的音色」只能在**同一次设计会话**里对刚生成的 2–3 个效果操作；页面刷新后效果面板就没了。
- 「命名」只是在「我的音色」里用「编辑音色信息」改名字，**不会改变槽位里的声音**。所以唐可可、温宁虽然已经命名，仍需在服务开通后用 API 合成一句，确认存进去的就是 kk 喜欢的那段。
- 想做「围绕某段效果的变体」时，**换一个空槽位**生成，避免覆盖已保存的音色。
- 「启用/激活音色」（声音复刻文档里的固定操作）之后**不能再训练/设计**该槽位，非必须，不要点。

控制台页面：
- 音色设计：`https://console.volcengine.com/speech/new/experience/timbre?projectName=default`
- 我的音色：`https://console.volcengine.com/speech/new/voices?projectName=default`

---

## 2. 每个角色的声线设定与设计提示词

来源：仓库 `chatgpt/美术/V0.13_全员声线卡与生声提示词.md`（V0.13，正式阵容）。
全局要求：**标准中文普通话，日系恋爱 Galgame 演绎；女性可爱优先，男性年轻低沉磁性优先。**

> 说明：「声线卡原文」是 V0.13 的设定；「实际提交」是在音色设计页面实际填入的提示词（桃音、温宁、白映月有 kk 后来给的修改版）。其余角色按声线卡原文生成。

### 000 桃音（独立女主）— `S_bVrKvEEn2`
- 声线卡原文：高音幼女系Q版精灵萌音，清脆甜美、软糯灵动，少量可爱鼻音与奶音，元气俏皮，语速中快，情绪起伏丰富，擅长得意、吐槽、撒娇、炸毛和委屈。高音不刺耳，吐字清晰，不使用过重婴儿发音。神圣形态保留萌音故作威严，可加轻混响；成年实体形态保留辨识度，降低音高与夸张程度，浪漫场景使用成年声线。
- 实际提交（kk 重设计版，已压缩到 200 字内）：
  > 高音幼女系萌音，日系二次元Q版小精灵声线。清脆甜美、软糯灵动，带少量鼻音和奶音，元气俏皮。像贪吃爱吐槽、偶尔自以为是的小爱神，语速轻快，语调起伏丰富，情绪外露：得意时神气十足，生气可爱没有威慑力，撒娇软糯，委屈略带哭腔，认真时柔软真诚。萌感优先，标准中文普通话，吐字清晰，高音不尖锐，不机械，不过重婴儿腔。
- 试音：哼哼！不愧是本爱神！／布丁！我要最大的那个！／喂喂喂！你有没有在听呀！／本爱神明明已经很努力了嘛……
- 成年形态试音：这次……不用变回去了。／明天也想和你一起吃饭，后天也想，以后也是。

### F02 唐可可（26 岁）— `S_3LSJvEEn2`
- 声线卡原文：年轻成年女性，软萌甜美的恋爱系声线，圆润柔和，轻微气息感和自然笑意。语速中等，温柔有礼，语尾轻扬，谈到浪漫、甜品、少女漫画时充满期待，偶尔害羞慌张。不幼稚，不刻意夹嗓。
- kk 评价：「唐可可的声音我非常认同」。
- 试音：难道这就是漫画里说的命运般的相遇？……啊！您的手没事吧？

### F06 温宁（28 岁，取代乔奕）— `S_t8cJvEEn2`
- 声线卡原文：日系二次元清冷知性少女音，年轻成年女性声线。清澈细腻柔美，中高音，少许空灵感与自然甜度。平时冷静认真，语速适中偏慢，情绪起伏较小却不冷漠。一本正经地说出天然呆的话。恋爱话题或直球赞美时声音明显柔软，短暂停顿、轻微慌乱、傲娇嘴硬，形成反差萌。可爱优先，避免厚重御姐音、播音腔、机械朗读。
- 实际提交：
  > 日系二次元清冷知性少女音，年轻成年女性。音色清澈细腻柔美，中高音，带少许空灵感和自然甜度。平时冷静认真，语速适中偏慢，情绪起伏小但不冷漠，天然呆，常一本正经说出意外的话。遇到恋爱话题或直球夸奖时声音明显变软，短暂停顿、轻微慌乱、傲娇嘴硬，反差萌。可爱优先于成熟，不要厚重御姐音、播音腔和机械朗读。标准中文普通话，日系恋爱Galgame女主角质感。
- kk 评价：「温宁的不错，保存」。
- 试音：喜欢一个人，和喜欢一本书，有什么区别？／……请不要突然说这种话。／根据我的研究，先表白的人就输了。／其实……我今天只是想见你。

### F11 白映月（24 岁，活动策划）— `S_t6FIvEEn2`
- 声线卡原文（旧，偏慵懒）：成年女性，软糯慵懒猫系可爱音，中音，轻柔温润，少量自然气息。语速偏慢，停顿自然，放松而略带距离感，偶尔一本正经的冷幽默。工作时清晰利落，熟悉后声音更软，主动表达想陪伴的心意。可爱但不含糊，不全程困倦，不夹嗓。
- kk 修改要求：「更加利落一些，人家是活动策划，不是慵懒的感觉。」
- 实际提交（利落版）：
  > 24岁成年女性，干练利落的可爱系中音，清晰明快，轻柔温润带少量自然气息。活动策划，工作时语速中等偏快，咬字干脆，条理清楚，自信有主见；私下放松时声音变软，偶尔一本正经的冷幽默，熟悉后主动表达想陪伴的心意。可爱但不含糊，不慵懒，不困倦，不拖音，不夹嗓，不播音腔。标准中文普通话，日系恋爱Galgame质感。
- 试音：有没有可以直接跳到相处很舒服的阶段的恋爱？／可以跳过吗？／……今天也没有别的安排。

### F01 苏糖（22 岁）— `S_XDAJvEEn2`
- 声线卡原文：阳光清脆的成年少女感声线，明亮通透，青春活力和自然笑意，语速略快，兴奋时音调自然起伏，像热爱旅行与分享新鲜事物的开朗女孩。亲切可爱，不做作，不尖叫，认真时能安静下来。
- 试音：老板老板！你看这张照片！是不是超级好看？

### F08 阮梨（24 岁）— `S_n1UIvEEn2`
- 声线卡原文：成年女性，温暖明亮、亲和力强的治愈系甜美声线，自然带笑，柔和清澈，语调轻快，真诚热情的年轻咖啡师。表达喜欢时直接自然，不刻意挑逗；真正害羞时短暂停顿。可爱舒适，有生活感。
- 试音：哇，你居然还记得我喜欢这个！好开心！喜欢你哦！

### M01 陈默（25 岁）— `S_dO3IvEEn2`
- 声线卡原文：25岁青年男性，干净清冷的中低音，略带磁性，音色清晰内敛。日常语速中慢，短句，语气平静，略有社交拘谨感；谈到游戏和技术时流畅自信，指导新手时耐心可靠。害羞时短暂停顿，偶尔自然冷幽默。不机械，不故意压嗓。标准中文普通话。
- 试音：没事，我教你。新手又不是故意不会的。……嗯？就我们两个人？

### M02 顾言川（27 岁）— `S_VuIHvEEn2`
- 声线卡原文：27岁青年男性，成熟沉稳的磁性低音，音色醇厚干净，胸腔共鸣自然。咬字清晰，语速稳定，表达有条理，自信礼貌而不强势。讨论感情时偶尔迟疑，形成理性精英的反差。避免霸道总裁腔和播音腔。标准中文普通话。
- 试音：根据目前的情况，我整理了三种可能性。……你是说，直接问她就可以了？

### M03 陆阳（24 岁）— `S_XvsHvEEn2`
- 声线卡原文：24岁青年男性，阳光爽朗的中低音磁性声线，声音结实、有弹性，低音中带明亮感。语速略快，直接自信，笑声自然，偶尔有一点臭美和得意。指导他人时耐心友善，尴尬时短暂慌乱。不粗犷，不油腻，不夸张耍帅。标准中文普通话。
- 试音：这张照片构图还不错，不过……你怎么连我的脸都没拍进去？

### M04 许知远（26 岁）— `S_ZwcHvEEn2`
- 声线卡原文：26岁青年男性，温柔治愈的磁性中低音，音色温润醇和，带轻微自然笑意。语速舒缓，耐心礼貌，给人可靠和被照顾的感觉。温柔但不软弱，表达立场时坚定清晰，害羞时略微迟疑。避免客服腔和刻意暧昧的气泡音。标准中文普通话。
- 试音：我都可以，你喜欢就好。……一定要我选的话，其实我挺喜欢草莓的。

### M05 沈一舟（26 岁）— `S_ZuFGvEEn2`
- 声线卡原文：26岁青年男性，慵懒松弛的文艺系低音，低沉柔和，带少量自然气息感。语速偏慢，停顿自然，简洁但有温度，像习惯独处的年轻插画师。偶尔淡淡笑意和不经意的幽默，认真时清晰真诚。不冷漠，不含糊，不过度使用气泡音。标准中文普通话。
- 试音：不用特意找话题。就这样坐着，也挺好的。……下次还来吗？

### 已删除角色
- 乔奕、宋眠：V0.13 正式阵容中已不存在（`CURRENT.md`：旧F04/F09退役）。乔奕的槽位现在是温宁；宋眠的槽位现在是白映月（利落版）。

---

## 3. 用这些音色调用豆包语音合成（API）

### 3.1 调用前的准备（需要 kk 同意）

| 步骤 | 在哪里 | 状态 / 注意 |
|---|---|---|
| 开通服务 | 新版控制台 → 开通管理 `https://console.volcengine.com/speech/new/setting/activate?projectName=default` | 目前显示**未开通**。开通可能涉及试用转正式/后付费，**先问 kk** |
| 领取免费试用额度 | 同上 | 官方说明：试用额度需在控制台手动点击【试用】领取 |
| 创建 API Key | 新版控制台 → API Key 管理 `https://console.volcengine.com/speech/new/setting/apikeys?projectName=default` | 新版控制台推荐用 API Key 鉴权 |
| （旧版）创建应用拿 App ID / Access Token | 旧版控制台 `https://console.volcengine.com/speech/app` | 只有旧版鉴权方式需要 |

来源：控制台使用 FAQ Q1 <https://docs.volcengine.com/docs/doubao-voice/console-usage-faq?lang=zh>

### 3.2 接口一览

| 接口 | 协议 | 地址 | 适用 |
|---|---|---|---|
| **V3 单向流式 HTTP（推荐）** | HTTP Chunked，NDJSON | `POST https://openspeech.bytedance.com/api/v3/tts/unidirectional` | 一次提交整句，流式返回音频。预生成、动态聊天单句都够用 |
| V3 单向流式 SSE | HTTP SSE | `POST https://openspeech.bytedance.com/api/v3/tts/unidirectional/sse` | 同上，SSE 格式（`event: 352` 音频、`event: 152` 结束） |
| V3 WebSocket 单向流式 | WSS | `wss://openspeech.bytedance.com/api/v3/tts/unidirectional/stream` | 一次输入，流式输出 |
| V3 WebSocket 双向流式 | WSS，**自定义二进制帧协议** | `wss://openspeech.bytedance.com/api/v3/tts/bidirection` | LLM 边生成边合成的实时对话；需实现 StartConnection→StartSession→TaskRequest→FinishSession 事件帧 |
| V1 HTTP 非流式（不推荐） | HTTP | `POST https://openspeech.bytedance.com/api/v1/tts` | 官方标注「不推荐」；`Authorization: Bearer;${token}`（分号分隔），`app.cluster`，`audio.voice_type`，成功码 `3000` |
| 语音合成大模型 3.0 接口 | HTTPS JSONL | `POST https://voice.cn-beijing.volces.com/api/v3/text-to-speech/{voice_id}/streaming` | 文档写「仅支持语音合成大模型 3.0 音色」。**能否用于音色设计的 S_ 音色：官方未明确，未验证** |

来源：
- V3 HTTP Chunked/SSE：<https://docs.volcengine.com/docs/doubao-voice/http-chunked-sse-unidirectional-streaming-v3?lang=zh>
- V3 单向流式 HTTP（新版页面）：<https://docs.volcengine.com/docs/doubao-voice/unidirectional-streaming-text-to-speech-http?lang=zh>
- V3 WebSocket 单向：<https://docs.volcengine.com/docs/doubao-voice/unidirectional-streaming-text-to-speech-websocket?lang=zh>
- V3 WebSocket 双向：<https://www.volcengine.com/docs/6561/1329505>
- V1 HTTP（不推荐）：<https://docs.volcengine.com/docs/doubao-voice/http-one-timecompositenon-streaming-interface-v1-not-recommended?lang=zh>
- 音色设计 API（含「设计成功后调用 V3 合成接口」说明）：<http://docs.volcengine.com/docs/doubao-voice/sound-design-api?lang=zh>

### 3.3 资源 ID（`X-Api-Resource-Id`）：音色设计的音色用哪个？

- 官方音色设计文档原文要点：「音色设计成功后，您需要调用大模型语音合成 V3 版本接口」；V3 接口通过 `X-Api-Resource-Id` 选择版本：
  - `seed-icl-1.0` / `seed-icl-1.0-concurr`：声音复刻 ICL 1.0
  - `seed-icl-2.0`：声音复刻 ICL 2.0
- 音色设计产品简介：「生成的音色 ID 可直接用于声音复刻合成与长文本合成，推理接口无需变更；存量客户还可复用已购音色槽位的剩余次数进行音色设计」。
- 计费文档：音色槽位「可用于豆包声音复刻模型2.0、豆包语音合成模型3.0、……、音色设计……」。

**结论（给 AI 的做法）**：先用 **`seed-icl-2.0`** 试。若报 `55000000 resource ID is mismatched with speaker related resource`，再依次试 `seed-icl-1.0`。官方没有单独写明「音色设计音色 = seed-icl-2.0」，这一点属于推断，需首次实测确认。
**不要**用 `seed-tts-2.0`（官方预置 2.0 音色）去调 S_ 音色。

### 3.4 请求头

| Header | 新版控制台 | 旧版控制台 | 说明 |
|---|---|---|---|
| `Content-Type` | `application/json` | `application/json` | |
| `X-Api-Key` | ✅ 必选 | — | 新版控制台 API Key |
| `X-Api-App-Id` | — | ✅ 必选 | App ID（音色设计接口页写的是 `X-Api-App-Key`，V3 合成接口页写的是 `X-Api-App-Id`；合成时按 V3 合成页用 `X-Api-App-Id`） |
| `X-Api-Access-Key` | — | ✅ 必选 | Access Token |
| `X-Api-Resource-Id` | ✅ 必选 | ✅ 必选 | 音色设计/复刻音色：`seed-icl-2.0` |
| `X-Api-Request-Id` | 建议 | 建议 | 随机 UUID |
| `X-Control-Require-Usage-Tokens-Return` | 可选 | 可选 | 设为 `*` 时，结束行会带 `usage.text_words`（计费字符数） |

### 3.5 请求体（V3 单向流式 HTTP）

```json
{
  "user": { "uid": "xindong-buxiban" },
  "req_params": {
    "text": "哼哼！不愧是本爱神！",
    "speaker": "S_bVrKvEEn2",
    "audio_params": {
      "format": "mp3",
      "sample_rate": 24000,
      "speech_rate": 0,
      "loudness_rate": 0
    }
  }
}
```

常用字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `req_params.text` | string | 要合成的文本（必选） |
| `req_params.speaker` | string | 音色 ID，这里填槽位 `S_...`（必选） |
| `req_params.audio_params.format` | string | `mp3`（默认）/ `pcm` / `ogg_opus` / `wav`。流式播放推荐 pcm |
| `req_params.audio_params.sample_rate` | int | 默认 24000；可选 8000/16000/22050/24000/32000/44100/48000（ogg_opus 只支持 48000） |
| `req_params.audio_params.bit_rate` | int | mp3 默认 64000，可选 64000/160000 |
| `req_params.audio_params.speech_rate` | int | 语速 [-50,100]，0 默认，100=2 倍速，-50=0.5 倍速 |
| `req_params.audio_params.loudness_rate` | int | 音量 [-50,100] |
| `req_params.additions` | **JSON 字符串** | 附加参数，需先序列化成字符串，例如 `"{\"post_process\":{\"pitch\":2}}"` |
| `additions.post_process.pitch` | int | 音调 [-12,12] |
| `additions.silence_duration` | int | 整段文本末尾追加静音，0–30000 ms |
| `req_params.model` | string | 仅声音复刻 2.0 生效：`seed-tts-2.0-standard`（默认，低延迟）/ `seed-tts-2.0-expressive`（表现力增强，支持语音指令，但「存在效果抽卡」） |
| `additions.context_texts` | string[] | 语音指令，如 `["你能用骄傲的语气来说话吗？"]`。文档：仅适用于语音合成 2.0 音色和**声音复刻 2.0 的表现力增强版本**；只有第一个值有效；不计费 |
| `req_params.audio_params.emotion` / `emotion_scale` | string / number | 多情感音色用；**自定义设计音色是否支持：文档未说明** |
| SSML（`ssml` 字段） | string | 旧版 V3 文档：声音复刻 2.0（icl 2.0）音色**暂不支持** SSML；新版页面写「仅中英文音色支持」。**按不支持处理**，用标点控制停顿 |
| `tone_fidelity` | bool | 还原模式，仅声音复刻 2.0；针对上传的参考音频，音色设计没有参考音频，**不建议依赖** |
| `enable_subtitle` | bool | 返回字级时间戳（TTS2.0、ICL2.0 生效），可用于口型/字幕同步 |

单次文本长度：V3 文档只给了错误码 `40402003`「提交文本长度超过限制」，没写具体上限；V1 文档写 1024 字节（UTF-8）并建议少于 300 字符。Galgame 单句台词远小于此，长段落请按句拆分。

### 3.6 响应与解码

HTTP 200 时，响应体是逐行 JSON：

```text
{"code":0,"message":"","data":"<base64 音频块 1>"}
{"code":0,"message":"","data":"<base64 音频块 2>"}
{"code":0,"message":"","data":null,"sentence":{"text":"…","words":[…]}}
{"code":20000000,"message":"ok","data":null}
```

规则：
1. 逐行解析 JSON（可能出现一行多个对象或半行，需做缓冲/增量解析）。
2. `code == 0` 且 `data` 非空 → base64 解码，按顺序拼接。
3. `code == 20000000` → 正常结束。
4. 其它非 0 → 错误。
5. 响应头 `X-Tt-Logid` 要记录下来，排查问题时提供给官方。

### 3.7 错误码（节选，V3 单向流式）

| code | 含义 | 处理 |
|---|---|---|
| 20000000 | 合成结束（成功） | 正常 |
| 40402003 | 文本长度超过限制 | 拆句 |
| 45000000 | payload 解析失败 / `quota exceeded for types: concurrency` 超并发 | 检查 JSON；降低并发或增购 |
| 45000001 | 参数错误，如 `speaker not found`、`InvalidModel` | 检查 speaker / model |
| 45002000 | `TTS invalid speaker`，speaker 为空 | 填音色 ID |
| 45002001 | `No readable text!` | 文本为空或只有标点/emoji |
| 55000000 | 服务端错误；或 `resource ID is mismatched with speaker related resource` | 后者：检查服务是否开通、`X-Api-Resource-Id` 是否与音色匹配（S_ 用 seed-icl-*）、音色 ID 是否正确 |

来源：错误码查询 <http://docs.volcengine.com/docs/doubao-voice/error-code-query-1?lang=zh>

V1 旧接口错误码：`3000` 成功、`3003` 并发超限、`3010` 文本超长、`3050` 音色不存在；`quota exceeded for types: …_lifetime` 表示试用额度用完。

### 3.8 并发与限制
- 大模型声音复刻：正式版默认 **10 并发**，超出按 100 元/并发/月增购。批量预生成建议并发 2–3。
- 服务端 keep-alive 约 1 分钟，建议用连接复用（Python `requests.Session`、Node 默认 keep-alive）。

### 3.9 计费（国内站，2026-12 文档）

| 项目 | 价格 |
|---|---|
| 预付费音色槽位（0–50 个档） | 138 元/音色（kk 已有 12 个预付费槽位） |
| 豆包声音复刻模型 2.0 合成 | 后付费 3 元/万字符；资源包 10 万字 28 元（2.8 元/万字符）起 |
| 豆包语音合成模型 3.0 | 后付费 1.5 元/万字符；资源包 20 万字 29.4 元 |
| 免费试用额度 | 语音合成 3.0、语音合成 2.0、声音复刻 2.0 **各 20,000 字符**，有效期半年，需在控制台手动领取 |

- 字符计算（2.0/复刻）：1 个汉字 = 1 字符；字母、标点、空格也各算 1 字符。（注意：3.0 文档的规则是汉字算 2 字符。）
- 扣费顺序：预付费资源包 → 后付费。免费试用额度用完后，**如果已开通正式版会自动进入后付费**——所以任何批量合成前都要先问 kk。
- 控制台体验中心里看到的「20,000 字数」是语音合成 3.0 的赠送。**用 S_ 音色走 `seed-icl-2.0` 合成时，扣的是「声音复刻 2.0」的额度；TTS 3.0 的赠送能否抵扣，官方未说明**，首次调用后到「我的资源/用量统计」核对。

来源：计费概述 <https://docs.volcengine.com/docs/doubao-voice/billing-overview?lang=zh>；计费说明 <https://docs.volcengine.com/docs/6561/1359370>

### 3.10 代码示例

配套文件（与本文一起放在 `D:\AI-Space\心动补习班配音\`）：
- `voices.json`：角色 → speaker 映射（含状态标记）
- `doubao_tts.py`：Python 单句合成
- `doubao_tts.mjs`：Node（≥18）单句合成
- `batch_pregen.py` + `lines.sample.json`：固定台词批量预生成 + 缓存

环境变量（任选一种鉴权）：
```bash
# 新版控制台
export VOLC_TTS_API_KEY=...
# 或旧版控制台
export VOLC_TTS_APPID=...
export VOLC_TTS_TOKEN=...
# 可选，默认 seed-icl-2.0
export VOLC_TTS_RESOURCE_ID=seed-icl-2.0
```

**curl（最小）**
```bash
curl -sN -X POST 'https://openspeech.bytedance.com/api/v3/tts/unidirectional' \
  -H "X-Api-Key: $VOLC_TTS_API_KEY" \
  -H 'X-Api-Resource-Id: seed-icl-2.0' \
  -H "X-Api-Request-Id: $(uuidgen)" \
  -H 'Content-Type: application/json' \
  -d '{"req_params":{"text":"哼哼！不愧是本爱神！","speaker":"S_bVrKvEEn2","audio_params":{"format":"mp3","sample_rate":24000}}}' \
  -o /tmp/out.ndjson
# 再逐行解析 /tmp/out.ndjson，拼接 base64 的 data
```

**Python（核心逻辑，完整见 `doubao_tts.py`）**
```python
import base64, json, os, uuid, requests

URL = "https://openspeech.bytedance.com/api/v3/tts/unidirectional"

def auth_headers():
    h = {"Content-Type": "application/json",
         "X-Api-Resource-Id": os.environ.get("VOLC_TTS_RESOURCE_ID", "seed-icl-2.0"),
         "X-Api-Request-Id": str(uuid.uuid4())}
    if os.environ.get("VOLC_TTS_API_KEY"):
        h["X-Api-Key"] = os.environ["VOLC_TTS_API_KEY"]
    else:
        h["X-Api-App-Id"] = os.environ["VOLC_TTS_APPID"]
        h["X-Api-Access-Key"] = os.environ["VOLC_TTS_TOKEN"]
    return h

def synthesize(text, speaker):
    body = {"user": {"uid": "xindong-buxiban"},
            "req_params": {"text": text, "speaker": speaker,
                           "audio_params": {"format": "mp3", "sample_rate": 24000}}}
    r = requests.post(URL, headers=auth_headers(), json=body, stream=True, timeout=60)
    r.raise_for_status()
    audio = b""
    for line in r.iter_lines():
        if not line.strip():
            continue
        obj = json.loads(line)
        if obj.get("code") == 20000000:      # 结束
            break
        if obj.get("code", 0) != 0:          # 错误
            raise RuntimeError(f"{obj.get('code')} {obj.get('message')} logid={r.headers.get('X-Tt-Logid')}")
        if obj.get("data"):
            audio += base64.b64decode(obj["data"])
    return audio
```

**Node ≥18（核心逻辑，完整见 `doubao_tts.mjs`）**
```js
const resp = await fetch("https://openspeech.bytedance.com/api/v3/tts/unidirectional", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Api-Key": process.env.VOLC_TTS_API_KEY,          // 或 X-Api-App-Id + X-Api-Access-Key
    "X-Api-Resource-Id": process.env.VOLC_TTS_RESOURCE_ID || "seed-icl-2.0",
    "X-Api-Request-Id": crypto.randomUUID(),
  },
  body: JSON.stringify({ req_params: { text, speaker, audio_params: { format: "mp3", sample_rate: 24000 } } }),
});
const raw = await resp.text();          // NDJSON，不能 resp.json()
const chunks = [];
for (const line of raw.split("\n")) {
  if (!line.trim()) continue;
  const o = JSON.parse(line);
  if (o.code === 20000000) break;
  if (o.code && o.code !== 0) throw new Error(`${o.code} ${o.message}`);
  if (o.data) chunks.push(Buffer.from(o.data, "base64"));
}
const audio = Buffer.concat(chunks);
```

**批量预生成固定剧情台词（模式）**
1. 从剧本导出台词表 `lines.json`：`[{"id":"ch1_001","character":"桃音","text":"…"}, …]`。
2. 对每句算缓存键 `sha1(speaker + 音频参数 + 语速/音调 + 文本)`，文件名 `{角色}_{键}.mp3`。
3. 文件已存在且非空 → 跳过；否则调用合成，写临时文件后原子重命名。
4. 输出 `manifest.json`：`id → {character, speaker, file}`，游戏按剧情行号取音频。
5. 先 `--dry-run` 看要合成多少句、多少字，报给 kk 确认后再真正调用。

```bash
python batch_pregen.py lines.json --out ./voice_cache --dry-run
python batch_pregen.py lines.json --out ./voice_cache --concurrency 2
```

**接入游戏的建议架构**（仓库 `chatgpt/08_技术架构.md`：Node 后端调用外部 LLM/TTS，API 密钥只在后端）
- 固定剧情：构建时预生成，放静态资源（或对象存储），前端直接播放。
- 动态咨询/AI 对话：前端把「角色 + 文本」发给 Node 后端 `/api/tts`，后端查 `voices.json` 得到 speaker，先查缓存（同角色同文本），未命中再调豆包，返回音频并写入缓存。
- 浏览器自动播放限制（尤其微信内置浏览器）：需要用户点击后才能播放；失败时降级为只显示字幕。

---

## 4. 音色设计 API（可选：用 API 重新设计音色）

控制台上做的音色设计也有 API：
`POST https://openspeech.bytedance.com/api/v3/tts/voice_design`（另一页面给的是 `https://voice.cn-beijing.volces.com/api/v3/tts/voice_design`）

```json
{
  "speaker_id": "S_*******",
  "text": "试听文本，最多 300 字",
  "prompt": { "text_prompt": "文本提示词，最多 200 字" },
  "language": 0
}
```
- 请求头：`X-Api-Key`（新版）或 `X-Api-App-Key` + `X-Api-Access-Key`（旧版），`X-Api-Request-Id`。
- 返回：`status`（2 成功 / 4 已激活，可合成）、`available_training_times`（剩余次数）、`demo_audio`（试听 URL，**1 小时有效**）。
- 错误码：`45001001` 参数有误；`45001123` 达到设计次数上限；`55001308` 设计失败。
- **每次调用消耗该槽位一次设计次数，并覆盖槽位里原有的设计。未经 kk 同意不要调用。**

---

## 5. 技巧

### 5.1 音色设计（控制台）经验
- 提示词（文生音色）**最多 200 字**；试听文本**最多 300 字**。kk 的长描述要先压缩，保留：年龄性别 → 音色质感 → 语速语调 → 性格 → 情绪表现 → 禁止项（不要××）。
- 按钮「生成音色 消耗一次复刻次数」：每次生成消耗该槽位 1 次（共 15 次），一次返回 **2–3 个效果**。
- 「保存到我的音色」只在同一设计会话有效；刷新后只能对槽位改名（= 保存最后一次设计）。
- 没有「基于这个效果微调」功能，只有重新生成；重新生成结果会和之前略有不同。
- 试听音频是带签名的 `bytespeech.com` 链接，会过期（API 文档：1 小时）；浏览器里常播放失败（ERR_CONNECTION_CLOSED）。做法：从控制台日志里取 URL，在服务器上用 curl 下载保存。
- 控制台页面加载慢（常 30–90 秒），偶发超时。
- 合并试听：ffmpeg concat，每段之间插 1 秒静音，输出 128k mp3。
- 提示词写法：多写「不要」来排除不想要的风格（如 不慵懒、不拖音、不播音腔、不要厚重御姐音），并写明身份（如「活动策划」）帮助模型定调。

### 5.2 Galgame 台词的语音指导
- 停顿：用省略号「……」表示停顿/犹豫（温宁的慌乱、害羞），用「——」表示被打断。SSML 对复刻音色不可用，靠标点。
- 短句优先：一句一情绪，长段拆成多句分别合成，拼接时加 300–800 ms 静音。
- 情绪：文本本身带情绪词和语气词（哼哼、嘛、呀、啦）比调参数更自然；需要整体快慢时用 `speech_rate` 小幅调整（如 ±10）。
- 语音指令 `context_texts`（如「用害羞的语气说」）只在复刻 2.0 表现力增强版可用，且有「抽卡」现象，先小样测试。
- 一致性：**一个角色固定一个 speaker**，不随场景随机换；桃音的「成年实体形态」如需另一种声线，要单独设计并单独绑定 ID，不能临时换。
- 固定剧情预生成并缓存；动态咨询实时 TTS；群聊点击播放（声线卡「制作」）。
- 先试听「角色差异」和「长时间耐听度」，再绑定稳定 voice ID。

### 5.3 AI 代理调用前检查清单
- [ ] kk 是否同意开通语音服务 / 创建 API Key / 任何可能产生费用的调用？（未同意就不做）
- [ ] 凭证是否只在后端/环境变量里？绝不写进前端、仓库或文档。
- [ ] 角色 → speaker 映射是否用 `voices.json`？是否误用了 `S_bNjIvEEn2`（桃音v3 实验）？
- [ ] 该角色的音色是否已被 kk 选定？（白映月、苏糖、阮梨、5 男尚未选定）
- [ ] `X-Api-Resource-Id` 是否为 `seed-icl-2.0`？
- [ ] 先用一句很短的文本测试（几十字以内），记录 `X-Tt-Logid`，确认有声音、确认额度扣在哪个商品。
- [ ] 批量任务先 `--dry-run`，估算字符数，报给 kk。
- [ ] 唐可可、温宁：合成一句后请 kk 确认存入的是喜欢的那段。

---

## 6. 官方文档链接（本文核对过的）
- 音色设计 API：<http://docs.volcengine.com/docs/doubao-voice/sound-design-api?lang=zh> ／ <https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-voice-design-api?lang=zh>
- V3 单向流式 HTTP：<https://docs.volcengine.com/docs/doubao-voice/unidirectional-streaming-text-to-speech-http?lang=zh>
- V3 HTTP Chunked/SSE：<https://docs.volcengine.com/docs/doubao-voice/http-chunked-sse-unidirectional-streaming-v3?lang=zh>
- V3 WebSocket 单向：<https://docs.volcengine.com/docs/doubao-voice/unidirectional-streaming-text-to-speech-websocket?lang=zh>
- V3 WebSocket 双向：<https://www.volcengine.com/docs/6561/1329505>
- V1 HTTP（不推荐）：<https://docs.volcengine.com/docs/doubao-voice/http-one-timecompositenon-streaming-interface-v1-not-recommended?lang=zh>
- 语音合成 3.0 概述：<https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-intro?lang=zh>；3.0 HTTP：<https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-http-streaming?lang=zh>
- 错误码：<http://docs.volcengine.com/docs/doubao-voice/error-code-query-1?lang=zh>
- 计费概述：<https://docs.volcengine.com/docs/doubao-voice/billing-overview?lang=zh>
- 声音复刻下单及使用指南：<http://docs.volcengine.com/docs/doubao-voice/sound-replication-ord-erin-gand-usage-guide?lang=zh>
- 控制台使用 FAQ：<https://docs.volcengine.com/docs/doubao-voice/console-usage-faq?lang=zh>

## 7. 尚未确认的事项（不要当成定论）
1. 音色设计生成的 S_ 音色，合成时 `X-Api-Resource-Id` 用 `seed-icl-2.0` 还是 `seed-icl-1.0`：官方只说用 V3 接口 + seed-icl-*，未点名；建议先试 `seed-icl-2.0`。
2. 语音合成 3.0 的新接口（`voice.cn-beijing.volces.com/.../text-to-speech/{voice_id}/streaming`）能否使用音色设计的 S_ 音色：未明确。
3. 控制台赠送的 TTS 3.0 20,000 字能否抵扣 S_ 音色的合成用量：未明确。
4. 唐可可、温宁存入「我的音色」的具体是哪一段效果：需 API 合成后由 kk 试听确认。
5. 白映月、苏糖、阮梨、陈默、顾言川、陆阳、许知远、沈一舟：kk 尚未选定效果、尚未命名。
