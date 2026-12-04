# 《心动补习班》试验版

剧本驱动的 AI 群像恋爱 galgame。剧本与设定用仓库 `chatgpt/`，美术用 `codex/`，缺的先占位。Claude 队负责把流程跑起来，并试验中后期玩法与 AI 互动。

## 运行

```
node server.js          # http://localhost:5233
node dev/sim.js 200     # 无头模拟：三种玩家水平跑完一年，看能成几对
```

- `.env` 里放 `API_URL=网关地址` 就会接 AI（qwen4-max / qwen-plus）；没有就是离线模式，流程照样能玩完，AI 对话换成预设回应。`.env` 不进仓库。
- 直接双击 index.html 打不开（ES 模块 + fetch 剧本），要用 server.js。

## 内容

| 部分 | 状态 |
|---|---|
| 第一章～第四章 | ChatGPT 稿（第一章逐字，二～四章由整理版补成对白），见 docs/剧本移植说明.md |
| 第五章 | 补写的沙盒教学章 |
| 中后期 | 试验沙盒：营业日・3 行动点・AI 约谈・安排见面・集体活动・小桃三技能・夜间导演・告白判定・节日事件・七夕结局 |
| 撮合玩法 | 约会耳麦（给一方出主意，AI 按对方心动点/雷点判定）、传话（真假见面揭晓）、约谈心声档位、撩会员小桃吃醋。测试与设计见 docs/AI撮合玩法测试报告.md |
| 作者场景 | 10 个会员心动事件（story/members.txt）、3 个小桃羁绊事件（story/taoyin.txt）、会员深夜私信求助（手机里回一条）、小桃早间播报 |

## 目录

```
server.js            静态服务 + /api/chat 代理（零依赖）
public/story/*.txt   剧本（格式见 docs/剧本格式.md）
public/js/cast.js    角色数据：人设、复合障碍、隐藏判定、喜好、离线台词
public/js/sim.js     中后期纯逻辑（数值、告白判定、导演），TUNING 是全部试验值
public/js/ai.js      AI 提示词、结构化输出校验、离线兜底
public/js/player.js  剧本播放器      public/js/sandbox.js  营业日界面
public/js/phone.js   手机（聊天/会员/姻缘/日程/神力）
dev/sim.js           无头平衡测试
docs/                实装方案与 AI 互动、AI 撮合玩法测试报告、剧本格式、移植说明
```

## 调试

控制台 `__xd.G` 是当前状态；`__auto.start()` 自动试玩（选项选第一个，AI 对话自动发一句）。标题画面「章节选择」可以直接跳章或进沙盒。
