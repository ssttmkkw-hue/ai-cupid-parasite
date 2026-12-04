# 《心动补习班》微信竖屏背景

这一批 21 张用内置 ImageGen 重新构图。舞台采用 9:16，图片实测 941 × 1672 或 941 × 1671。原 16:9 图居中铺满竖屏时只能保留约 32% 的横向画面，新图以竖屏为原生构图。

[单人与多人前后对比](实机构图预览/咨询区前后对比.png)采用 Claude 试玩样式与现有立绘，在本地 Chromium 以 450 × 800 舞台渲染。左侧为原横图裁切，右侧为竖版原图。对比中的立绘位置、对话框和按钮一致。该预览复现了构图，微信内置浏览器上的现场效果仍需接入后实测。

## 构图规范

- 顶部由场景的天空、墙或天花板自然铺满，保持低干扰，便于叠加日期和状态。
- 约 23%–57% 的纵向区域容纳角色头部和表情。门窗、相框、灯饰等辨识物尽量靠侧或抬高。
- 底部约 30% 留给对话框和按钮。优先安排地板、桌椅下沿等被遮住也容易理解的结构。
- 夜景和黄昏沿用对应竖版底图。实装使用已经画成夜景的文件时，避免叠加旧版的全局夜色滤镜。
- 四位会员一起出现时，即使背景已经降复杂度，现有站位仍会互相遮挡，也会挡住中央小桃。该问题记录给布局接入，比较图保留了现象。

[21 张背景缩略图](实机构图预览/21张背景一览.png)

[补缺批次](补缺/README.md)记录六个营业日或夜间点位，以及双人告白的通用底图。

## 文件与场景

| 场景 | 试玩键或用途 | 使用原图 | 生成提示词与底图 |
|---|---|---|---|
| 婚介所 · 咨询区 | `agency` | [VP-AGENCY](背景/VP-AGENCY.png) | [提示词](提示词/VP-AGENCY.txt) |
| 婚介所 · 休息区 | `agency_rest` | [VP-AGENCY-REST](背景/VP-AGENCY-REST.png) | [提示词](提示词/VP-AGENCY-REST.txt) |
| 婚介所 · 办公桌机位 | `agency_desk` | [VP-AGENCY-DESK](背景/VP-AGENCY-DESK.png) | [提示词](提示词/VP-AGENCY-DESK.txt) |
| 林朝卧室 · 早晨 | `room` | [VP-ROOM-v02](背景/VP-ROOM-v02.png) | [提示词](提示词/VP-ROOM.txt) · [补边](提示词/VP-ROOM-v02.txt) |
| 原公司办公室 | `office` | [VP-BG01](背景/VP-BG01.png) | [提示词](提示词/VP-BG01.txt) |
| 公司楼下 · 傍晚 | `street` | [VP-BG02-v02](背景/VP-BG02-v02.png) | [提示词](提示词/VP-BG02.txt) · [补边](提示词/VP-BG02-v02.txt) |
| 婚介所 · 外观 | `agency_out` | [VP-BG03](背景/VP-BG03.png) | [提示词](提示词/VP-BG03.txt) |
| 便利店 · 夜 | `konbini` | [VP-BG16-v02](背景/VP-BG16-v02.png) | [提示词](提示词/VP-BG16.txt) · [补边](提示词/VP-BG16-v02.txt) |
| 自助餐厅 | `buffet` | [VP-BG19-v02](背景/VP-BG19-v02.png) | [提示词](提示词/VP-BG19.txt) · [补边](提示词/VP-BG19-v02.txt) |
| 游乐园 | `amusement` | [VP-BG25-v02](背景/VP-BG25-v02.png) | [提示词](提示词/VP-BG25.txt) · [补边](提示词/VP-BG25-v02.txt) |
| 桌游店 | `桌游店` | [VP-BG26-v02](背景/VP-BG26-v02.png) | [提示词](提示词/VP-BG26.txt) · [补边](提示词/VP-BG26-v02.txt) |
| 公园与野餐草坪 | `park` | [VP-BG27](背景/VP-BG27.png) | [提示词](提示词/VP-BG27.txt) |
| 圣诞灯饰街 | `city_night · 圣诞` | [VP-BG28](背景/VP-BG28.png) | [提示词](提示词/VP-BG28.txt) |
| 七夕甜品街 · 日 | `sweets` | [VP-BG29-v02](背景/VP-BG29-v02.png) | [提示词](提示词/VP-BG29.txt) · [补边](提示词/VP-BG29-v02.txt) |
| 电玩城抓娃娃区 | `arcade` | [VP-BG30-v02](背景/VP-BG30-v02.png) | [提示词](提示词/VP-BG30.txt) · [补边](提示词/VP-BG30-v02.txt) |
| 陈默的房间 · 夜 | `chen_room` | [VP-BG34-v02](背景/VP-BG34-v02.png) | [提示词](提示词/VP-BG34.txt) · [补边](提示词/VP-BG34-v02.txt) |
| 城市通用夜街 | `city_night` | [VP-BG35-v02](背景/VP-BG35-v02.png) | [提示词](提示词/VP-BG35.txt) · [补边](提示词/VP-BG35-v02.txt) |
| 七夕甜品街 · 夜 | `tanabata` | [VP-BG31](背景/VP-BG31.png) | [提示词](提示词/VP-BG31.txt) · [底图](背景/VP-BG29-v02.png) |
| 婚介所休息区 · 夜 | `agency_rest night` | [VP-BG32](背景/VP-BG32.png) | [提示词](提示词/VP-BG32.txt) · [底图](背景/VP-AGENCY-REST.png) |
| 林朝卧室 · 夜 | `room night` | [VP-BG33](背景/VP-BG33.png) | [提示词](提示词/VP-BG33.txt) · [底图](背景/VP-ROOM-v02.png) |
| 公园 · 黄昏 | `park dusk` | [VP-BG36](背景/VP-BG36.png) | [提示词](提示词/VP-BG36.txt) · [底图](背景/VP-BG27.png) |

10 张首稿出现顶部白带，表中使用已补边版本。初代横图继续供片单和其他画幅参考。
