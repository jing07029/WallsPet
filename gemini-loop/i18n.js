// StarPet Desktop Pet & Antigravity Theme — 5-Language i18n Pack (zh-CN / zh-TW / en / ja / ko)
(function (global) {
  "use strict";

  const SUPPORTED_LANGS = ["zh-CN", "zh-TW", "en", "ja", "ko"];
  const LANG_BUTTONS = [
    { id: "zh-CN", label: "简中" },
    { id: "zh-TW", label: "繁中" },
    { id: "en", label: "EN" },
    { id: "ja", label: "日本語" },
    { id: "ko", label: "한국어" },
  ];

  // Context-aware SC -> TC phrase map before char-by-char fallback
  const TW_PHRASES = [
    ["Antigravity", "Antigravity"],
    ["激活", "啟用"],
    ["壁纸", "桌布"],
    ["图标", "圖示"],
    ["窗口", "視窗"],
    ["鼠标", "滑鼠"],
    ["光标", "游標"],
    ["设置", "設定"],
    ["插件", "擴充功能"],
    ["刷新", "重新整理"],
    ["本地化", "在地化"],
    ["本地", "本機"],
    ["解压", "解壓縮"],
    ["自定义", "自訂"],
    ["默认", "預設"],
    ["链接", "連結"],
    ["代码", "程式碼"],
    ["触发", "觸發"],
    ["头发", "頭髮"],
    ["发夹", "髮夾"],
    ["发丝", "髮絲"],
    ["发呆", "發呆"],
    ["发光", "發光"],
    ["发送", "傳送"],
    ["发现", "發現"],
    ["发出", "發出"],
    ["发生", "發生"],
    ["发布", "發布"],
    ["干劲", "幹勁"],
    ["小鱼干", "小魚乾"],
    ["环绕", "環繞"],
    ["饼干", "餅乾"],
    ["之后", "之後"],
    ["背后", "背後"],
    ["后面", "後面"],
    ["以后", "以後"],
    ["皇后", "皇后"],
    ["剩余", "剩餘"],
    ["其余", "其餘"],
    ["稀余", "稀宇"],
    ["一只", "一隻"],
    ["两只", "兩隻"],
    ["整只", "整隻"],
    ["只有", "只有"],
    ["只是", "只是"],
    ["只要", "只要"],
    ["画面", "畫面"],
    ["桌面", "桌面"],
    ["界面", "介面"],
    ["软件", "軟體"],
    ["硬件", "硬體"],
    ["内存", "記憶體"],
    ["网络", "網路"],
    ["端口", "連接埠"],
    ["信息", "訊息"],
    ["日志", "日誌"],
    ["文件", "檔案"],
    ["数据", "資料"],
    ["账号", "帳號"],
    ["登录", "登入"],
    ["通过", "通過"],
    ["响应", "回應"],
    ["视频", "影片"],
    ["动画", "動畫"],
    ["质感", "質感"],
    ["微晶", "微晶"],
    ["屏幕", "螢幕"],
    ["复制", "複製"],
    ["粘贴", "貼上"],
    ["拖拽", "拖曳"],
    ["拖动", "拖動"],
    ["覆盖", "覆蓋"],
    ["检查更新", "檢查更新"],
    ["重开", "重啟"],
    ["重启", "重新啟動"],
    ["里头", "裡頭"],
    ["这里", "這裡"],
    ["那里", "那裡"],
    ["哪里", "哪裡"],
    ["家里", "家裡"],
    ["手里", "手裡"],
    ["心里", "心裡"],
    ["眼里", "眼裡"],
    ["什么", "什麼"],
    ["怎么", "怎麼"],
    ["这么", "這麼"],
    ["那么", "那麼"],
    ["为什么", "為什麼"],
    ["云端", "雲端"],
    ["星云", "星雲"],
    ["乌云", "烏雲"],
    ["加载", "載入"],
    ["干扰", "干擾"],
    ["干涉", "干涉"],
    ["干嘛", "幹嘛"],
    ["能干", "能幹"],
    ["干饭", "乾飯"],
    ["里面", "裡面"],
    ["服务器", "伺服器"],
    ["程序", "程式"],
    ["支持", "支援"],
    ["项目", "專案"],
    ["硬盘", "硬碟"],
    ["公里", "公里"],
    ["英里", "英里"],
    ["邻里", "鄰里"],
    ["乡里", "鄉里"],
    ["修复", "修復"],
    ["长发", "長髮"],
    ["毛发", "毛髮"],
    ["控制", "控制"],
    ["防御", "防禦"],
    ["签到", "簽到"],
    ["连签", "連簽"],
    ["已签", "已簽"],
    ["犯困", "犯睏"],
    ["投喂", "投餵"],
    ["追踪", "追蹤"],
    ["光标", "游標"],
  ];

  const S2T_MAP = {
    万:"萬",与:"與",专:"專",业:"業",丛:"叢",东:"東",丝:"絲",丢:"丟",两:"兩",严:"嚴",丧:"喪",个:"個",丰:"豐",临:"臨",为:"為",丽:"麗",举:"舉",么:"麼",义:"義",乌:"烏",乐:"樂",乔:"喬",习:"習",乡:"鄉",书:"書",买:"買",乱:"亂",争:"爭",于:"於",亏:"虧",云:"雲",亚:"亞",产:"產",亲:"親",亿:"億",仅:"僅",从:"從",仑:"侖",仓:"倉",仪:"儀",们:"們",价:"價",众:"眾",优:"優",伙:"夥",会:"會",伞:"傘",伟:"偉",传:"傳",伤:"傷",伦:"倫",伪:"偽",伴:"伴",侣:"侶",侦:"偵",侨:"僑",候:"候",值:"值",倾:"傾",假:"假",偿:"償",储:"儲",儿:"兒",兑:"兌",党:"黨",兰:"蘭",关:"關",兴:"興",养:"養",内:"內",冈:"岡",册:"冊",写:"寫",军:"軍",农:"農",冬:"冬",冰:"冰",冲:"衝",决:"決",况:"況",冻:"凍",净:"淨",准:"準",凉:"涼",凌:"淩",减:"減",凤:"鳳",凭:"憑",凯:"凱",击:"擊",凿:"鑿",划:"劃",则:"則",刚:"剛",创:"創",删:"刪",别:"別",制:"製",刷:"刷",刺:"刺",刻:"刻",剂:"劑",剑:"劍",剧:"劇",剩:"剩",力:"力",劝:"勸",办:"辦",务:"務",动:"動",助:"助",努:"努",励:"勵",劲:"勁",劳:"勞",势:"勢",勋:"勳",勤:"勤",匀:"勻",匆:"匆",区:"區",医:"醫",千:"千",升:"升",华:"華",协:"協",单:"單",卖:"賣",卢:"盧",卫:"衛",印:"印",却:"卻",卷:"捲",厂:"廠",厅:"廳",历:"歷",厉:"厲",压:"壓",厌:"厭",厕:"廁",厢:"廂",厦:"廈",厨:"廚",参:"參",双:"雙",发:"發",变:"變",叙:"敘",台:"台",叶:"葉",号:"號",吃:"吃",合:"合",同:"同",后:"後",吐:"吐",吓:"嚇",吗:"嗎",员:"員",呗:"唄",呢:"呢",周:"周",响:"響",哑:"啞",哗:"嘩",哥:"哥",哦:"哦",哩:"哩",哪:"哪",哭:"哭",哺:"哺",唐:"唐",售:"售",唯:"唯",唱:"唱",商:"商",啥:"啥",啦:"啦",喂:"餵",善:"善",喊:"喊",喜:"喜",喝:"喝",喷:"噴",叹:"嘆",嘴:"嘴",器:"器",噪:"噪",嚼:"嚼",启:"啟",咏:"詠",唤:"喚",噜:"嚕",哒:"噠",围:"圍",团:"團",园:"園",困:"困",国:"國",图:"圖",圆:"圓",圈:"圈",圣:"聖",场:"場",址:"址",坏:"壞",坐:"坐",坚:"堅",坛:"壇",坝:"壩",垒:"壘",城:"城",培:"培",堂:"堂",堆:"堆",堕:"墮",报:"報",堵:"堵",填:"填",墙:"牆",增:"增",墨:"墨",壁:"壁",复:"復",显:"顯",赛:"賽",挚:"摯",绒:"絨",娇:"嬌",学:"學",张:"張",档:"檔",罗:"羅",逻:"邏",艺:"藝",橱:"櫥",键:"鍵",掷:"擲",
    头:"頭",实:"實",宝:"寶",宠:"寵",审:"審",宽:"寬",宾:"賓",导:"導",寿:"壽",将:"將",寻:"尋",对:"對",尘:"塵",尝:"嘗",尴:"尷",尬:"尬",届:"屆",属:"屬",屡:"屢",岁:"歲",岛:"島",岩:"岩",币:"幣",师:"師",帅:"帥",带:"帶",帧:"幀",帮:"幫",常:"常",干:"乾",广:"廣",庄:"莊",庆:"慶",底:"底",库:"庫",应:"應",庙:"廟",废:"廢",开:"開",异:"異",弃:"棄",弹:"彈",强:"強",归:"歸",录:"錄",当:"當",彩:"彩",影:"影",彻:"徹",征:"徵",待:"待",很:"很",得:"得",御:"御",循:"循",微:"微",心:"心",忆:"憶",忧:"憂",怀:"懷",态:"態",怂:"慫",怜:"憐",思:"思",急:"急",性:"性",怪:"怪",总:"總",恋:"戀",恐:"恐",恶:"惡",恼:"惱",悄:"悄",悬:"懸",悲:"悲",惊:"驚",惑:"惑",情:"情",惨:"慘",惯:"慣",想:"想",惹:"惹",愁:"愁",愉:"愉",意:"意",愚:"愚",爱:"愛",感:"感",愧:"愧",愿:"願",慈:"慈",慌:"慌",慎:"慎",慢:"慢",懒:"懶",懂:"懂",戏:"戲",战:"戰",户:"戶",才:"才",扎:"扎",扑:"撲",打:"打",托:"托",扣:"扣",执:"執",扩:"擴",扫:"掃",扬:"揚",扰:"擾",抚:"撫",抛:"拋",抓:"抓",投:"投",护:"護",折:"折",抢:"搶",披:"披",抬:"抬",抱:"抱",抹:"抹",抽:"抽",担:"擔",拉:"拉",拍:"拍",拥:"擁",拨:"撥",择:"擇",拿:"拿",挂:"掛",指:"指",按:"按",挑:"挑",挖:"挖",挣:"掙",挤:"擠",挥:"揮",换:"換",损:"損",摇:"搖",搜:"搜",搞:"搞",搬:"搬",搭:"搭",摆:"擺",摘:"摘",摸:"摸",撑:"撐",撞:"撞",播:"播",擦:"擦",收:"收",改:"改",放:"放",政:"政",故:"故",效:"效",敌:"敵",敏:"敏",救:"救",教:"教",散:"散",数:"數",整:"整",斗:"鬥",斩:"斬",断:"斷",新:"新",方:"方",无:"無",既:"既",时:"時",旷:"曠",明:"明",星:"星",映:"映",春:"春",昨:"昨",晒:"曬",晓:"曉",晕:"暈",晚:"晚",晴:"晴",暖:"暖",暗:"暗",暂:"暫",更:"更",曾:"曾",替:"替",最:"最",月:"月",朋:"朋",服:"服",望:"望",朝:"朝",期:"期",木:"木",术:"術",机:"機",杀:"殺",杂:"雜",权:"權",条:"條",来:"來",杯:"杯",极:"極",构:"構",果:"果",枝:"枝",架:"架",某:"某",染:"染",查:"查",标:"標",栈:"棧",栏:"欄",树:"樹",样:"樣",格:"格",框:"框",桌:"桌",梦:"夢",检:"檢",棉:"棉",棒:"棒",楼:"樓",概:"概",槽:"槽",模:"模",樱:"櫻",欢:"歡",欧:"歐",欲:"欲",歌:"歌",正:"正",步:"步",武:"武",死:"死",残:"殘",段:"段",毅:"毅",母:"母",每:"每",比:"比",毛:"毛",气:"氣",水:"水",永:"永",汉:"漢",汗:"汗",池:"池",汤:"湯",没:"沒",沉:"沉",沙:"沙",沟:"溝",河:"河",油:"油",治:"治",泉:"泉",波:"波",注:"注",泪:"淚",泰:"泰",泳:"泳",洗:"洗",洛:"洛",洞:"洞",流:"流",浅:"淺",测:"測",海:"海",涂:"塗",消:"消",涌:"湧",涉:"涉",浮:"浮",浴:"浴",涨:"漲",润:"潤",清:"清",渐:"漸",渔:"漁",满:"滿",漂:"漂",漏:"漏",演:"演",漫:"漫",潜:"潛",潮:"潮",激:"激",火:"火",灭:"滅",灯:"燈",灵:"靈",灾:"災",灿:"燦",炉:"爐",点:"點",炼:"煉",烂:"爛",热:"熱",焦:"焦",焰:"焰",然:"然",烧:"燒",烦:"煩",爷:"爺",牌:"牌",物:"物",特:"特",状:"狀",犹:"猶",独:"獨",狮:"獅",猫:"貓",献:"獻",玄:"玄",玉:"玉",王:"王",玩:"玩",现:"現",环:"環",珍:"珍",珠:"珠",班:"班",球:"球",理:"理",琴:"琴",画:"畫",电:"電",界:"界",留:"留",略:"略",番:"番",畅:"暢",疑:"疑",疲:"疲",痛:"痛",登:"登",白:"白",百:"百",的:"的",皱:"皺",盘:"盤",盛:"盛",盲:"盲",直:"直",看:"看",真:"真",眠:"眠",眼:"眼",着:"著",睡:"睡",督:"督",瞎:"瞎",瞬:"瞬",瞳:"瞳",矛:"矛",知:"知",短:"短",石:"石",研:"研",破:"破",硬:"硬",碎:"碎",碗:"碗",磁:"磁",磨:"磨",礼:"禮",社:"社",神:"神",祝:"祝",福:"福",秘:"秘",种:"種",科:"科",秒:"秒",积:"積",称:"稱",移:"移",稳:"穩",究:"究",空:"空",穿:"穿",突:"突",窃:"竊",窗:"窗",立:"立",站:"站",竞:"競",章:"章",竟:"竟",童:"童",端:"端",笑:"笑",笔:"筆",符:"符",第:"第",等:"等",签:"籤",简:"簡",算:"算",管:"管",箱:"箱",篇:"篇",粉:"粉",精:"精",系:"系",素:"素",索:"索",紧:"緊",紫:"紫",繁:"繁",红:"紅",约:"約",级:"級",纪:"紀",纯:"純",纳:"納",纵:"縱",纷:"紛",纸:"紙",纹:"紋",线:"線",练:"練",组:"組",细:"細",终:"終",经:"經",结:"結",给:"給",统:"統",继:"繼",绩:"績",绪:"緒",续:"續",维:"維",绿:"綠",编:"編",缓:"緩",缘:"緣",缝:"縫",缩:"縮",网:"網",置:"置",美:"美",群:"群",羽:"羽",翻:"翻",老:"老",考:"考",者:"者",耐:"耐",耳:"耳",聊:"聊",职:"職",联:"聯",聪:"聰",声:"聲",肉:"肉",肩:"肩",肯:"肯",胜:"勝",脑:"腦",脚:"腳",脸:"臉",脱:"脫",脾:"脾",腾:"騰",自:"自",致:"致",舒:"舒",舞:"舞",航:"航",色:"色",艳:"艷",节:"節",花:"花",芽:"芽",茶:"茶",草:"草",荣:"榮",药:"藥",荷:"荷",获:"獲",萌:"萌",落:"落",蓝:"藍",藏:"藏",苏:"蘇",虽:"雖",虫:"蟲",蛋:"蛋",融:"融",表:"表",补:"補",装:"裝",裙:"裙",裤:"褲",裹:"裹",西:"西",要:"要",见:"見",观:"觀",规:"規",视:"視",觉:"覺",解:"解",言:"言",计:"計",认:"認",讨:"討",让:"讓",议:"議",记:"記",讲:"講",许:"許",论:"論",设:"設",证:"證",评:"評",识:"識",词:"詞",译:"譯",诗:"詩",试:"試",话:"話",该:"該",详:"詳",语:"語",误:"誤",说:"說",请:"請",读:"讀",课:"課",谁:"誰",调:"調",谈:"談",谢:"謝",谨:"謹",谱:"譜",谷:"谷",豆:"豆",象:"象",贝:"貝",负:"負",贡:"貢",财:"財",责:"責",败:"敗",货:"貨",质:"質",购:"購",贴:"貼",贵:"貴",费:"費",资:"資",赏:"賞",赞:"讚",赢:"贏",走:"走",起:"起",超:"超",越:"越",足:"足",跃:"躍",跑:"跑",跟:"跟",路:"路",跳:"跳",踩:"踩",身:"身",躲:"躲",车:"車",轨:"軌",转:"轉",轮:"輪",软:"軟",轻:"輕",载:"載",辉:"輝",辑:"輯",输:"輸",辞:"辭",边:"邊",达:"達",过:"過",迈:"邁",迎:"迎",运:"運",近:"近",还:"還",这:"這",进:"進",远:"遠",违:"違",连:"連",迟:"遲",追:"追",退:"退",送:"送",逃:"逃",选:"選",透:"透",逐:"逐",递:"遞",通:"通",速:"速",造:"造",逢:"逢",逛:"逛",遇:"遇",游:"遊",道:"道",遗:"遺",遥:"遙",遮:"遮",避:"避",那:"那",邮:"郵",邻:"鄰",郎:"郎",都:"都",配:"配",酒:"酒",醒:"醒",采:"採",重:"重",野:"野",里:"裡",量:"量",金:"金",针:"針",钟:"鐘",钢:"鋼",钱:"錢",钻:"鑽",铁:"鐵",铃:"鈴",银:"銀",链:"鏈",锁:"鎖",错:"錯",镜:"鏡",长:"長",门:"門",闪:"閃",闭:"閉",问:"問",闲:"閒",间:"間",闹:"鬧",闻:"聞",阅:"閱",防:"防",阳:"陽",阴:"陰",阵:"陣",阶:"階",阻:"阻",附:"附",际:"際",降:"降",限:"限",院:"院",除:"除",陪:"陪",随:"隨",隐:"隱",隔:"隔",障:"障",难:"難",雪:"雪",零:"零",雷:"雷",雾:"霧",需:"需",震:"震",静:"靜",面:"面",音:"音",韵:"韻",页:"頁",顶:"頂",项:"項",顺:"順",须:"須",顽:"頑",顾:"顧",领:"領",颇:"頗",频:"頻",颗:"顆",题:"題",额:"額",颜:"顏",风:"風",飘:"飄",飞:"飛",食:"食",饭:"飯",饮:"飲",饱:"飽",饰:"飾",饼:"餅",饿:"餓",馆:"館",首:"首",香:"香",马:"馬",驾:"駕",验:"驗",骑:"騎",骗:"騙",骚:"騷",高:"高",魔:"魔",鱼:"魚",鲜:"鮮",鸟:"鳥",鸡:"雞",鸣:"鳴",鸭:"鴨",鹅:"鵝",麦:"麥",黄:"黃",黑:"黑",默:"默",鼓:"鼓",鼠:"鼠",鼻:"鼻",齐:"齊",齿:"齒",龙:"龍",龟:"龜"
  };

  const TW_SORTED = [...TW_PHRASES].sort((a, b) => b[0].length - a[0].length);
  const TW_MAP = new Map(TW_SORTED);
  const TW_RE = new RegExp(TW_SORTED.map(([k]) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");

  function convertSimpleSpan(span) {
    let out = "";
    for (let i = 0; i < span.length; i++) {
      const ch = span[i];
      out += S2T_MAP[ch] || ch;
    }
    return out;
  }

  function toTradZh(input) {
    if (typeof input !== "string" || !input) return input;
    TW_RE.lastIndex = 0;
    let out = "";
    let last = 0;
    let m;
    while ((m = TW_RE.exec(input)) !== null) {
      if (m.index > last) out += convertSimpleSpan(input.slice(last, m.index));
      out += TW_MAP.get(m[0]) || m[0];
      last = m.index + m[0].length;
    }
    if (last < input.length) out += convertSimpleSpan(input.slice(last));
    return out;
  }

  function deepConvertTrad(val) {
    if (typeof val === "string") return toTradZh(val);
    if (Array.isArray(val)) return val.map(deepConvertTrad);
    if (val && typeof val === "object") {
      const out = {};
      for (const [k, v] of Object.entries(val)) out[k] = deepConvertTrad(v);
      return out;
    }
    return val;
  }

  const UI_BASE = {
    "zh-CN": {
      docTitle: "{name}桌宠",
      orbTitle: "点击召唤{name}回来",
      stageTooltip: "单击互动或唤醒 · 双击显示或隐藏额度 · 右键打开面板 · 拖动移动",
      tabs: { wardrobe: "衣橱", play: "互动", wallpaper: "主题", shortcuts: "快捷", settings: "设置" },
      closeTitle: "收起",
      emblemTitle: "双子星徽章",
      relaunchBtn: "加载 4K 壁纸与开关",
      relaunchingBtn: "正在重开 Antigravity…",
      pomoTitle: "点击停止番茄钟",
      quotaTitle: "点击刷新 Gemini + GPT 双额度",
      dock: {
        menu: "打开控制面板",
        quota: "点击刷新 Gemini + GPT 双额度",
        feed: "抛掷星光零食",
        wand: "逗猫星光棒（开启/关闭）",
        dim: "切换背景亮度",
        dock: "贴回桌面 / 窗口角落",
        close: "隐藏桌宠",
      },
      wardrobe: {
        title: "星光配饰衣橱", equipped: "佩戴中", clickEquip: "点击佩戴",
        accs: {
          none: { name: "原初星姿", desc: "经典原装" },
          halo: { name: "星轨圣环", desc: "悬浮光环" },
          glasses: { name: "赛博星框", desc: "蓝粉镜框" },
          crown: { name: "星海小冠", desc: "鎏金星冠" },
          orbit: { name: "双子卫星", desc: "环绕双星" },
          wings: { name: "极光羽翼", desc: "光之小翼" },
        },
      },
      play: {
        snackTitle: "星光零食铺",
        toyTitle: "互动玩具与星象工具", wandActive: "星光棒中", wandIdle: "逗猫星光棒",
        strollStop: "停止散步", strollStart: "自由散步", fortuneBtn: "星象签",
        pomoLabel: "专注番茄钟", pomoRem: "（剩 {n} 分）", minUnit: "{n}分", pomoStop: "停",
        specialTitle: "招牌特别动作",
        theaterTitle: "全套动作放映厅（{n} 组）", collapse: "收起 ▴", expand: "展开 ▾",
      },
      specialActions: {
        "zerog": {
          "label": "失重浮空",
          "bubble": "警告：局部重力场关闭！反重力倒挂漂浮启动✨"
        },
        "musicbox": {
          "label": "八音盒",
          "bubble": "呼噜呼噜♪ 这是只唱给你听的星光八音盒~"
        },
        "dizzy": {
          "label": "晃晕",
          "bubble": "哇啊啊——停止旋转！我的猫耳陀螺仪过载了💫"
        },
        "wall_bonk": {
          "label": "撞墙",
          "bubble": "咚！撞到次元壁了喵，还好猫耳很有弹性💫"
        },
        "sky_high": {
          "label": "顶边漂浮",
          "bubble": "好高呀！已经进入反重力平流层，风景绝美☁"
        },
        "ahoge_radar": {
          "label": "呆毛雷达",
          "bubble": "滴滴…呆毛雷达收到来自仙女座的 PR 合并请求📡"
        },
        "tail_alarm": {
          "label": "猫尾警报",
          "bubble": "呀！！连续偷袭尾巴三次，毛绒防卫警报启动🚨"
        },
        "heterochromia": {
          "label": "异色瞳凝视",
          "bubble": "一直盯着看会害羞的啦…左眼樱红、右眼星金，记住咯♥"
        },
        "tsundere_bonk": {
          "label": "傲娇反击",
          "bubble": "连戳七下！没收 999 Token 当猫粮税！…开玩笑啦💦"
        }
      },
      snacks: {
        token: { short: "Token", name: "星光 Token", sub: "香脆零食" },
        matcha: { short: "抹茶小鱼干", name: "抹茶小鱼干", sub: "最爱零食" },
        espresso: { short: "星云特浓", name: "星云特浓", sub: "加速 12s" },
        marshmallow: { short: "软糖", name: "反重力软糖", sub: "失重 10s" },
      },
      clips: {
        click_happy: "开心跃动", click_shy: "害羞惊讶", click_tickle: "挠痒咯咯", click_tsundere: "傲娇生气",
        click_wave: "元气挥手", eat_token: "吃 Token", work_think: "深度思考", work_tool: "工具执行",
        work_wait: "等待确认", work_result: "清点归档", work_success: "任务完成", work_error: "遇到异常",
        drag: "悬空晃脚", move_step: "漂浮踏步", turn: "东张西望", idle: "悠闲呼吸",
      },
      wp: {
        presetLabel: "玻璃质感材质", textureLabel: "微晶磨砂纹理", specularLabel: "光标微光追踪",
        modeLabel: "壁纸模式", modeVideo: "4K 动态", modeImage: "2K 静态", modeOff: "原版",
        dimLabel: "背景亮度", blurLabel: "背景模糊", pickBtn: "导入本地视频/图片壁纸", refreshBtn: "刷新", activateNow: "立即激活",
        presets: { crystal: "晶曜", velvet: "丝绒", aurora: "极光" },
        presetsFull: { crystal: "晶曜磨砂", velvet: "丝绒暗金", aurora: "极光棱镜" },
        dims: { "0.38": "极暗", "0.52": "偏暗", "0.68": "适中", "0.78": "较亮" },
        blurs: { "0": "清晰", "6": "微雾", "14": "柔和", "24": "深模糊" },
      },
      sc: {
        newChat: "新建对话", openSettings: "打开设置", plugins: "插件面板", automations: "定时任务",
        preset: "切换质感", dock: "贴回角落", pat: "摸摸头", feed: "投喂星糖",
        wandOn: "收星光棒", wandOff: "逗猫星光", fortune: "今日抽签",
        strollStop: "停散步", strollStart: "去散步", entrance: "入场动画", reload: "重载主题",
        embeddedBadge: "内嵌随行", freeDesktopOn: "全桌面自由 ✓", freeDesktopOff: "切全桌面自由",
        connectedVer: "已连接 Antigravity · v{v}", disconnectedPort: "未连主题端口",
        hidePet: "隐藏桌宠", loadWallpaper: "加载壁纸",
      },
      set: {
        langLabel: "界面与对话语言",
        agyStartup: "随 Antigravity 启动",
        agyStartupHint: "从桌面或开始菜单打开时，同步启动桌宠并加载壁纸。",
        agyStartupUnavailable: "未找到标准快捷方式，可用 start-windows.bat 启动。",
        agyStartupPartial: "部分入口已变更，关闭再开启可重新关联。",
        agyStartupError: "无法更新快捷方式，请重新打开设置并重试。",

        quotaTitle: "Gemini + GPT 双额度", remaining: "剩余 {n}%", quotaResetAt: "重置 {time}",

        refresh: "立即刷新双额度",
        hostModeLabel: "窗口宿主模式", hostModeVal: "内嵌随行 · 跨平台",
        freeDesktopLabel: "全桌面自由悬浮（脱离 Antigravity）",
        autoStrollLabel: "空闲自动漫步巡逻",
        soundLabel: "互动与星光合成音效",
        bubblesLabel: "状态与语录气泡",
        sizeLabel: "桌宠尺寸", sizeS: "小", sizeM: "中", sizeL: "大",
        hidePet: "隐藏桌宠",
        refreshing: "刷新中…",
        liveBadge: "实时",
        staleBadge: "缓存",
        unavailableBadge: "暂无数据",
        quotaUnavailableHead: "暂无可用额度数据",
        quotaUnavailableSub: "请启动并登录 Antigravity 或 Codex CLI 后重试。",
      },
      work: {
        think: "思考中…", tool: "正在调用工具…", wait: "等待你的确认…",
        result: "整理结果中…", success: "任务完成", error: "遇到异常",
      },
      toast: {
        opened: "已打开 {label}", needRelaunch: "请先点击「加载 4K 壁纸与开关」", companionDown: "伴侣服务暂时无响应",

        presetToast: "切换质感：{name}✦", pickWp: "请选择本地视频或图片壁纸…", pickedWp: "已替换壁纸：{name}",
        wandOn: "逗猫星光棒已开启！在猫猫周围晃动/点击逗我扑击✦", wandOff: "收起星光棒啦~",
        wandMiss: "咻——差点就扑到星光啦喵✦", wandCatch: "嘿呀！抓到星光小点啦~ 反应很快吧喵✦",
        pomoStart: "开启 {n} 分钟专注番茄钟，我陪你一起保持心流⏱",
        pomoStop: "已结束专注番茄钟~",
        pomoDone: "番茄钟完成！起身喝口水、伸个懒腰吧喵~",
        hourlyChime: "整点报时 {h}:00 啦，喝口水活动下肩膀吧喵~",
        napPopup: "💤 闭眼小憩",
        napFallback: "呼呼… 闭上眼睛盖好星云小毯子打个盹💤",
        strollPause: "散步停下来歇会儿啦~",
        rubPurr: "呼噜呼噜…这样顺毛摸头好舒服喵♥", rubPopup: "顺毛呼噜 ♥", rubStart: "呼噜~ ✨",
        safeLand: "哒！轻盈落地，零震动零噪音✦",
        attachAgy: "已切换为仅随 Antigravity", detachFree: "已切换为全桌面自由悬浮✨",
        strollOn: "已开启空闲全屏自由漫步~", strollOff: "已关闭自动漫步",
        dimToast: "背景亮度：{label}", texOn: "已开启微晶磨砂纹理", texOff: "已关闭磨砂纹理",
        specOn: "已开启光标微光追踪", specOff: "已关闭微光追踪",
        wpOff: "已还原原生外观", wpVideo: "已切换 4K 动态壁纸", wpImage: "已切换 2K 静态壁纸",
        langChanged: "已切换语言：{label}✦",
        welcomeBack: "{name}回来啦~",
        quotaTapRemain: "⚡ 最低剩余 {n}%",
        wakeUpBubble: "唔…揉揉眼睛醒来啦，睡饱满血复活✨",
      },
      quotaSrv: {
        weekly: "本周",
        daily: "今日",
        hours: "{n}小时",
        unavailableHead: "暂无可用额度数据",
        unavailableSub: "请启动并登录 Antigravity 或 Codex CLI 后重试。",
        offlineCache: "离线缓存",
        unavailableBadge: "暂无数据",
      },
      sidebar: {
        hakimi: "{name}",
        toggleTitle: "显示 / 隐藏 {name}桌宠",
        dimTitle: "切换背景亮度（极暗 / 偏暗 / 适中 / 较亮）",
        blurTitle: "切换背景模糊（清晰 / 微雾 / 柔和 / 深模糊）",
        matTitle: "切换玻璃质感（晶曜 / 丝绒 / 极光）",

      },
    },

    en: {
      docTitle: "{name} Pet",
      orbTitle: "Click to summon {name} back",
      stageTooltip: "Click to interact or wake · Double-click to toggle quotas · Right-click for the panel · Drag to move",
      tabs: { wardrobe: "Wardrobe", play: "Play", wallpaper: "Theme", shortcuts: "Quick", settings: "Setup" },
      closeTitle: "Close",
      emblemTitle: "Gemini Star Emblem",
      relaunchBtn: "Load 4K Wallpaper & Controls",
      relaunchingBtn: "Relaunching Antigravity…",
      pomoTitle: "Click to stop Pomodoro",
      quotaTitle: "Click to refresh Gemini + GPT quotas",
      dock: {
        menu: "Open Control Panel",
        quota: "Click to refresh Gemini + GPT quotas",
        feed: "Toss Starlight Treat",
        wand: "Cat Starlight Wand (Toggle)",
        dim: "Cycle Backdrop Brightness",
        dock: "Snap Back to Corner",
        close: "Hide Pet",
      },
      wardrobe: {
        title: "Starlight Accessories", equipped: "Equipped", clickEquip: "Click to equip",
        accs: {
          none: { name: "Original Form", desc: "Classic outfit" },
          halo: { name: "Orbit Halo", desc: "Floating halo" },
          glasses: { name: "Cyber Frames", desc: "Neon shades" },
          crown: { name: "Star Crown", desc: "Gilded tiara" },
          orbit: { name: "Twin Satellites", desc: "Orbiting stars" },
          wings: { name: "Aurora Wings", desc: "Luminous wings" },
        },
      },
      play: {
        snackTitle: "Starlight Snack Bar",
        toyTitle: "Toys & Astral Tools", wandActive: "Wand Active", wandIdle: "Starlight Wand",
        strollStop: "Stop Stroll", strollStart: "Free Stroll", fortuneBtn: "Fortune",
        pomoLabel: "Focus Pomodoro", pomoRem: "({n}m left)", minUnit: "{n}m", pomoStop: "Stop",
        specialTitle: "Signature Actions",
        theaterTitle: "Motion Theater ({n} clips)", collapse: "Hide ▴", expand: "Show ▾",
      },
      specialActions: {
        "zerog": {
          "label": "Zero-G Float",
          "bubble": "Gravity disabled! Upside-down floating engaged✨"
        },
        "musicbox": {
          "label": "Music Box",
          "bubble": "Purr♪ Here's a tiny starlight music box just for you~"
        },
        "dizzy": {
          "label": "Dizzy",
          "bubble": "Whoa-oa-oa! The stars are spinning everywhere💫💦"
        },
        "wall_bonk": {
          "label": "Wall Bonk",
          "bubble": "Bonk—good thing my bangs softened that landing💢"
        },
        "sky_high": {
          "label": "Sky Float",
          "bubble": "At the top of the sky! One small paw for catkind🚀"
        },
        "ahoge_radar": {
          "label": "Ahoge Radar",
          "bubble": "Beep… Ahoge radar received a PR merge request from Andromeda📡"
        },
        "tail_alarm": {
          "label": "Tail Alarm",
          "bubble": "Eek!! Poked my tail 3 times—fluffy defense siren activated🚨"
        },
        "heterochromia": {
          "label": "Odd-Eyed Gaze",
          "bubble": "Staring so closely makes me shy… sakura left, star-gold right♥"
        },
        "tsundere_bonk": {
          "label": "Tsundere Bonk",
          "bubble": "Seven pokes?! Fine, seizing 999 Tokens as treat tax! …Just kidding💦"
        }
      },
      snacks: {
        token: { short: "Token", name: "Starlight Token", sub: "Crunchy snack" },
        matcha: { short: "Matcha", name: "Matcha Fish", sub: "Favorite treat" },
        espresso: { short: "Espresso", name: "Nebula Roast", sub: "12s Boost" },
        marshmallow: { short: "Mallow", name: "Zero-G Mallow", sub: "10s Float" },
      },
      clips: {
        click_happy: "Happy Hop", click_shy: "Shy Blush", click_tickle: "Tickle Laugh", click_tsundere: "Tsundere Hiss",
        click_wave: "Cheery Wave", eat_token: "Snack Time", work_think: "Deep Think", work_tool: "Tool Exec",
        work_wait: "Awaiting You", work_result: "Archiving", work_success: "Task Done", work_error: "Alert Glitch",
        drag: "Dangling Drag", move_step: "Float Walk", turn: "Look Around", idle: "Calm Idle",
      },
      wp: {
        presetLabel: "Glass Material", textureLabel: "Frosted Micro-Grain", specularLabel: "Cursor Specular Glow",
        modeLabel: "Wallpaper Mode", modeVideo: "4K Video", modeImage: "2K Image", modeOff: "Native",
        dimLabel: "Dimmer", blurLabel: "Blur", pickBtn: "Import Local Video/Image Wallpaper", refreshBtn: "Reload", activateNow: "Activate",
        presets: { crystal: "Crystal", velvet: "Velvet", aurora: "Aurora" },
        presetsFull: { crystal: "Crystal Frost", velvet: "Velvet Gold", aurora: "Aurora Prism" },
        dims: { "0.38": "Darkest", "0.52": "Dim", "0.68": "Medium", "0.78": "Bright" },
        blurs: { "0": "Sharp", "6": "Soft", "14": "Smooth", "24": "Deep" },
      },
      sc: {
        newChat: "New Chat", openSettings: "Settings", plugins: "Plugins", automations: "Automations",
        preset: "Cycle Glass", dock: "Snap Corner", pat: "Pat Head", feed: "Feed Treat",
        wandOn: "Hide Wand", wandOff: "Star Wand", fortune: "Fortune",
        strollStop: "Stop Walk", strollStart: "Stroll", entrance: "Entrance", reload: "Reload Theme",
        embeddedBadge: "Embedded", freeDesktopOn: "Free Desktop ✓", freeDesktopOff: "Detach Free",
        connectedVer: "Antigravity Linked · v{v}", disconnectedPort: "Theme Port Offline",
        hidePet: "Hide Pet", loadWallpaper: "Load Theme",
      },
      set: {
        langLabel: "Language / 语言",
        agyStartup: "Start with Antigravity",
        agyStartupHint: "Launch the pet and wallpaper from desktop or Start menu shortcuts.",
        agyStartupUnavailable: "No standard shortcut found. Use start-windows.bat.",
        agyStartupPartial: "Some shortcuts changed. Switch off and on to reconnect them.",
        agyStartupError: "Shortcut update failed. Reopen settings to retry.",

        quotaTitle: "Gemini + GPT Quotas", remaining: "{n}% Left", quotaResetAt: "Resets {time}",

        refresh: "Refresh both quotas",
        hostModeLabel: "Window Host Mode", hostModeVal: "Embedded · Cross-Platform",
        freeDesktopLabel: "Free Floating (Detach from Antigravity)",
        autoStrollLabel: "Idle Auto-Stroll Patrol",
        soundLabel: "Interactions & Synth Chimes",
        bubblesLabel: "Status & Dialogue Bubbles",
        sizeLabel: "Pet Size", sizeS: "S", sizeM: "M", sizeL: "L",
        hidePet: "Hide Pet",
        refreshing: "Refreshing…",
        liveBadge: "Live",
        staleBadge: "Cached",
        unavailableBadge: "Unavailable",
        quotaUnavailableHead: "No quota data available",
        quotaUnavailableSub: "Start and sign in to Antigravity or Codex CLI, then retry.",
      },
      work: {
        think: "Thinking…", tool: "Running tools…", wait: "Waiting on you…",
        result: "Wrapping up…", success: "Task complete!", error: "Hit an error!",
      },
      toast: {
        opened: "Opened {label}", needRelaunch: "Please click 'Load 4K Wallpaper & Controls' first", companionDown: "Companion service unreachable",

        presetToast: "Material: {name}✦", pickWp: "Choose a local video or image wallpaper…", pickedWp: "Wallpaper updated: {name}",
        wandOn: "Starlight Wand active! Wiggle or click around {name}✦", wandOff: "Put the wand away~",
        wandMiss: "Whoosh—almost caught that starlight!", wandCatch: "Gotcha! Caught the starlight✦",
        pomoStart: "Started a {n}-min Pomodoro focus timer—right beside you⏱",
        pomoStop: "Pomodoro focus timer stopped~",
        pomoDone: "Pomodoro complete! Stretch your shoulders & sip some water~",
        hourlyChime: "Top of the hour ({h}:00)! Time for a quick water break~",
        napPopup: "💤 Power Nap",
        napFallback: "Zzz… curled up under a cozy nebula blanket💤",
        strollPause: "Paused the stroll for a quick breather~",
        rubPurr: "Purr… brushing my hair feels so cozy♥", rubPopup: "Hair Purr ♥", rubStart: "Purr~ ✨",
        safeLand: "Ta-da! Soft zero-G landing✦",
        attachAgy: "Docked to Antigravity window", detachFree: "Detached for free desktop floating✨",
        strollOn: "Free idle stroll enabled~", strollOff: "Auto-stroll paused",
        dimToast: "Brightness: {label}", texOn: "Micro-grain texture ON", texOff: "Micro-grain texture OFF",
        specOn: "Cursor glow tracking ON", specOff: "Cursor glow tracking OFF",
        wpOff: "Restored native look", wpVideo: "Switched to 4K Video backdrop", wpImage: "Switched to 2K Static backdrop",
        langChanged: "Language: {label}✦",
        welcomeBack: "{name} is back~",
        quotaTapRemain: "⚡ Lowest quota {n}% left",
        wakeUpBubble: "Mmm… rubbing eyes awake & fully charged✨",
      },
      quotaSrv: {
        weekly: "Weekly",
        daily: "Today",
        hours: "{n}h",
        unavailableHead: "No quota data available",
        unavailableSub: "Start and sign in to Antigravity or Codex CLI, then retry.",
        offlineCache: "Offline cache",
        unavailableBadge: "Unavailable",
      },
      sidebar: {
        hakimi: "{name}",
        toggleTitle: "Show / Hide {name} Pet",
        dimTitle: "Cycle Backdrop Brightness",
        blurTitle: "Cycle Backdrop Blur",
        matTitle: "Cycle Glass Material (Crystal / Velvet / Aurora)",

      },
    },

    ja: {
      docTitle: "{name} デスクトップペット",
      orbTitle: "クリックして{name}を召喚",
      stageTooltip: "クリックで反応・起床 · ダブルクリックで利用枠の表示切替 · 右クリックでパネル · ドラッグで移動",
      tabs: { wardrobe: "衣装", play: "遊び", wallpaper: "テーマ", shortcuts: "操作", settings: "設定" },
      closeTitle: "閉じる",
      emblemTitle: "ジェミニ星章",
      relaunchBtn: "4K壁紙と機能を有効化",
      relaunchingBtn: "Antigravity を再起動中…",
      pomoTitle: "クリックでポモドーロ停止",
      quotaTitle: "クリックで Gemini + GPT 利用枠を更新",
      dock: {
        menu: "コントロールパネルを開く",
        quota: "クリックで Gemini + GPT 利用枠を更新",
        feed: "おやつを投げる",
        wand: "ねこじゃらし棒（ON/OFF）",
        dim: "背景の明るさ切替",
        dock: "コーナーへ戻す",
        close: "ペットを隠す",
      },
      wardrobe: {
        title: "星光アクセサリー衣装", equipped: "装備中", clickEquip: "クリックで装備",
        accs: {
          none: { name: "オリジナル", desc: "定番スタイル" },
          halo: { name: "星軌ヘイロー", desc: "浮遊リング" },
          glasses: { name: "サイバー眼鏡", desc: "青ピンク枠" },
          crown: { name: "星海のティアラ", desc: "黄金の王冠" },
          orbit: { name: "連星サテライト", desc: "周回スター" },
          wings: { name: "極光の翼", desc: "光の羽根" },
        },
      },
      play: {
        snackTitle: "星光おやつ屋",
        toyTitle: "おもちゃ＆アストラル機能", wandActive: "星光棒中", wandIdle: "ねこじゃらし棒",
        strollStop: "散歩を止める", strollStart: "お散歩する", fortuneBtn: "星占い",
        pomoLabel: "集中タイマー", pomoRem: "（残り {n} 分）", minUnit: "{n}分", pomoStop: "停止",
        specialTitle: "とっておきのアクション",
        theaterTitle: "モーションシアター（{n} 種）", collapse: "閉じる ▴", expand: "開く ▾",
      },
      specialActions: {
        "zerog": {
          "label": "無重力フロート",
          "bubble": "局所重力を停止！反重力モード起動✨"
        },
        "musicbox": {
          "label": "オルゴール",
          "bubble": "ゴロゴロ♪ あなたのためだけの星光オルゴールだよ~"
        },
        "dizzy": {
          "label": "ぐるぐる",
          "bubble": "わわわっ！星がぐるぐる回ってるよ〜💫💦"
        },
        "wall_bonk": {
          "label": "壁にコツン",
          "bubble": "ごつん—前髪がクッションになってセーフ💢"
        },
        "sky_high": {
          "label": "空のふわふわ",
          "bubble": "空のてっぺん到達！ねこ類にとって大きな一歩🚀"
        },
        "ahoge_radar": {
          "label": "アホ毛レーダー",
          "bubble": "ピピッ…アホ毛レーダーがアンドロメダからのPRを受信📡"
        },
        "tail_alarm": {
          "label": "しっぽ警報",
          "bubble": "きゃっ！！3回連続でしっぽなんて、防衛警報発令🚨"
        },
        "heterochromia": {
          "label": "オッドアイの視線",
          "bubble": "ずっと見つめられると照れちゃうよ…左は桜、右は星金♥"
        },
        "tsundere_bonk": {
          "label": "ツンデレ反撃",
          "bubble": "7回もつつくなんて！999 Token おやつ税として没収するからね💦"
        }
      },
      snacks: {
        token: { short: "Token", name: "星光 Token", sub: "サクサクおやつ" },
        matcha: { short: "抹茶魚", name: "抹茶にぼし", sub: "大好物のおやつ" },
        espresso: { short: "エスプレッソ", name: "星雲ロースト", sub: "12秒加速" },
        marshmallow: { short: "マシュマロ", name: "無重力マロ", sub: "10秒浮遊" },
      },
      clips: {
        click_happy: "ハッピージャンプ", click_shy: "てれ照れ", click_tickle: "くすぐり笑い", click_tsundere: "ツンデレ",
        click_wave: "元気な挨拶", eat_token: "おやつタイム", work_think: "深く思考中", work_tool: "ツール実行",
        work_wait: "確認待ち", work_result: "整理中", work_success: "タスク完了", work_error: "エラー発生",
        drag: "ぶらぶら移動", move_step: "浮遊ステップ", turn: "キョロキョロ", idle: "まったり待機",
      },
      wp: {
        presetLabel: "ガラス質感", textureLabel: "フロスト粒子感", specularLabel: "カーソル光追従",
        modeLabel: "壁紙モード", modeVideo: "4K 動画", modeImage: "2K 静止画", modeOff: "標準",
        dimLabel: "背景の暗さ", blurLabel: "背景ぼかし", pickBtn: "動画/画像ファイルを読み込む", refreshBtn: "再読込", activateNow: "今すぐ有効化",
        presets: { crystal: "クリスタル", velvet: "ベルベット", aurora: "オーロラ" },
        presetsFull: { crystal: "クリスタル霜", velvet: "ベルベット金", aurora: "オーロラ虹" },
        dims: { "0.38": "極暗", "0.52": "暗め", "0.68": "標準", "0.78": "明るめ" },
        blurs: { "0": "くっきり", "6": "微霧", "14": "ソフト", "24": "深ぼかし" },
      },
      sc: {
        newChat: "新規チャット", openSettings: "設定を開く", plugins: "プラグイン", automations: "自動タスク",
        preset: "質感切替", dock: "隅へ戻る", pat: "なでなで", feed: "おやつ",
        wandOn: "星光棒しまう", wandOff: "ねこじゃらし", fortune: "今日の運勢",
        strollStop: "散歩停止", strollStart: "お散歩", entrance: "登場演出", reload: "テーマ再読込",
        embeddedBadge: "埋込常駐", freeDesktopOn: "デスクトップ自由 ✓", freeDesktopOff: "自由移動に切替",
        connectedVer: "Antigravity 接続済 · v{v}", disconnectedPort: "テーマポート未接続",
        hidePet: "ペットを隠す", loadWallpaper: "壁紙を読み込む",
      },
      set: {
        langLabel: "言語 / Language",
        agyStartup: "Antigravity と一緒に起動",
        agyStartupHint: "デスクトップまたはスタートメニューからペットと壁紙も起動します。",
        agyStartupUnavailable: "標準ショートカットがありません。start-windows.bat で起動できます。",
        agyStartupPartial: "一部のショートカットが変更されました。オフにしてから再度オンにしてください。",
        agyStartupError: "ショートカットを更新できません。設定を開き直してお試しください。",

        quotaTitle: "Gemini + GPT 利用枠", remaining: "残り {n}%", quotaResetAt: "{time} に更新",

        refresh: "両方の利用枠を今すぐ更新",
        hostModeLabel: "ウィンドウモード", hostModeVal: "埋込オーバーレイ · クロスPF",
        freeDesktopLabel: "デスクトップ自由移動（ウィンドウ独立）",
        autoStrollLabel: "待機中の自動お散歩",
        soundLabel: "効果音とスターライトチャイム",
        bubblesLabel: "ステータス＆セリフ吹き出し",
        sizeLabel: "ペットサイズ", sizeS: "小", sizeM: "中", sizeL: "大",
        hidePet: "ペットを隠す",
        refreshing: "更新中…",
        liveBadge: "リアルタイム",
        staleBadge: "キャッシュ",
        unavailableBadge: "データなし",
        quotaUnavailableHead: "利用枠データがありません",
        quotaUnavailableSub: "Antigravity または Codex CLI を起動してログイン後、再試行してください。",
      },
      work: {
        think: "思考中…", tool: "ツール実行中…", wait: "確認待ち…",
        result: "整理中…", success: "タスク完了！", error: "異常を検知しました",
      },
      toast: {
        opened: "{label} を開きました", needRelaunch: "先に「4K壁紙と機能を有効化」を押してください", companionDown: "コンパニオンサービス応答なし",

        presetToast: "質感切替：{name}✦", pickWp: "動画・画像ファイルを選択してください…", pickedWp: "壁紙を変更しました：{name}",
        wandOn: "ねこじゃらし棒ON！周りで動かしたりクリックして遊んでにゃ✦", wandOff: "星光棒をしまったよ~",
        wandMiss: "しゅっ——あと少しで星光をつかまえられたのにゃ✦", wandCatch: "えいっ！星光ポイントをキャッチしたにゃ✦",
        pomoStart: "{n}分ポモドーロ開始！一緒に集中モードに入ろう⏱",
        pomoStop: "ポモドーロタイマーを終了したよ~",
        pomoDone: "ポモドーロ完了！肩を伸ばして水分補給しようね~",
        hourlyChime: "{h}:00 の時報だにゃ！少し目を休めよう~",
        napPopup: "💤 お昼寝",
        napFallback: "すやすや…星雲の毛布をかけてお昼寝中💤",
        strollPause: "お散歩をちょっと休憩するにゃ~",
        rubPurr: "ゴロゴロ…髪をなでなでされるの気持ちいいにゃ♥", rubPopup: "なでなで ♥", rubStart: "ゴロゴロ~ ✨",
        safeLand: "たっ！ふんわり無重力着地✦",
        attachAgy: "Antigravity ウィンドウに追従モードへ変更", detachFree: "デスクトップ自由浮遊へ変更✨",
        strollOn: "自動お散歩パトロールをオンにしました~", strollOff: "お散歩をお休み中",
        dimToast: "背景明るさ：{label}", texOn: "フロスト粒子感をオンにしました", texOff: "フロスト粒子感をオフにしました",
        specOn: "カーソル光追従をオンにしました", specOff: "カーソル光追従をオフにしました",
        wpOff: "標準外観に戻しました", wpVideo: "4K 動画壁紙に切替", wpImage: "2K 静止画壁紙に切替",
        langChanged: "言語を {label} に切り替えました✦",
        welcomeBack: "{name}、ただいま戻りました~",
        quotaTapRemain: "⚡ 最低残量 {n}%",
        wakeUpBubble: "んっ…目をこすって起床完了✨",
      },
      quotaSrv: {
        weekly: "今週",
        daily: "今日",
        hours: "{n}時間",
        unavailableHead: "利用枠データがありません",
        unavailableSub: "Antigravity または Codex CLI を起動してログイン後、再試行してください。",
        offlineCache: "オフラインキャッシュ",
        unavailableBadge: "データなし",
      },
      sidebar: {
        hakimi: "{name}",
        toggleTitle: "{name}表示切替",
        dimTitle: "背景の明るさ切替",
        blurTitle: "背景ぼかし切替",
        matTitle: "ガラス質感切替（クリスタル / ベルベット / オーロラ）",

      },
    },

    ko: {
      docTitle: "{name} 데스크톱 펫",
      orbTitle: "클릭하여 {name} 소환",
      stageTooltip: "클릭하여 반응 또는 깨우기 · 더블 클릭으로 사용 한도 표시 전환 · 우클릭으로 패널 열기 · 드래그하여 이동",
      tabs: { wardrobe: "옷장", play: "놀이", wallpaper: "테마", shortcuts: "단축", settings: "설정" },
      closeTitle: "닫기",
      emblemTitle: "제미니 별 문장",
      relaunchBtn: "4K 배경화면 및 기능 켜기",
      relaunchingBtn: "Antigravity 재시작 중…",
      pomoTitle: "클릭하여 뽀모도로 중지",
      quotaTitle: "클릭하여 Gemini + GPT 한도 새로고침",
      dock: {
        menu: "제어 패널 열기",
        quota: "클릭하여 Gemini + GPT 한도 새로고침",
        feed: "별빛 간식 던지기",
        wand: "별빛 낚싯대 (켜기/끄기)",
        dim: "배경 밝기 순환",
        dock: "구석으로 복귀",
        close: "펫 숨기기",
      },
      wardrobe: {
        title: "별빛 액세서리 옷장", equipped: "착용 중", clickEquip: "클릭하여 착용",
        accs: {
          none: { name: "오리지널", desc: "기본 코스튬" },
          halo: { name: "궤도 헤일로", desc: "부유 광륜" },
          glasses: { name: "사이버 안경", desc: "네온 프레임" },
          crown: { name: "별바다 왕관", desc: "황금 티아라" },
          orbit: { name: "쌍둥이 위성", desc: "회전 별무리" },
          wings: { name: "오로라 날개", desc: "빛의 날개" },
        },
      },
      play: {
        snackTitle: "별빛 간식 가게",
        toyTitle: "장난감 & 별자리 도구", wandActive: "낚싯대 ON", wandIdle: "별빛 낚싯대",
        strollStop: "산책 멈추기", strollStart: "자유 산책", fortuneBtn: "오늘의 운세",
        pomoLabel: "집중 뽀모도로", pomoRem: "({n}분 남음)", minUnit: "{n}분", pomoStop: "정지",
        specialTitle: "대표 특별 동작",
        theaterTitle: "모션 상영관 ({n}종)", collapse: "접기 ▴", expand: "펼치기 ▾",
      },
      specialActions: {
        "zerog": {
          "label": "무중력 부유",
          "bubble": "국소 중력 해제! 거꾸로 부유 모드 시작✨"
        },
        "musicbox": {
          "label": "오르골",
          "bubble": "그르릉♪ 너만을 위한 별빛 오르골 자장가야~"
        },
        "dizzy": {
          "label": "어질어질",
          "bubble": "으아아앙! 화면 속 별이 빙글빙글 돌고 있어💫💦"
        },
        "wall_bonk": {
          "label": "벽에 콩",
          "bubble": "콩—앞머리가 푹신해서 다행이다💢"
        },
        "sky_high": {
          "label": "하늘 부유",
          "bubble": "하늘 꼭대기 도착! 고양이계 위대한 도약🚀"
        },
        "ahoge_radar": {
          "label": "바보털 레이더",
          "bubble": "삐빅… 바보털 레이더가 안드로메다발 PR을 수신했어요📡"
        },
        "tail_alarm": {
          "label": "꼬리 경보",
          "bubble": "꺄악!! 꼬리를 세 번이나 건드리다니 방어 경보 발동🚨"
        },
        "heterochromia": {
          "label": "오드아이 시선",
          "bubble": "계속 쳐다보면 부끄럽다구… 왼눈은 핑크, 오른눈은 골드야♥"
        },
        "tsundere_bonk": {
          "label": "츤데레 반격",
          "bubble": "일곱 번이나 찌르다니! 999 Token 간식세로 압수할 거야💦"
        }
      },
      snacks: {
        token: { short: "Token", name: "별빛 Token", sub: "바삭한 간식" },
        matcha: { short: "말차멸치", name: "말차 멸치", sub: "가장 좋아하는 간식" },
        espresso: { short: "에스프레소", name: "성운 로스트", sub: "12초 가속" },
        marshmallow: { short: "마시멜로", name: "무중력 멜로", sub: "10초 부유" },
      },
      clips: {
        click_happy: "기쁨 점프", click_shy: "수줍음", click_tickle: "간지럼 웃음", click_tsundere: "츤데레",
        click_wave: "활기찬 손인사", eat_token: "간식 타임", work_think: "깊은 사고", work_tool: "도구 실행",
        work_wait: "확인 대기", work_result: "정리 중", work_success: "작업 완료", work_error: "오류 발생",
        drag: "대롱대롱 이동", move_step: "공중 스텝", turn: "두리번", idle: "여유 대기",
      },
      wp: {
        presetLabel: "글래스 질감", textureLabel: "프로스트 질감", specularLabel: "커서 광택 추적",
        modeLabel: "배경화면 모드", modeVideo: "4K 영상", modeImage: "2K 이미지", modeOff: "기본",
        dimLabel: "배경 밝기", blurLabel: "배경 흐림", pickBtn: "로컬 영상/이미지 불러오기", refreshBtn: "새로고침", activateNow: "지금 켜기",
        presets: { crystal: "크리스탈", velvet: "벨벳", aurora: "오로라" },
        presetsFull: { crystal: "크리스탈 프로스트", velvet: "벨벳 골드", aurora: "오로라 프리즘" },
        dims: { "0.38": "아주어둠", "0.52": "어둠", "0.68": "보통", "0.78": "밝음" },
        blurs: { "0": "선명", "6": "약간", "14": "부드럼", "24": "깊게" },
      },
      sc: {
        newChat: "새 채팅", openSettings: "설정 열기", plugins: "플러그인", automations: "자동화",
        preset: "질감 전환", dock: "구석 복귀", pat: "머리 쓰다듬기", feed: "간식 주기",
        wandOn: "낚싯대 끄기", wandOff: "별빛 낚싯대", fortune: "오늘의 운세",
        strollStop: "산책 정지", strollStart: "자유 산책", entrance: "등장 연출", reload: "테마 재적용",
        embeddedBadge: "내장 오버레이", freeDesktopOn: "데스크톱 자유 ✓", freeDesktopOff: "자유 부유 전환",
        connectedVer: "Antigravity 연결됨 · v{v}", disconnectedPort: "테마 포트 미연결",
        hidePet: "펫 숨기기", loadWallpaper: "배경 켜기",
      },
      set: {
        langLabel: "언어 / Language",
        agyStartup: "Antigravity와 함께 시작",
        agyStartupHint: "바탕 화면이나 시작 메뉴에서 열면 펫과 배경화면도 시작됩니다.",
        agyStartupUnavailable: "기본 바로가기가 없습니다. start-windows.bat로 실행하세요.",
        agyStartupPartial: "일부 바로가기가 변경되었습니다. 껐다가 다시 켜세요.",
        agyStartupError: "바로가기를 업데이트하지 못했습니다. 설정을 다시 열어 주세요.",

        quotaTitle: "Gemini + GPT 사용 한도", remaining: "{n}% 남음", quotaResetAt: "{time} 초기화",

        refresh: "두 한도 지금 새로고침",
        hostModeLabel: "창 호스트 모드", hostModeVal: "내장 오버레이 · 크로스플랫폼",
        freeDesktopLabel: "데스크톱 자유 이동 (창 분리)",
        autoStrollLabel: "대기 중 자동 순찰 산책",
        soundLabel: "상호작용 및 별빛 효과음",
        bubblesLabel: "상태 및 말풍선 표시",
        sizeLabel: "펫 크기", sizeS: "소", sizeM: "중", sizeL: "대",
        hidePet: "펫 숨기기",
        refreshing: "새로고침 중…",
        liveBadge: "실시간",
        staleBadge: "캐시",
        unavailableBadge: "데이터 없음",
        quotaUnavailableHead: "사용 한도 데이터가 없습니다",
        quotaUnavailableSub: "Antigravity 또는 Codex CLI를 실행하고 로그인한 뒤 다시 시도하세요.",
      },
      work: {
        think: "생각하는 중…", tool: "도구 실행 중…", wait: "확인을 기다리는 중…",
        result: "결과 정리 중…", success: "작업 완료!", error: "오류가 발생했어요!",
      },
      toast: {
        opened: "{label} 열림", needRelaunch: "먼저 '4K 배경화면 및 기능 켜기'를 눌러주세요", companionDown: "컴패니언 서비스 응답 없음",

        presetToast: "질감 전환: {name}✦", pickWp: "로컬 영상 또는 이미지 배경을 선택하세요…", pickedWp: "배경 변경됨: {name}",
        wandOn: "별빛 낚싯대 켜짐! 주변을 흔들거나 클릭해 놀아주세요✦", wandOff: "낚싯대를 접었어요~",
        wandMiss: "휙——아깝게 별빛을 놓쳤어요냥✦", wandCatch: "얍! 별빛 포인트 잡았다냥✦",
        pomoStart: "{n}분 뽀모도로 시작! 함께 몰입하자⏱",
        pomoStop: "뽀모도로 타이머를 종료했어요~",
        pomoDone: "뽀모도로 완료! 스트레칭하고 물 한 잔 마셔요~",
        hourlyChime: "{h}:00 정각 알림이에요! 잠시 어깨를 풀어주세요~",
        napPopup: "💤 낮잠",
        napFallback: "새근새근… 성운 담요 덮고 낮잠 자는 중💤",
        strollPause: "산책을 멈추고 잠깐 쉬어갈게요~",
        rubPurr: "그르릉… 머리카락을 쓸어주니 너무 기분 좋아요냥♥", rubPopup: "쓰담 그르릉 ♥", rubStart: "그르릉~ ✨",
        safeLand: "탁! 가벼운 무중력 착지✦",
        attachAgy: "Antigravity 창 추적 모드로 전환", detachFree: "데스크톱 자유 부유 모드로 전환✨",
        strollOn: "자동 자유 산책을 켰어요~", strollOff: "자동 산책을 껐어요",
        dimToast: "배경 밝기: {label}", texOn: "프로스트 질감 켜짐", texOff: "프로스트 질감 꺼짐",
        specOn: "커서 광택 추적 켜짐", specOff: "커서 광택 추적 꺼짐",
        wpOff: "기본 테마로 복원됨", wpVideo: "4K 영상 배경으로 전환", wpImage: "2K 이미지 배경으로 전환",
        langChanged: "언어 변경: {label}✦",
        welcomeBack: "{name}가 돌아왔어요~",
        quotaTapRemain: "⚡ 최저 잔여량 {n}%",
        wakeUpBubble: "음… 눈 비비며 상쾌하게 기상✨",
      },
      quotaSrv: {
        weekly: "이번 주",
        daily: "오늘",
        hours: "{n}시간",
        unavailableHead: "사용 한도 데이터가 없습니다",
        unavailableSub: "Antigravity 또는 Codex CLI를 실행하고 로그인한 뒤 다시 시도하세요.",
        offlineCache: "오프라인 캐시",
        unavailableBadge: "데이터 없음",
      },
      sidebar: {
        hakimi: "{name}",
        toggleTitle: "{name} 펫 표시 / 숨기기",
        dimTitle: "배경 밝기 전환",
        blurTitle: "배경 흐림 전환",
        matTitle: "글래스 질감 전환 (크리스탈 / 벨벳 / 오로라)",

      },
    },
  };

  // Generate authentic zh-TW UI pack from zh-CN + Taiwanese terminology overrides
  UI_BASE["zh-TW"] = deepConvertTrad(UI_BASE["zh-CN"]);
  UI_BASE["zh-TW"].docTitle = "{name}桌寵";
  UI_BASE["zh-TW"].set.langLabel = "介面與對話語言";
  UI_BASE["zh-TW"].set.agyStartup = "隨 Antigravity 啟動";
  UI_BASE["zh-TW"].set.agyStartupHint = "從桌面或開始功能表開啟時，同步啟動桌寵並載入桌布。";
  UI_BASE["zh-TW"].set.agyStartupUnavailable = "找不到標準捷徑，可用 start-windows.bat 啟動。";
  UI_BASE["zh-TW"].set.agyStartupPartial = "部分捷徑已變更，關閉再開啟可重新連結。";
  UI_BASE["zh-TW"].set.agyStartupError = "無法更新捷徑，請重新開啟設定並再試一次。";
  UI_BASE["zh-TW"].specialActions = {
    "zerog": {
      "label": "失重浮空",
      "bubble": "警告：局部重力場關閉！倒掛漂浮啟動✨"
    },
    "musicbox": {
      "label": "八音盒",
      "bubble": "呼嚕呼嚕♪ 這是只唱給你聽的星光八音盒～"
    },
    "dizzy": {
      "label": "晃暈",
      "bubble": "哇啊啊——快停下！我的貓耳陀螺儀過載了💫"
    },
    "wall_bonk": {
      "label": "撞牆",
      "bubble": "咚！撞到牆了喵，還好貓耳很有彈性💫"
    },
    "sky_high": {
      "label": "頂邊漂浮",
      "bubble": "好高呀！已經飄進平流層，風景絕美☁"
    },
    "ahoge_radar": {
      "label": "呆毛雷達",
      "bubble": "滴滴…呆毛雷達收到來自仙女座的 PR 合併請求📡"
    },
    "tail_alarm": {
      "label": "貓尾警報",
      "bubble": "呀！！連摸尾巴三次，毛絨防衛警報啟動🚨"
    },
    "heterochromia": {
      "label": "異色瞳凝視",
      "bubble": "一直盯著看會害羞的啦…左眼櫻紅、右眼星金，記住囉♥"
    },
    "tsundere_bonk": {
      "label": "傲嬌反擊",
      "bubble": "連戳七下！沒收 999 Token 當貓糧稅！…開玩笑啦💦"
    }
  };

  // Explicit Taiwanese quota terminology, matching the other four packs.
  Object.assign(UI_BASE['zh-TW'].set, {"quotaTitle":"Gemini + GPT 雙額度","refresh":"立即重新整理雙額度","refreshing":"重新整理中…","remaining":"剩餘 {n}%","quotaResetAt":"重設 {time}","liveBadge":"即時","staleBadge":"快取","unavailableBadge":"暫無資料","quotaUnavailableHead":"暫無可用額度資料","quotaUnavailableSub":"請啟動並登入 Antigravity 或 Codex CLI 後重試。"});
  UI_BASE['zh-TW'].stageTooltip = "單擊互動或喚醒 · 雙擊顯示或隱藏額度 · 右鍵開啟面板 · 拖曳移動";
  UI_BASE['zh-TW'].quotaTitle = "點擊重新整理 Gemini + GPT 雙額度";
  UI_BASE['zh-TW'].quotaSrv = {"weekly":"本週","daily":"今日","hours":"{n}小時","unavailableHead":"暫無可用額度資料","unavailableSub":"請啟動並登入 Antigravity 或 Codex CLI 後重試。","offlineCache":"離線快取","unavailableBadge":"暫無資料"};


  // Part 5 idle sleep and edge docking.
  UI_BASE["zh-CN"].behavior = {"noSleep": "禁止自动睡觉", "sleepAfter": "闲置入睡时间", "minutes": "分", "edgeDock": "侧边停靠与探头", "dockBubble": "靠在这里陪着你～", "peekBubble": "探出头来看看你～", "idleOnly": "忙完这一会儿再休息吧～"};
  UI_BASE["zh-TW"].behavior = {"noSleep": "禁止自動睡覺", "sleepAfter": "閒置入睡時間", "minutes": "分", "edgeDock": "側邊停靠與探頭", "dockBubble": "靠在這裡陪著你～", "peekBubble": "探出頭來看看你～", "idleOnly": "忙完這一會兒再休息吧～"};
  UI_BASE["en"].behavior = {"noSleep": "Disable automatic sleep", "sleepAfter": "Sleep after idle", "minutes": "min", "edgeDock": "Edge docking and peek", "dockBubble": "I'll wait here by the edge.", "peekBubble": "Just peeking out to see you!", "idleOnly": "Let's finish this task before resting."};
  UI_BASE["ja"].behavior = {"noSleep": "自動スリープを無効", "sleepAfter": "待機してから眠る", "minutes": "分", "edgeDock": "端に寄りかかる・顔を出す", "dockBubble": "ここで寄り添って待ってるね。", "peekBubble": "ひょこっ、元気にしてる？", "idleOnly": "この作業が終わったら休もうね。"};
  UI_BASE["ko"].behavior = {"noSleep": "자동 잠자기 끄기", "sleepAfter": "대기 후 잠자기", "minutes": "분", "edgeDock": "가장자리 기대기와 빼꼼", "dockBubble": "여기 기대서 기다릴게.", "peekBubble": "빼꼼! 잘하고 있어?", "idleOnly": "이 작업을 끝내고 쉬자."};


  // Character name and the sixth panel tab.
  UI_BASE["zh-CN"].persona = {"tab": "角色", "name": "角色名字", "saveName": "保存名字", "resetName": "恢复默认", "dialogues": "台词库", "hint": "一行一条；支持 {name}。签文可写“标题 | 正文”。", "saveCategory": "保存当前分类", "resetCategory": "恢复当前分类默认", "resetAll": "恢复全部默认", "preview": "试播一条", "saved": "已保存", "restored": "已恢复默认", "loading": "正在加载…", "error": "保存失败，请重试。", "invalidName": "名字须为 1–24 个字符。", "emptyFallback": "该分类为空，已回退内置默认台词。", "previewLabel": "预览", "category": "分类", "groups": {"zones": "触控互动", "actions": "动作反馈", "clips": "动作剧场", "snacks": "零食投喂", "ambient": "闲置与时段问候", "quota": "额度吐槽", "fortunes": "星象签文", "messages": "提示与反馈", "special": "特殊动作", "work": "工作状态"}, "labels": {"zones.head": "头顶", "zones.face": "脸颊", "zones.hairpin": "发夹", "zones.ahoge": "呆毛", "zones.tail": "尾巴", "zones.body": "身体", "actions.drag": "拖拽", "actions.land": "落地", "actions.strollStart": "散步", "actions.bounce": "撞边弹跳", "actions.wandCatch": "逗猫棒抓到", "actions.wandMiss": "逗猫棒追逐", "actions.rubPurr": "顺毛呼噜", "actions.tsundere": "傲娇反应", "actions.typing": "打字陪伴", "actions.nap": "睡觉", "actions.wakeUp": "唤醒", "actions.groom": "梳理头发", "actions.detachFree": "全桌面漂浮", "actions.attachAgy": "跟随窗口", "actions.edgeDock": "靠边停靠", "actions.edgePeek": "靠边探头", "ambient.idle": "闲置", "ambient.morning": "早上", "ambient.afternoon": "下午", "ambient.evening": "傍晚", "ambient.lateNight": "深夜", "quota.high": "充足", "quota.mid": "适中", "quota.low": "偏低", "fortunes": "星象签文"}};
  UI_BASE["zh-CN"].tabs.persona = "角色";
  UI_BASE["zh-TW"].persona = {"tab": "角色", "name": "角色名字", "saveName": "儲存名字", "resetName": "恢復預設", "dialogues": "台詞庫", "hint": "一行一條；支援 {name}。籤文可寫「標題 | 正文」。", "saveCategory": "儲存目前分類", "resetCategory": "恢復目前分類預設", "resetAll": "恢復全部預設", "preview": "試播一條", "saved": "已儲存", "restored": "已恢復預設", "loading": "正在載入…", "error": "儲存失敗，請重試。", "invalidName": "名字須為 1–24 個字元。", "emptyFallback": "此分類為空，已回退內建預設台詞。", "previewLabel": "預覽", "category": "分類", "groups": {"zones": "觸控互動", "actions": "動作回饋", "clips": "動作劇場", "snacks": "零食投餵", "ambient": "閒置與時段問候", "quota": "額度吐槽", "fortunes": "星象籤文", "messages": "提示與回饋", "special": "特殊動作", "work": "工作狀態"}, "labels": {"zones.head": "頭頂", "zones.face": "臉頰", "zones.hairpin": "髮夾", "zones.ahoge": "呆毛", "zones.tail": "尾巴", "zones.body": "身體", "actions.drag": "拖曳", "actions.land": "落地", "actions.strollStart": "散步", "actions.bounce": "撞邊彈跳", "actions.wandCatch": "逗貓棒抓到", "actions.wandMiss": "逗貓棒追逐", "actions.rubPurr": "順毛呼嚕", "actions.tsundere": "傲嬌反應", "actions.typing": "打字陪伴", "actions.nap": "睡覺", "actions.wakeUp": "喚醒", "actions.groom": "梳理頭髮", "actions.detachFree": "全桌面漂浮", "actions.attachAgy": "跟隨視窗", "actions.edgeDock": "靠邊停靠", "actions.edgePeek": "靠邊探頭", "ambient.idle": "閒置", "ambient.morning": "早上", "ambient.afternoon": "下午", "ambient.evening": "傍晚", "ambient.lateNight": "深夜", "quota.high": "充足", "quota.mid": "適中", "quota.low": "偏低", "fortunes": "星象籤文"}};
  UI_BASE["zh-TW"].tabs.persona = "角色";
  UI_BASE["en"].persona = {"tab": "Character", "name": "Character name", "saveName": "Save name", "resetName": "Reset name", "dialogues": "Dialogue library", "hint": "One line per entry. Use {name}; fortunes: title | text.", "saveCategory": "Save category", "resetCategory": "Reset category", "resetAll": "Reset all dialogues", "preview": "Preview a line", "saved": "Saved", "restored": "Defaults restored", "loading": "Loading…", "error": "Could not save. Please retry.", "invalidName": "Use a name of 1–24 characters.", "emptyFallback": "Empty category: using built-in defaults.", "previewLabel": "Preview", "category": "Category", "groups": {"zones": "Touch", "actions": "Action feedback", "clips": "Action theater", "snacks": "Snacks", "ambient": "Idle and greetings", "quota": "Quota quips", "fortunes": "Fortunes", "messages": "Messages", "special": "Special actions", "work": "Work states"}, "labels": {"zones.head": "Head", "zones.face": "Cheek", "zones.hairpin": "Hair clip", "zones.ahoge": "Ahoge", "zones.tail": "Tail", "zones.body": "Body", "actions.drag": "Drag", "actions.land": "Landing", "actions.strollStart": "Stroll", "actions.bounce": "Bounce", "actions.wandCatch": "Wand catch", "actions.wandMiss": "Wand chase", "actions.rubPurr": "Purring", "actions.tsundere": "Tsundere", "actions.typing": "Typing", "actions.nap": "Sleep", "actions.wakeUp": "Wake", "actions.groom": "Groom", "actions.detachFree": "Free desktop", "actions.attachAgy": "Follow window", "actions.edgeDock": "Edge dock", "actions.edgePeek": "Edge peek", "ambient.idle": "Idle", "ambient.morning": "Morning", "ambient.afternoon": "Afternoon", "ambient.evening": "Evening", "ambient.lateNight": "Late night", "quota.high": "Plenty", "quota.mid": "Moderate", "quota.low": "Low", "fortunes": "Fortunes"}};
  UI_BASE["en"].tabs.persona = "Character";
  UI_BASE["ja"].persona = {"tab": "キャラ", "name": "キャラクター名", "saveName": "名前を保存", "resetName": "名前をリセット", "dialogues": "セリフ集", "hint": "1行に1件。{name} が使えます。おみくじ：見出し | 本文。", "saveCategory": "この分類を保存", "resetCategory": "この分類をリセット", "resetAll": "全セリフをリセット", "preview": "セリフを試す", "saved": "保存しました", "restored": "既定値に戻しました", "loading": "読み込み中…", "error": "保存できませんでした。再試行してください。", "invalidName": "名前は1〜24文字で入力してください。", "emptyFallback": "空の分類は標準のセリフを使います。", "previewLabel": "プレビュー", "category": "分類", "groups": {"zones": "ふれあい", "actions": "動作の反応", "clips": "アクション", "snacks": "おやつ", "ambient": "待機と挨拶", "quota": "使用枠のひとこと", "fortunes": "おみくじ", "messages": "お知らせ", "special": "特別な動作", "work": "作業状況"}, "labels": {"zones.head": "頭", "zones.face": "ほっぺ", "zones.hairpin": "髪飾り", "zones.ahoge": "アホ毛", "zones.tail": "しっぽ", "zones.body": "体", "actions.drag": "ドラッグ", "actions.land": "着地", "actions.strollStart": "散歩", "actions.bounce": "跳ね返り", "actions.wandCatch": "猫じゃらしを捕まえる", "actions.wandMiss": "猫じゃらしを追う", "actions.rubPurr": "なでなで", "actions.tsundere": "ツンデレ", "actions.typing": "タイピング", "actions.nap": "睡眠", "actions.wakeUp": "目覚め", "actions.groom": "毛づくろい", "actions.detachFree": "デスクトップ全体", "actions.attachAgy": "ウィンドウ追従", "actions.edgeDock": "端に寄りかかる", "actions.edgePeek": "端から顔を出す", "ambient.idle": "待機", "ambient.morning": "朝", "ambient.afternoon": "午後", "ambient.evening": "夕方", "ambient.lateNight": "深夜", "quota.high": "十分", "quota.mid": "中程度", "quota.low": "残り少なめ", "fortunes": "おみくじ"}};
  UI_BASE["ja"].tabs.persona = "キャラ";
  UI_BASE["ko"].persona = {"tab": "캐릭터", "name": "캐릭터 이름", "saveName": "이름 저장", "resetName": "이름 초기화", "dialogues": "대사 모음", "hint": "한 줄에 하나. {name} 사용 가능. 운세: 제목 | 본문.", "saveCategory": "이 분류 저장", "resetCategory": "이 분류 초기화", "resetAll": "모든 대사 초기화", "preview": "한 줄 미리 듣기", "saved": "저장됨", "restored": "기본값 복원됨", "loading": "불러오는 중…", "error": "저장하지 못했어요. 다시 시도해 주세요.", "invalidName": "이름은 1–24자로 입력해 주세요.", "emptyFallback": "빈 분류는 기본 대사를 사용해요.", "previewLabel": "미리 보기", "category": "분류", "groups": {"zones": "터치", "actions": "행동 반응", "clips": "동작 극장", "snacks": "간식", "ambient": "대기와 인사", "quota": "사용량 한마디", "fortunes": "운세", "messages": "알림과 반응", "special": "특별 동작", "work": "작업 상태"}, "labels": {"zones.head": "머리", "zones.face": "볼", "zones.hairpin": "머리핀", "zones.ahoge": "바보털", "zones.tail": "꼬리", "zones.body": "몸", "actions.drag": "드래그", "actions.land": "착지", "actions.strollStart": "산책", "actions.bounce": "튕기기", "actions.wandCatch": "장난감 잡기", "actions.wandMiss": "장난감 쫓기", "actions.rubPurr": "골골송", "actions.tsundere": "새침한 반응", "actions.typing": "타이핑", "actions.nap": "잠자기", "actions.wakeUp": "깨우기", "actions.groom": "털 정리", "actions.detachFree": "바탕화면 전체", "actions.attachAgy": "창 따라가기", "actions.edgeDock": "가장자리 기대기", "actions.edgePeek": "빼꼼", "ambient.idle": "대기", "ambient.morning": "아침", "ambient.afternoon": "오후", "ambient.evening": "저녁", "ambient.lateNight": "심야", "quota.high": "충분", "quota.mid": "보통", "quota.low": "부족", "fortunes": "운세"}};
  UI_BASE["ko"].tabs.persona = "캐릭터";
  UI_BASE["zh-CN"].persona.invalidLines = "最多 100 条台词，每条最多 240 个字符。";
  UI_BASE["zh-TW"].persona.invalidLines = "最多 100 條台詞，每條最多 240 個字元。";
  UI_BASE["en"].persona.invalidLines = "Use up to 100 lines of up to 240 characters each.";
  UI_BASE["ja"].persona.invalidLines = "100行以内、各行240文字以内で入力してください。";
  UI_BASE["ko"].persona.invalidLines = "최대 100줄, 한 줄에 최대 240자로 입력해 주세요.";
  function defaultPetName(lang) { return ({ "zh-CN": "小星", "zh-TW": "小星", en: "StarPet", ja: "スター", ko: "별이" })[normLang(lang)]; }
  function petName(prefs) {
    return typeof prefs?.petName === "string" && prefs.petName.trim() ? prefs.petName.trim() : defaultPetName(prefs?.language);
  }

  function normLang(lang) {
    return SUPPORTED_LANGS.includes(lang) ? lang : "zh-CN";
  }

  function getPack(lang) {
    return UI_BASE[normLang(lang)] || UI_BASE["zh-CN"];
  }

  function lookupKey(pack, keyPath) {
    const parts = String(keyPath || "").split(".");
    let cur = pack;
    for (let i = 0; i < parts.length; i++) {
      if (!cur || typeof cur !== "object") return undefined;
      if (i > 0) {
        const rest = parts.slice(i).join(".");
        if (Object.prototype.hasOwnProperty.call(cur, rest)) return cur[rest];
      }
      cur = cur[parts[i]];
    }
    return cur;
  }

  function t(lang, keyPath, vars) {
    let cur = lookupKey(getPack(lang), keyPath);
    if (cur === undefined) {
      cur = lookupKey(UI_BASE["zh-CN"], keyPath);
      if (typeof cur === "string" && normLang(lang) === "zh-TW") cur = toTradZh(cur);
    }
    if (typeof cur !== "string") return cur ?? keyPath;
    vars = { name: defaultPetName(lang), ...(vars || {}) };
    return cur.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
  }

  const api = {
    SUPPORTED_LANGS,
    defaultPetName,
    petName,
    LANG_BUTTONS,
    UI_BASE,
    UI: UI_BASE,
    normLang,
    getPack,
    t,
    toTradZh,
    deepConvertTrad,
  };

  global.HAKIMI_I18N = api;
  if (typeof module === "object" && module && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
