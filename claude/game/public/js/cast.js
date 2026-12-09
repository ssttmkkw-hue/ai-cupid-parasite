// 《心动补习班》角色数据。人设来源：仓库 chatgpt/03_男性角色档案、04_女性角色档案、05_爱神桃音、06_恋爱障碍与隐藏判定。
// 美术来源：codex/新确定版美术（12/4：女会员实装立绘四态、男会员常态候选）。art 为空的角色用占位剪影。
// 阵容 12/4 按 Codex 定案：乔奕→温宁（F06）、宋眠→白映月（F11）。两人的台词和规则是 Claude 按角色卡写的，等 ChatGPT 改稿。
// obstacles：复合恋爱障碍（5 条），key 标记的是「告白前必须松动」的关键障碍。
// kw：离线模式下判断玩家这句话说中哪条障碍用的关键词。a：约谈快捷句（老板的口吻，不露障碍名；要含 kw 里的词，离线才判得中）。
// rules：隐藏判定（引擎执行），text 是小桃「感知」后显示的说明。

export const PLAYER_DEFAULT = '林朝';

export const VENUES = {
  cafe:      { name: '咖啡馆',     tags: ['quiet', 'daily'], moments: ["店员问「两位一起结账吗？」", "{B}不小心把咖啡洒了一点在桌上"] },
  dessert:   { name: '甜品店',     tags: ['sweet', 'daily'], moments: ["柜台里只剩最后一块草莓蛋糕", "{B}嘴角沾了一点奶油，自己没发现"] },
  gym:       { name: '健身房',     tags: ['sport', 'compete'], moments: ["{B}说要比一比平板支撑谁撑得久", "{B}的动作不太标准，有点不好意思"] },
  arcade:    { name: '电玩城',     tags: ['game', 'coop', 'compete'], moments: ["夹娃娃机里有一只玩偶，{B}已经盯了很久", "双人赛车游戏，{B}落后了一大截"] },
  boardgame: { name: '桌游店',     tags: ['game', 'coop', 'quiet'], moments: ["两人被分到了敌对阵营", "{B}连输三局，有点泄气"] },
  park:      { name: '公园散步',   tags: ['daily', 'walk', 'quiet'], moments: ["突然下起小雨，只有一把伞", "沉默了好一会儿，谁都没说话"] },
  gallery:   { name: '展览・写生', tags: ['art', 'quiet', 'walk'], moments: ["{B}在一幅看不懂的画前面站了很久", "{B}拿出速写本，又悄悄收了回去"] },
  amusement: { name: '游乐园',     tags: ['thrill', 'romance', 'busy'], moments: ["{B}想坐过山车，{A}其实有点怕", "鬼屋门口在排队，{B}看起来有点紧张"] },
  fancy:     { name: '高级餐厅',   tags: ['fancy', 'romance'], moments: ["服务员端来一排刀叉，两人都不太会用", "账单送来了"] },
  konbini:   { name: '便利店夜宵', tags: ['daily', 'casual', 'sweet'], moments: ["冰柜里只剩一个布丁", "关东煮的萝卜太烫，{B}被烫了一下"] },
};

export const CAST = {
  player: { name: '男主', color: '#6b7a8f', art: 'assets/player.webp', art_work: 'assets/player_work.webp' },
  taoyin: {
    name: '小桃', full: '桃音', color: '#ff7aa8',
    // B 版定稿（1204_桃音美术/桃音_B版定稿）：ghost＝手机里的 Q 版（05_Q版_小翅膀：衬衫 W1 / T 恤 W2 / 连衣裙 W3 / 卫衣 W4，按场合自动换，见 ui.js taoyinOutfit）；spirit＝半透明人形幽灵（12/4 起剧本不再使用：第一章降临 CG 之后直接接 Q 版）；human_*＝人形四套衣服
    art: {
      ghost: 'assets/taoyin_ghost.webp', spirit: 'assets/taoyin_human.webp', ghost_t: 'assets/taoyin_ghost_t.webp',
      ghost_dress: 'assets/taoyin_ghost_dress.webp', ghost_hoodie: 'assets/taoyin_ghost_hoodie.webp', q: 'assets/taoyin_face.webp',
      human: 'assets/taoyin_human.webp', human_t: 'assets/taoyin_human_t.webp',
      human_dress: 'assets/taoyin_human_dress.webp', human_ivory: 'assets/taoyin_human_ivory.webp',
      divine: 'assets/taoyin_divine.webp',      // 「爱神勇气」过场专用的半身
      // 第二期表情差分：Q 版（衬衫款）六张；人形三套各三张。@emote 会自动换（见 ui.js expr），也可以直接写 @show 桃音:ghost_happy
      ...Object.fromEntries(['happy', 'angry', 'shy', 'cry', 'smug', 'sleepy'].map(x => ['ghost_' + x, `assets/taoyin_ghost_${x}.webp`])),
      ...Object.fromEntries(['human', 'human_t', 'human_dress'].flatMap(o => ['smile', 'shy', 'pout'].map(x => [`${o}_${x}`, `assets/taoyin_${o}_${x}.webp`]))),
    },
    persona: '见习爱神桃音，自称小桃。元气、调皮、喜欢吐槽男主、有点自以为是；嘴硬，被戳穿会心虚、结巴、嘴上不认，但会顺着对方的话接下去（不要用「换个话题」来搪塞，也不要自己突然换话题）。叫男主「老板」或「搭档」。喜欢焦糖布丁（吃不到）。怕黑。说话短、带感叹号，偶尔「哼哼」「嘿嘿」「锵锵」。不知道自己的姻缘，也不解释为什么会消失、奶奶和她的过去。',
  },
  grandma: { name: '奶奶', color: '#b08968' },

  // ───────── 男会员 ─────────
  chen_mo: {
    name: '陈默', age: 25, job: '程序员', type: '淡定队长', color: '#5b7da6', gender: 'm',
    art: 'assets/chen_mo.webp',
    quote: '总不能别人说一句想我，我就把周末空出来吧。',
    persona: '程序员，游戏高手，固定队的队长。随和淡定，观察力强，教新手很有耐心，熟人面前有点干幽默，偶尔故意装傻反击。懂暧昧，知道别人在逗他时不接招。母胎单身但期待认真的恋爱；因为被玩笑晃过，不确定对方是否认真时不敢露出自己的心意，习惯用玩笑掩护真话。说话清爽、不啰嗦，偶尔带一句游戏梗；不是社恐，也不会把吃饭当成组队。',
    obstacles: [
      { t: '空闲时间早就排给了固定队', kw: ['游戏', '排位', '固定队', '时间', '周末'], a: '给想见的人留一个下午，排位可以改期。' },
      { t: '总等对方先给明确的信号', kw: ['信号', '主动', '邀请', '约', '确认', '猜', '等'], a: '不用猜她是不是认真的。想见，就主动提一个具体的邀请。', key: true },
      { t: '用玩笑和游戏话题掩护真话', kw: ['玩笑', '真话', '真心', '感受', '躲', '战报', '说出来'], a: '别总拿玩笑和游戏话题躲。把真话说出来，哪怕只有一句。', key: true },
      { t: '被逗过以后，怕自己自作多情', kw: ['自作多情', '误会', '认真', '逗', '当真'], a: '分不清是不是在逗你，就直接问她是不是认真的。问了不算自作多情。' },
      { t: '不知道怎么把期待说出口', kw: ['期待', '开口', '想要', '希望', '说'], a: '你期待什么，就说出来。对方不会读心。' },
    ],
    rules: [
      { id: 'coop', text: '一起完成合作目标时，信任和心动额外增加', when: { tag: 'coop' }, self: { spark: 6, trust: 6 } },
      { id: 'online', text: '安静、能好好说话的地方，他更容易把真话说出来', when: { tag: 'quiet' }, self: { affinity: 2 } },
      { id: 'busy', text: '人多起哄的场合，他会把真话收回去，只剩玩笑', when: { tag: 'busy' }, self: { affinity: -4 } },
      { id: 'game_obst', text: '玩游戏时最放松，能顺口问出「你是不是认真的」', when: { tag: 'game' }, obst: { 1: 8 } },
    ],
    like: ['game', 'coop'],
    potential: ['ruan_li', 'tang_keke'],
    offline: ['可以啊。你说。', '这个我得想想，不能随口答。', '你是认真问的吧？那我认真答。', '行，听你的。……开玩笑的，我自己想想。'],
    confess: { say: "这句不是玩笑，你不用猜。我喜欢你。周六，正式约会吧。", yes: "好。……这次我没有在开玩笑，你也别想反悔。" },
    charm: { heart: "对方认真、直接地说出想法，不让他猜；两个人一起把一件事做完", hk: ["认真", "直说", "不是玩笑", "想见你", "一起", "两个人", "搭档", "配合"], mine: "套路化的情话和夸张的夸奖——他会当成玩笑，一笑而过", mk: ["情话", "月色", "最帅", "好厉害", "撩", "套路"] },
  },
  gu_yanchuan: {
    name: '顾言川', age: 27, job: '创业者', type: '理性分析派', color: '#4a6b8a', gender: 'm',
    art: 'assets/gu_yanchuan.webp',
    quote: '心动可以量化。至于这个人，我的样本还不够。',
    persona: '和朋友合伙创业，把恋爱拆成评分项和流程，带着平板和《个人恋爱规划V3.2》。客气、利落，一被追问喜欢谁就讲个没完。',
    obstacles: [
      { t: '把理想伴侣拆成评分项', kw: ['标准', '评分', '条件', '打分', '数据'], a: '喜欢一个人，不是靠评分和条件打出来的。' },
      { t: '对模糊消息过度推演', kw: ['消息', '回复', '哦', '想太多', '推演'], a: '对方回个「哦」而已，别想太多、推演三种可能了。' },
      { t: '用收集信息拖延主动邀约', kw: ['主动', '邀约', '样本', '确定', '拖'], a: '样本够了，先主动发出邀约再说。', key: true },
      { t: '行程一乱就想恢复计划', kw: ['计划', '行程', '流程', '临时', '意外'], a: '计划和行程乱了，说不定更好玩。', key: true },
      { t: '后知后觉对方其实很开心', kw: ['开心', '感受', '当下', '享受'], a: '下次别光看流程，看看她当下开不开心。' },
    ],
    rules: [
      { id: 'flatter', text: '对刻意讨好保持警惕，太殷勤反而扣分', when: { tag: 'fancy' }, self: { affinity: -3 } },
      { id: 'chaos', text: '被打乱计划时先慌，但和随性的人在一起会意外心动', when: { partnerIn: ['su_tang'] }, self: { spark: 6 }, obst: { 3: 6 } },
      { id: 'quiet', text: '安静、能好好说话的地方加分', when: { tag: 'quiet' }, self: { trust: 4 } },
      { id: 'compete', text: '有输赢的地方会认真起来', when: { tag: 'compete' }, self: { spark: 3 } },
    ],
    like: ['quiet', 'art'],
    potential: ['wen_ning', 'tang_keke', 'su_tang'],
    offline: ['我需要更多数据。', '这个建议……我记下来了，回去做个评估。', '你的意思是，不用流程？', '样本还不够。'],
    confess: { say: "我做了很多评估。结论是——评估不重要。我喜欢你。", yes: "……那你的计划表里，下周六写我的名字。" },
    charm: { heart: "对方把感受说得清楚直接、不用他猜；被临时拉去一个计划外的小冒险", hk: ["直说", "坦白", "临时", "突然", "走一段", "我想"], mine: "含糊的「哦」「随便」；被说像在做报告、在面试", mk: ["随便", "都行", "哦", "数据", "评分"] },
  },
  lu_yang: {
    name: '陆阳', age: 24, job: '健身教练', type: '外貌完美主义', color: '#e08a3c', gender: 'm',
    art: 'assets/lu_yang.webp',
    quote: '第一眼都不好看，怎么忍得住看第二眼？',
    persona: '年轻健身教练，自律健康帅气，奶茶无糖炸鸡去皮，约会前连袜子都配好。自信、阳光、爱邀人跑步，很会拍照。',
    obstacles: [
      { t: '把第一眼吸引当成恋爱', kw: ['第一眼', '外貌', '好看', '长相', '颜值'], a: '好看只是第一眼，外貌不等于喜欢。', key: true },
      { t: '挑剔约会中的失态', kw: ['失态', '完美', '出错', '狼狈', '笑场'], a: '约会出点糗、笑场一下，反而更容易记住。' },
      { t: '怕被看见最狼狈的一面', kw: ['狼狈', '不完美', '真实', '素颜', '状态'], a: '状态不好、素颜也没事，真实的你更好看。', key: true },
      { t: '总想象还有更符合标准的人', kw: ['更好', '下一个', '标准', '还有'], a: '别总想着还有更好的下一个。' },
      { t: '用自己的标准要求对方', kw: ['健身', '健康', '自律', '要求'], a: '别人不用跟你一样自律，别拿你的标准要求她。' },
    ],
    rules: [
      { id: 'sport', text: '运动场合精神满满，好感涨得快', when: { tag: 'sport' }, self: { affinity: 4, spark: 3 } },
      { id: 'mess', text: '一起狼狈一次（游乐园、意外）后反而更亲近', when: { tag: 'thrill' }, self: { trust: 6 }, obst: { 2: 8 } },
      { id: 'sweet', text: '甜食场合会犹豫，但被拉着吃一口时心动', when: { tag: 'sweet' }, self: { spark: 4, affinity: -1 } },
      { id: 'unseen', text: '对方完全看不出他帅，他反而第一次在意「她到底怎么看我」', when: { partnerIn: ['wen_ning'] }, self: { spark: 6 }, obst: { 0: 6 } },
    ],
    like: ['sport', 'thrill'],
    potential: ['su_tang', 'wen_ning'],
    offline: ['自律！健康！帅气！', '要不要一起跑个五公里？', '嗯……这个角度不太上镜。', '你说的有道理，但是我还是想再看看。'],
    confess: { say: "我现在发型乱了，脸也红了……但我还是想现在说。我喜欢你。", yes: "等一下，我先确认一下发型——算了。我也喜欢你！" },
    charm: { heart: "看到他狼狈的样子也不在意，甚至觉得可爱；一起运动出汗", hk: ["没关系", "可爱", "帽子", "一起跑", "运动", "狼狈", "怕"], mine: "只盯着他的外表评价；催他、不给他整理的时间", mk: ["好帅", "好看", "发型", "衣服", "快点"] },
  },
  xu_zhiyuan: {
    name: '许知远', age: 26, job: '公务员', type: '温柔照顾系', color: '#7aa37a', gender: 'm',
    art: 'assets/xu_zhiyuan.webp',
    quote: '喜欢一个人，当然是她舒服就好。我的话，都可以。',
    persona: '踏实温柔，聚会时会顺手把热水纸巾放好，记得别人的小习惯。总说「都可以」，写理想约会整张纸都是对方喜欢的事。',
    obstacles: [
      { t: '对谁都一样好，对方分不清', kw: ['特别', '一样', '对谁都', '分不清'], a: '你对谁都一样好，她就分不清自己特别不特别。' },
      { t: '总说「都可以」', kw: ['都可以', '喜好', '想要', '自己', '随便'], a: '这次别说「都可以」，说说你自己想要的。', key: true },
      { t: '收到照顾就急着回礼', kw: ['回礼', '照顾', '接受', '被照顾', '谢谢'], a: '别人照顾你，就安心接受，不用急着回礼。', key: true },
      { t: '急着帮对方解决问题', kw: ['解决', '帮忙', '陪着', '听'], a: '她有时候不需要你解决问题，只要你陪着听。' },
      { t: '不习惯让对方为自己费心', kw: ['费心', '麻烦', '心意'], a: '让她为你费点心意，她会开心的。' },
    ],
    rules: [
      { id: 'cared', text: '被照顾时会心动（对方给他做点心、倒水）', when: { tag: 'sweet' }, self: { spark: 6 }, obst: { 2: 6 } },
      { id: 'helper', text: '对方遇到困难时他好感暴涨，但心动不涨', when: { tag: 'busy' }, self: { affinity: 4 } },
      { id: 'pref', text: '被问「你自己想去哪」时会愣住，然后真的开始想', when: { tag: 'daily' }, obst: { 1: 5 } },
    ],
    like: ['sweet', 'daily'],
    potential: ['tang_keke', 'ruan_li', 'wen_ning', 'bai_yingyue'],
    offline: ['我都可以的。', '你要不要喝点热水？', '她舒服就好。', '我的话……我还真没想过。'],
    confess: { say: "这次不是「都可以」。我想要的，是你。", yes: "……那以后，也让我照顾你一次。我也是。" },
    charm: { heart: "对方反过来照顾他；被认真问「你自己想要什么」", hk: ["你想", "你喜欢", "给你", "请你", "照顾你", "你呢"], mine: "理所当然地接受他的全部照顾；什么都让他决定", mk: ["你决定", "都听你", "你安排", "帮我"] },
  },
  shen_yizhou: {
    name: '沈一舟', age: 26, job: '自由插画师', type: '独居自由主义', color: '#8a7ab0', gender: 'm',
    art: 'assets/shen_yizhou.webp',
    quote: '谈恋爱以后，周末还能临时决定一个人出门吗？',
    persona: '接插画约稿，喜欢关掉通知沿陌生街道慢慢逛。享受独处，话不多但很会观察，有艺术感。来的第一句是「我来办理退会」。',
    obstacles: [
      { t: '把确定关系和随时待命绑在一起', kw: ['关系', '自由', '随时', '待命', '确定'], a: '确定关系，不等于要随时待命、没有自由。', key: true },
      { t: '怕日常被接管', kw: ['日常', '每周', '节奏', '接管', '空间'], a: '你的日常节奏可以留着，不会被接管的。' },
      { t: '等对方先开口', kw: ['主动', '开口', '先', '邀请'], a: '这次你先开口，主动约她一次，怎么样？', key: true },
      { t: '需要独处时直接消失', kw: ['消失', '独处', '说一声', '留信息'], a: '想一个人待着，跟她说一声就行，别直接消失。' },
      { t: '不承认自己想见人', kw: ['想见', '见面', '想念'], a: '想见她就承认吧，想见面又不丢人。' },
    ],
    rules: [
      { id: 'art', text: '写生、展览、散步时会主动说话', when: { tag: 'art' }, self: { affinity: 4, spark: 4 }, obst: { 4: 6 } },
      { id: 'freq', text: '一周被约超过一次会拉开距离', when: { freqOver: 1 }, self: { affinity: -6 } },
      { id: 'busy', text: '人多的活动会让他想退会', when: { tag: 'busy' }, self: { affinity: -3 } },
    ],
    like: ['art', 'walk'],
    potential: ['su_tang', 'bai_yingyue'],
    offline: ['可以潜水吗？', '嗯。', '……我一个人也挺好的。', '下次的话，也不是不行。'],
    confess: { say: "那个地方……以后，想一直带你去。", yes: "……嗯。下次散步，也叫上我。" },
    charm: { heart: "并排走、各做各的也很自在；不追问以后", hk: ["散步", "走走", "安静", "不用", "随意", "各自", "看看"], mine: "排满的日程、「以后每周都要这样」", mk: ["每周", "以后", "计划", "每天", "必须"] },
  },

  // ───────── 女会员 ─────────
  su_tang: {
    name: '苏糖', age: 22, job: '旅行博主', type: '元气系', color: '#f2b134', gender: 'f',
    art: 'assets/su_tang.webp',
    quote: '完了完了，我好像又心动了！',
    persona: '元气活泼，话又多又快，喜欢旅行和新鲜事，每天汇报新心动对象。会给人看猫的照片。叫男主「老板」。',
    obstacles: [
      { t: '三分钟热度', kw: ['三分钟', '热度', '坚持', '新鲜'], a: '喜欢一个人，不用三分钟热度，可以慢慢坚持。' },
      { t: '把崇拜、感动和刺激当成爱情', kw: ['崇拜', '刺激', '心动', '错觉', '感动'], a: '心跳加速和刺激，不一定是心动哦，可能是错觉。', key: true },
      { t: '害怕平淡', kw: ['平淡', '日常', '普通', '无聊'], a: '平平淡淡的日常，也可以很开心。', key: true },
      { t: '忽略身边熟悉的陪伴', kw: ['身边', '陪伴', '一直', '熟悉'], a: '看看一直在你身边陪伴你的人吧。' },
      { t: '不懂吃醋', kw: ['吃醋', '嫉妒', '在意'], a: '你看到他跟别人说话，会不会有点在意、有点吃醋？' },
    ],
    rules: [
      { id: 'thrill', text: '刺激体验会被她误认成心动（心动涨得快，但不算数）', when: { tag: 'thrill' }, self: { spark: 10 }, fake: true },
      { id: 'daily', text: '普通日常的约会，才让她真正安心', when: { tag: 'daily' }, self: { trust: 6 }, obst: { 2: 8 } },
      { id: 'quiet_side', text: '静静坐在某人身边也觉得幸福时，是真的心动', when: { tag: 'quiet' }, self: { spark: 3 }, obst: { 1: 5 } },
    ],
    like: ['thrill', 'daily'],
    potential: ['lu_yang', 'shen_yizhou', 'gu_yanchuan'],
    offline: ['完了完了，我好像又心动了！', '老板老板！你听我说！', '诶？是这样吗？', '我上个月喜欢三个……四个？'],
    confess: { say: "我以前喜欢过好多人……可是这次不一样。心跳很慢，但是停不下来。我喜欢你！", yes: "完了完了——这次是真的心动了！我也是！" },
    charm: { heart: "真诚的坦白，和安安静静的陪伴（她自己还没发现，以为心动只能靠刺激）", hk: ["老实","坦白","陪你","安静","坐一会","慢慢","不用"], mine: "为了讨好她硬撑着装酷、硬拉她去更刺激的地方", mk: ["小儿科","不怕","酷","更刺激","再来一次"] },
  },
  tang_keke: {
    name: '唐可可', age: 26, job: '甜品店店员', type: '甜妹幻想系', color: '#ff8fb1', gender: 'f',
    art: 'assets/tang_keke.webp',
    quote: '我的初恋，一定要像漫画一样浪漫！',
    persona: '甜美浪漫，少女漫画中毒，觉得雨中递伞、樱花树下重逢「很普通」。会脑补，深夜发消息说「不是我哦！是漫画里的情节！」。会做蛋糕。',
    obstacles: [
      { t: '浪漫完美主义', kw: ['完美', '浪漫', '漫画', '情节'], a: '不像漫画也没关系，完美的浪漫不重要，真心比较重要。' },
      { t: '命定恋人幻想', kw: ['命运', '命定', '注定', '男主角'], a: '没有命运安排，也可以自己选一个人。', key: true },
      { t: '过度脑补', kw: ['脑补', '想太多', '是不是', '代表'], a: '他回慢了，可能只是在忙，别想太多。' },
      { t: '期待对方读心', kw: ['读心', '说出来', '告诉他', '直说'], a: '想要什么，就直说出来告诉他吧。', key: true },
      { t: '害怕幻灭', kw: ['幻灭', '失望', '真实', '普通'], a: '真实的人会有缺点，可也会更可爱，不会幻灭的。' },
    ],
    rules: [
      { id: 'small', text: '被记住随口说过的小事，比昂贵惊喜有效得多', when: { tag: 'daily' }, self: { spark: 6 }, obst: { 4: 6 } },
      { id: 'konbini', text: '约会失败后的便利店关东煮最开心', when: { tag: 'casual' }, self: { affinity: 5, trust: 5 }, obst: { 0: 8 } },
      { id: 'fancy', text: '太刻意的浪漫场合反而让她紧张脑补', when: { tag: 'fancy' }, self: { spark: 3, trust: -3 } },
    ],
    like: ['sweet', 'romance'],
    potential: ['chen_mo', 'gu_yanchuan', 'xu_zhiyuan'],
    offline: ['难道说……命运的相遇……', '很普通呀，漫画里都是这样的。', '不是我哦！是漫画里的情节！', '诶嘿嘿……'],
    confess: { say: "这一点都不像漫画……但是，我喜欢你，就现在。", yes: "……比漫画里还好。我也喜欢你。" },
    charm: { heart: "不完美但真心的小浪漫；搞砸了也能一起笑出来", hk: ["没关系", "一起", "真心", "笑", "关东煮", "搞砸", "慢慢"], mine: "照搬漫画台词、刻意摆姿势；被说幼稚、不现实", mk: ["幼稚", "现实点", "漫画", "摆拍", "标准"] },
  },
  wen_ning: {
    name: '温宁', age: 28, job: '图书管理员', type: '冰山天然系', color: '#8c2f45', gender: 'f',
    art: 'assets/wen_ning.webp',
    quote: '喜欢一个人，和喜欢一本书有什么区别？',
    persona: '图书管理员，冰山天然。表情少、话短、一切按字面理解，听不懂暗示；以为约会就是「一起消磨时间」。总抱着一本精装书。遇到不懂的事会认真去查资料，然后一本正经地报告结论。',
    obstacles: [
      { t: '无法识别心动', kw: ['心动', '心跳', '喜欢', '感觉', '分不清'], a: '他不在的时候你看不进书，那可能就是心动。', key: true },
      { t: '听不懂暗示', kw: ['暗示', '意思', '听懂', '明白', '直说'], a: '听不懂暗示，就直接问他：「你是什么意思？」' },
      { t: '不理解仪式感', kw: ['仪式', '纪念', '节日', '礼物', '特别'], a: '仪式感，就是让对方知道这一天很特别。' },
      { t: '不善表达', kw: ['表达', '说出来', '开口', '告诉'], a: '想到什么，就说出来表达一下。一句就够。', key: true },
      { t: '习惯独自解决问题', kw: ['一个人', '帮忙', '依靠', '自己'], a: '有事可以找他帮忙，不用都自己一个人扛。' },
    ],
    rules: [
      { id: 'literal', text: '含蓄的浪漫她看不懂：浪漫场合心动几乎不涨，但会觉得「对方人很好」', when: { tag: 'romance' }, self: { affinity: 2, spark: -2 } },
      { id: 'heartbeat', text: '运动或刺激后心跳加快，她会认真研究「这是不是心动」——意外有效', when: { tag: 'sport' }, self: { spark: 5 }, obst: { 0: 6 } },
      { id: 'quiet', text: '安静、能各自看书的地方，她最自在', when: { tag: 'quiet' }, self: { affinity: 4, trust: 3 } },
    ],
    like: ['quiet', 'art'],
    potential: ['lu_yang', 'xu_zhiyuan', 'gu_yanchuan'],
    offline: ['……嗯。', '这是暗示吗？我听不出来。', '约会……就是一起消磨时间吧？', '我去查一下资料。'],
    confess: { say: "我查了很多资料。心跳加快、看不进书、一直想见你……所有资料都说，这叫喜欢。我喜欢你。", yes: "……原来这就是心动。我也是。刚刚确认的。" },
    charm: { heart: "把话说清楚、不用她猜；对方不在时她才发现自己看不进书", hk: ["直说", "就是", "喜欢你", "想见你", "说清楚", "书", "陪你"], mine: "绕弯子的暗示、等她自己领会；吵闹的场合", mk: ["你懂的", "暗示", "猜", "你说呢", "人多", "热闹"] },
  },
  ruan_li: {
    name: '阮梨', age: 24, job: '咖啡师', type: '小恶魔系', color: '#c9a86a', gender: 'f',
    art: 'assets/ruan_li.webp',
    quote: '游戏通关了，当然要换下一个呀。',
    persona: '咖啡师，甜美亲和，狡黠腹黑，是有意识的小恶魔：知道暧昧会让人误会，喜欢看别人脸红、紧张、被自己逗到。对不同的人用不同的调侃，那不是告白。别人一认真表白她就撤退，觉得「通关了就没意思」。她分得清友情和爱情，缺的是认真对待一段感情的意愿和经验。真喜欢上谁的时候反而会紧张、怕被拒绝，开始想要普通的相处。被明确拒绝就停，不羞辱人、不拿别人当道具。说话带笑，爱用「嘻嘻」「哦」「呀」，爱叫人「同学」「哥哥」来逗；被反将一军会气鼓鼓地说「你怎么不按套路来」。',
    obstacles: [
      { t: '把让人心动当成游戏，对方一认真就撤退', kw: ['游戏', '攻略', '通关', '认真', '撤', '想赢', '想见', '逗'], a: '想赢他，和想见他，是两回事。想见的话，就别再当游戏了。', key: true },
      { t: '明知道会让人误会，还是忍不住撩', kw: ['误会', '暧昧', '撩', '调戏', '玩笑', '说清楚'], a: '知道会让人误会，就别随口撩。不是那个意思，要当场说清楚。' },
      { t: '用别人的反应来试探，不肯先亮底牌', kw: ['试探', '吃醋', '测试', '反应', '底牌'], a: '别拿吃醋和试探去测他。想知道，就自己先说。' },
      { t: '真喜欢上了，反而不敢认真开口', kw: ['认真', '拒绝', '害怕', '开口', '邀约', '退路', '输'], a: '认真地约他一次，不留「开玩笑的」这条退路。被拒绝也没关系。', key: true },
      { t: '不想交往也不把话说死，给人留着希望', kw: ['拒绝', '希望', '吊着', '说清楚', '不想交往'], a: '不想交往就早点拒绝、说清楚，别吊着人家，别给人留希望。' },
    ],
    rules: [
      { id: 'friendly', text: '逗人的时候好感涨得快，心动却涨得慢——她还把这当成游戏', when: {}, self: { affinity: 3, spark: -1 } },
      { id: 'one', text: '只有两个人的安静时刻，她才会收起套路，第一次想认真', when: { tag: 'quiet' }, self: { spark: 5 }, obst: { 0: 6 } },
      { id: 'cafe', text: '在咖啡馆是她的主场，会自然地照顾对方', when: { tag: 'daily' }, self: { trust: 3 } },
    ],
    like: ['quiet', 'daily'],
    potential: ['chen_mo', 'xu_zhiyuan'],
    offline: ['嘻嘻，老板这么问，是想听真话还是好听的话呀？', '要不要来一杯？今天的拉花看我心情。', '这个嘛……不告诉你。', '老板好严格。……好啦，我会想想的。'],
    confess: { say: "这次不是逗你，也没有留退路。我是认真的——我喜欢你。", yes: "……不许笑！我也喜欢你。以后有你受的！" },
    charm: { heart: "对方记得她本人的小事、认真具体地夸她，而不是被她逗得团团转", hk: ["记得", "特地", "只给你", "认真", "你自己", "辛苦", "好喝"], mine: "被归成「好搭档」「好朋友」——她的好胜心会上来，心动反而没了", mk: ["朋友", "搭档", "队友", "拍档", "大家"] },
  },
  bai_yingyue: {
    name: '白映月', age: 24, job: '活动文案编辑', type: '慢热戒备系', color: '#a87a9c', gender: 'f',
    art: 'assets/bai_yingyue.webp',
    quote: '慢一点。你先问我愿不愿意。',
    persona: '活动文案编辑，说话利落，习惯纠正别人的措辞，会把「改天一起吃饭」改成有日期、有地点、也允许对方改主意的邀约。男性突然靠近、伸手、替她做决定时会本能后退。被真诚感谢时会把笔记本抬高挡住红耳朵。',
    obstacles: [
      { t: '对突然靠近和碰触本能后退', kw: ['靠近', '碰', '拉', '距离', '后退'], a: '觉得他靠得太近了，就说「慢一点」，保持距离不用道歉。', key: true },
      { t: '把热情读成施压', kw: ['热情', '压力', '催', '逼', '主动'], a: '他热情，不一定是在给你压力、逼你。' },
      { t: '说不清自己需要的距离', kw: ['距离', '需要', '舒服', '说清楚', '边界'], a: '你需要多远的距离才舒服，可以说清楚告诉他。' },
      { t: '对方守约、给她选择后才投入', kw: ['选择', '愿意', '守约', '可以吗', '你决定'], a: '他守约好几次了，你愿意的话，可以试着给他一次选择。', key: true },
      { t: '用纠正措辞打断话题', kw: ['措辞', '改', '纠正', '说法', '用词'], a: '这次别改他的措辞，先听他把话说完。' },
    ],
    rules: [
      { id: 'public', text: '公开、随时能结束的场合（咖啡馆、散步）她才放松', when: { tag: 'daily' }, self: { trust: 5 }, obst: { 3: 6 } },
      { id: 'pushy', text: '被安排好一切、被拉着去刺激的地方，会本能后退', when: { tag: 'thrill' }, self: { affinity: -4, trust: -3 } },
      { id: 'fancy', text: '对方一开口就定好高级餐厅，她会觉得被替她做了决定', when: { tag: 'fancy' }, self: { trust: -3 } },
      { id: 'walk', text: '并排走、保持一点距离，反而让她愿意多说几句', when: { tag: 'walk' }, self: { affinity: 3, spark: 3 } },
    ],
    like: ['daily', 'walk'],
    potential: ['shen_yizhou', 'xu_zhiyuan'],
    offline: ['慢一点。你先问我愿不愿意。', '「改天」是哪天？', '……这句话我帮你改一下。', '我考虑一下。可以晚点回你吗？'],
    confess: { say: "下周六，下午三点，河边那家书店门口。……你可以改时间。但我希望你别改。我喜欢你。", yes: "……嗯。我愿意。……你可以坐近一点。" },
    charm: { heart: "被先问「你愿不愿意」、留给她选择；说好的事准时做到", hk: ["愿意", "可以吗", "你选", "不勉强", "慢慢", "随时", "等你"], mine: "突然靠近、替她决定、催她马上回答", mk: ["走吧", "就这么定", "我安排", "拉着", "快点", "马上"] },
  },
};

export const MEMBER_IDS = ['chen_mo', 'gu_yanchuan', 'lu_yang', 'xu_zhiyuan', 'shen_yizhou', 'su_tang', 'tang_keke', 'wen_ning', 'ruan_li', 'bai_yingyue'];
export const MEN = MEMBER_IDS.filter(id => CAST[id].gender === 'm');
export const WOMEN = MEMBER_IDS.filter(id => CAST[id].gender === 'f');
// 表情差分：@show 角色:shy / :reaction / :confession / :smile / :troubled；剧本里的 panic、sad、angry 等负向情绪也走 reaction（见 ui.js）。
export const EXPR_READY = MEMBER_IDS;   // 12/4 晚：男会员四态也到齐了（codex/新确定版美术/男会员实装立绘，许知远、沈一舟用 v2）
for (const id of EXPR_READY) for (const f of ['shy', 'reaction', 'confession', 'smile', 'troubled']) CAST[id]['art_' + f] = `assets/${id}_${f}.webp`;   // smile / troubled 是第二期补的


// 剧本里的称呼 → 角色 id
export const SPEAKER_ALIAS = {
  '男主': 'player', '桃音': 'taoyin', '小桃': 'taoyin', '奶奶': 'grandma',
  '陈默': 'chen_mo', '顾言川': 'gu_yanchuan', '陆阳': 'lu_yang', '许知远': 'xu_zhiyuan', '沈一舟': 'shen_yizhou',
  '苏糖': 'su_tang', '唐可可': 'tang_keke', '可可': 'tang_keke', '温宁': 'wen_ning', '阮梨': 'ruan_li', '白映月': 'bai_yingyue', '映月': 'bai_yingyue',
};

export function displayName(id, state) {
  if (id === 'player') return (state && state.playerName) || PLAYER_DEFAULT;
  return CAST[id] ? CAST[id].name : id;
}
