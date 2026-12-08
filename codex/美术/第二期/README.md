# 《心动补习班》第二期美术交付

依据[第二期需求](../../../claude/game/docs/美术需求_第二期.md)，以 V0.13 的正式十位会员和试玩已用的桃音 B 版为基准。原始 PNG 在 [原图](原图)，游戏版按需求中的文件名放在 [assets](../../../claude/game/public/assets)。[逐张图的参考与提示词](生成记录.md)一并保存。

| 项目 | 数量 | 游戏资产 |
|---|---:|---|
| 桃音永久实体化 | 1 | `cg/stay_human.webp` |
| 爱神勇气半身 | 1 | `taoyin_divine.webp`，透明，无自带光翼和光环 |
| 桃音 Q 版 | 6 | `taoyin_ghost_{happy,angry,shy,cry,smug,sleepy}.webp` |
| 桃音人形 | 9 | F1、F3 与约会连衣裙各有 `smile`、`shy`、`pout`。前缀为 `taoyin_human`、`taoyin_human_t`、`taoyin_human_dress` |
| 正式会员表情 | 20 | 十人各有 `<id>_smile.webp`、`<id>_troubled.webp` |
| 专属告白 CG | 3 | `cg/confess_keke_xu.webp`、`cg/confess_lu_wen.webp`、`cg/confess_shen_bai.webp` |
| 元旦 CG | 2 | `cg/highfive.webp`、`cg/window_photo.webp` |
| 场景背景 | 6 | `bg/{library_gate,riverside,bookstore,sports_shop,street_rain,supermarket}.webp` |
| 标题与幕间 | 4 | `logo.png`、`cg/{act1_autumn,act2_winter,act3_spring}.webp` |
| 剧情小照片 | 3 | `paper/{lu_yang_box,rain_cafe,old_street_sketch}.webp` |
| 群像图 | 2 | `cg/group_portraits.webp`、`cg/group_boardgame.webp` |

背景导出为 941 × 1672，CG 为 1080 × 1920，常规透明立绘高 1100，神圣半身为 900 × 1200。标题保留 1600 × 600 透明 PNG。照片按拍立得内页 4:3 导出，纸框和文字由游戏叠加。

「接箱子的陆阳」对应第三章 `@paper photo|刚才那张`。三张专属 CG 的接入保留现有配对触发条件。调用键、剧本标记与运行时登记见原需求，当前提交只交付美术文件。

本批采用清单优先列出的表情。桃音额外的惊讶、落泪，可选界面贴图及音频留在后续范围。
