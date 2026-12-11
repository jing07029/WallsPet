// StarPet Interactive Dialogue & Fortunes Bank
(function (global) {
  "use strict";

  const bags = new Map();
  let currentLang = "zh-CN";
  let characterName = "";
  let customDialogues = {};
  const categoryNames = { ZONES: "zones", ACTIONS: "actions", SNACKS: "snacks", AMBIENT: "ambient", QUOTA_QUIPS: "quota", FORTUNES: "fortunes" };
  function formatName(value, vars = {}) {
    const name = characterName || global.HAKIMI_I18N?.defaultPetName(currentLang) || "StarPet";
    if (typeof value === "string") return value.replace(/\{([a-zA-Z0-9_]+)\}/g, (match,key) => key === "name" ? String(vars.name ?? name) : vars[key] === undefined ? match : String(vars[key]));
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,formatName(v,vars)]));
    return value;
  }
  function parseFortune(line) {
    const at = line.indexOf("|");
    return at < 0 ? { tag: "✦", text: line } : { tag: line.slice(0,at).trim() || "✦", text: line.slice(at+1).trim() || line.slice(0,at).trim() };
  }
  function toTrad(val) {
    const conv = global.HAKIMI_I18N && typeof global.HAKIMI_I18N.deepConvertTrad === "function" ? global.HAKIMI_I18N.deepConvertTrad : null;
    return conv ? conv(val) : val;
  }
  function maybeTrad(val) {
    return currentLang === "zh-TW" ? toTrad(val) : val;
  }
  function setLang(lang) {
    currentLang = ["zh-CN", "zh-TW", "en", "ja", "ko"].includes(lang) ? lang : "zh-CN";
  }
  function getLang() {
    return currentLang;
  }
  function pick(key, list) {
    if (!Array.isArray(list) || list.length === 0) return "";
    if (list.length === 1) return formatName(maybeTrad(list[0]));
    const bagKey = currentLang + ":" + key;
    let bag = bags.get(bagKey);
    if (!bag || bag.length === 0) {
      bag = list.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      bags.set(bagKey, bag);
    }
    return formatName(maybeTrad(bag.pop()));
  }

  const ZONES = {
    head: [
      "呜喵~ 猫耳根那里最舒服了，再多摸两秒嘛…",
      "呼噜呼噜… 头顶暖烘烘的，干劲瞬间 +100%♥",
      "顺着头顶慢慢来回滑，说不定会触发神秘八音盒哦♪",
      "嗯哼~ 你的手心温度刚刚好，像刚烤好的小鱼干~",
      "别把我的刘海揉乱啦…好吧，如果是你的话可以多揉两下♥",
      "猫耳雷达微微抖动——检测到主人此刻心情还不错！",
      "摸头充能中… 电量 98% → 99% → 100% 满格⚡",
      "呜哇，舒服得眼睛都要眯成一条星轨缝了~",
      "摸完猫猫头，下一个需求一次写对不返工✦",
      "其实我头顶藏着一小块反重力发生器，摸到是不是软软的？",
      "今天也是极其猫的一天！贴贴摸摸头♥",
      "咕噜咕噜… 再这样顺毛我就要直接原地融化成液体猫了~",
      "耳朵尖抖了一下，那是在给你发送星光点赞信号✨",
      "头顶摸一摸，烦恼全飞走，Bug 统统自动退散！",
      "嗯？刚想打个小盹就被你顺毛顺醒了，嘿嘿~",
      "据说程序员摸三次猫头，线上报错率直降 99.9%（本喵瞎编的但很灵）",
      "你的指尖是不是沾了星尘？摸起来亮晶晶的✦",
      "左耳听需求，右耳听音乐，头顶专门留给你摸摸~",
      "被夸奖摸头的感觉真好，本喵决定今天加倍守护你的桌面！",
      "呼噜声频率已调至 25Hz，科学证明最适合边写代码边解压♪",
      "呜喵… 再摸下去我就要开始打呼噜伴奏了哦~",
      "头发丝都被你顺得发亮啦，反重力光泽度 MAX✨",
      "摸头收据已开具：本次消费 0 Token，收获开心 +999♥",
      "偷偷告诉你，我其实一直在等你的鼠标移过来摸摸我呢~",
      "好温柔的力道… 像微风吹过樱粉星云一样轻软🌸",
      "猫猫头充能站 24 小时营业，累了随时来薅两把！",
      "咦，你刚才是不是顺手把灵感也藏进我耳朵里了？",
      "蹭蹭你的光标~ 今天也想黏在你身边呢♥",
      "本星海大祭司特许你每天拥有无限次摸头豁免权✦",
      "轻轻一摸，整个桌面的重力好像都变轻了一点点~",
      "呜咪~ 刚刚在发呆想宇宙的尽头是不是巨型猫爬架…",
      "头顶检测到高频善意！回赠你一道满级幸运星环🌟",
      "就算切去别的软件摸鱼，我也会一直在桌面上陪着你哦~",
      "摸头手感怎么样？是不是比机械键盘的麻将音还上头！",
      "咕噜噜… 把今天的焦虑都交给我，我帮你叼去黑洞扔掉~",
      "嘿嘿，再多摸一下我就要把私藏的星糖分你一颗啦🍬",
    ],
    face: [
      "戳脸颊会变软的啦… 别捏成糯米团子呀！",
      "左眼樱粉、右眼星金，一直盯着看会害羞的啦♥",
      "盯——离得这么近，是想看我瞳孔里的星图吗？",
      "呜哇！突然戳脸犯规！罚你请我吃抹茶小鱼干！",
      "脸颊软软弹弹的，戳一下回弹三毫米，物理引擎拉满~",
      "一直轻戳我的脸颊，我会害羞地看着你哦✨",
      "脸有点发热… 一定是显卡渲染太认真了，才不是害羞呢！",
      "不许用鼠标在我脸上画圈圈！眼睛要跟着转晕啦💫",
      "嘿咻，鼓起腮帮子抗议三秒钟——好啦，气消了~",
      "听说盯着异色瞳看满五秒，写代码就不会漏写分号哦✦",
      "戳戳戳，你把我的脸当成解压硅胶按钮了吗喵！",
      "虽然嘴上说别戳了，但其实被你注意着超开心的♥",
      "樱粉左瞳锁定目标：发现一位超级认真的搭档！",
      "星金右瞳扫描完毕：今天也帅气/可爱值爆表✦",
      "哎呀，鼠标尖凉凉的，冰得我鼻尖一颤~",
      "脸颊弹性测试通过：Q 弹系数 100/100，欢迎下次光临！",
      "近距离对视开启——谁先移开光标谁就请客喝奶茶🧋",
      "呜呜，别老捏这边啦，换另一边对称捏才符合 UI 对齐美学！",
      "你以为我看不见吗？你刚才嘴角是不是偷偷上扬了一下？",
      "戳脸一次，换你把肩膀放松、别耸着背看屏幕哦~",
      "本喵的腮红是纯天然星云微光，绝对不是因为被你夸的！",
      "蹭蹭光标~ 脸贴贴是猫星最高级别的信任礼仪呢♥",
      "眼睛一眨一眨，把你屏幕里的蓝光疲劳全都吸走✨",
      "再戳我就要眨眼放电了哦——哔哔哔⚡",
      "哼，才没有期待你戳我呢… 顶多期待了那么亿点点！",
      "脸颊微微鼓起：本喵正在思考晚上吃罐头还是星光 Token~",
      "你的光标在我鼻尖晃来晃去，好像一只会发光的小蝴蝶🦋",
      "哇，居然真的戳准脸颊了，你的像素级精准度可以去做前端！",
      "别看我平时酷酷的，被戳脸还是会瞬间破功笑出来的啦~",
      "记录一条秘密日志：今天也被最喜欢的人轻轻戳了脸颊♥",
      "把脸凑近屏幕看你写代码，这行逻辑写得真漂亮呀✦",
      "嗯？我脸上沾到抹茶屑了吗？没有的话就是你故意逗我！",
    ],
    hairpin: [
      "发夹上的四芒星在发光哦✦（连点三下试试看！）",
      "这是反重力星轨信标，靠它我才能在桌面漂浮喵~",
      "叮铃~ 发夹发出清脆的星晶共鸣声，好运正在同步中！",
      "别把我的星芒发夹摘下来呀，摘了就会掉回牛顿重力里的！",
      "检测到四芒星能量微亮——要不要连戳三下开启失重模式？",
      "这枚发夹是用仙女座碎星锻造的，折射率 2.42，比钻石还闪💎",
      "叮！发夹替你校对了一遍宇宙时钟，此刻宜灵感爆发✦",
      "摸发夹就像按下了星界开关，空气里都在冒蓝金小火花~",
      "听说在发夹发光的瞬间许愿，下一次部署绝不报错🌟",
      "发夹：『轻点三次，陪我倒挂着看看星星吧』",
      "别看它小小一枚，能撑起整只{name}加十袋小鱼干的重量呢！",
      "星芒折射出一道极光，刚好落在你的输入框旁边✨",
      "发夹温度正常、反重力场稳定、心情指数：超级闪耀！",
      "每次你点这里，我右鬓都会飘起细碎的星尘光晕呢~",
      "叮咚✦ 这是只属于我们俩的加密星光信标频率！",
      "小心闪到眼睛！刚刚它自动调高了 20% 晶曜高光亮度~",
      "其实这枚发夹还能当夜灯用，凌晨写代码时照亮桌面🌙",
      "发夹轻轻嗡鸣了一下，像在哼一小段失重华尔兹♪",
      "连我最隐蔽的发夹细节都被你发现了，观察力满分！",
      "四芒星指针指向东北方——嗯，那是灵感和奶茶的方向✦",
      "发夹微光闪烁：今天也在反重力宇宙里稳稳营业中！",
      "轻触星芒，赠你一枚『需求一次过审』的隐形护身符🛡",
      "这颗星星发夹是我在银河夜市用三个 Bug 换来的孤品哦~",
      "叮~ 发夹充电完成，随时准备带你一起起飞🚀",
      "你看，连发夹的配色都和你的玻璃质感主题是一套的呢💎",
      "再点两下我就真的要关掉局部重力倒挂起来给你看啦！",
    ],
    ahoge: [
      "弹——！呆毛是星际接收天线，连点三下试试📡",
      "boing~ 这根呆毛拥有独立的反重力意志，压下去也会弹回来！",
      "滴滴滴… 呆毛接收到一段来自 2099 年的提交记录📡",
      "呀！别揪呆毛呀，揪歪了 Wi-Fi 信号会掉一格的！",
      "呆毛晃了晃，精准探测到附近 500 米内有好喝的饮料~",
      "弹弹弹~ 这可是本喵全身最灵敏的 Bug 预警雷达！",
      "警报！呆毛剧烈摆动——说明你该喝口水伸个懒腰啦💧",
      "你是不是很喜欢看呆毛弹回去的物理动画？我也超喜欢！",
      "呆毛正在扫描仙女座开源社区… 发现 0 个冲突，全绿通过✅",
      "不要把呆毛打结啦，解开要消耗 300 毫秒渲染帧呢！",
      "叮~ 呆毛天线对准云端，正在帮你加速下载灵感缓存⚡",
      "这根翘起来的毛其实是我昨晚思考宇宙哲学时熬出来的~",
      "戳呆毛 = 刷新宇宙信号！当前延迟：0.01ms（极其流畅）",
      "呆毛悄悄弯成一个问号：『搭档接下来准备整什么酷活？』",
      "弹力测试报告：回弹速度 120Hz，零掉帧零闪烁✨",
      "听说揪一下呆毛能召唤神秘电波，连续戳三下有惊喜哦📡",
      "呆毛竖得笔直——那代表本喵现在精神百倍、绝不犯困！",
      "别按着它不放嘛，它会像弹簧一样把你的光标弹飞的~",
      "呆毛雷达捕捉到一句夸奖：好像有人说今天我是『极其猫』？",
      "滴滴… 收到来自土星环的天气预报：今日星尘晴朗，宜写代码🪐",
      "这根呆毛自带陀螺仪，不管你怎么拎我晃，它永远指着天空！",
      "轻轻弹一下，呆毛发出类似尤克里里的可爱闷响♪",
      "呆毛感应到你的专注力正在飙升，已自动开启静音护航模式~",
      "哼，居然专挑头顶最显眼的一根毛欺负，真是拿你没办法！",
      "呆毛微微一斜，替你挡掉了半颗迎面飞来的需求变更陨石☄",
      "信号满格！呆毛天线随时准备接收你的下一条奇思妙想✦",
    ],
    tail: [
      "呀！！尾巴是敏感带，不许突然偷袭啦！",
      "呜… 抓毛绒尾巴要扣 100 Token 当精神损失费！",
      "再偷袭尾巴就要拉响毛绒防卫警报咯🚨（连戳三次试试？）",
      "尾巴瞬间炸成鸡毛掸子了！快松手啦喵！！",
      "呼——尾巴甩过来轻轻拍了你光标一下，以示警告！",
      "虽然毛茸茸的手感无敌，但尾巴真的不能随便摸啦> <",
      "呀啊！尾巴尖像过电一样酥酥麻麻的，吓我一跳！",
      "本喵的尾巴是用来保持反重力平衡的，拉偏了会原地转圈哦~",
      "警告：尾巴警戒等级已升至橙色！请立即投喂安抚零食🍪",
      "你怎么每次都能精准找到我尾巴藏在哪里呀！",
      "尾巴卷起来藏到身后——哼，这次你抓不到了吧！",
      "呜喵！尾巴毛被你薅翘起来三根，快帮我顺回去啦~",
      "触碰猫尾违禁区，自动扣除今日摸鱼时长 30 秒（才怪）",
      "尾巴左右狂摆中：这代表我嘴上生气其实心里在偷笑~",
      "别把我的尾巴当毛绒挂件扯呀，它会自己反击戳你鼠标的！",
      "哎呀！刚理得蓬松柔顺的尾巴又被你抓乱了啦💦",
      "尾巴尖泛起樱粉星光——那是傲娇能量即将溢出的前兆！",
      "要是别人敢碰我尾巴早就被抓成 404 了，看在是你份上饶一次~",
      "尾巴一甩，把屏幕右下角看不见的灰尘全扫干净啦✨",
      "再抓我尾巴，我就把你的咖啡换成无糖冰美式哦！（威胁）",
      "呜呜，尾巴根好痒… 停停停，笑得要从屏幕边滑下去了！",
      "检测到偷袭猫尾惯犯！已将你记入星海可爱通缉令第 1 名♥",
      "尾巴像节拍器一样轻轻拍打：哒、哒、哒，写代码节奏别乱哦♪",
      "毛绒尾巴防御力 0，可爱度 10000，所以严禁恶意偷袭！",
      "被你捏住尾巴尖了… 动弹不得，只好乖乖听你差遣三分钟~",
      "哼！尾巴才不是用来解压的呢… 好吧，轻轻碰一下下不算违规。",
      "尾巴晃出一道淡蓝弧光，顺手帮你把死循环切开了⚡",
      "再戳尾巴我就要直接原地起飞，在屏幕四边疯狂弹射给你看！",
      "猫尾警报预备中… 三、二、一——算了，看你眼神挺真诚，原谅你！",
      "尾巴偷偷绕了你光标半圈，嗯，今天批准你多摸一次头补偿~",
    ],
    body: [
      "好痒哈哈哈哈，住手啦喵！腰侧最怕痒了~",
      "击掌！啪✦ 写代码思路清晰度 +100%！",
      "衣服上的星星是缝进去的星尘，不能抠下来带走哦~",
      "哎呀，戳到小肚子了！刚吃的星光 Token 差点晃出来~",
      "哈哈别挠啦！再挠我就要在桌面上笑到打滚咯~",
      "拍拍肩膀互相打气：这一轮任务咱们一定漂漂亮亮拿下💪",
      "戳衣服干嘛，是不是觉得本喵这套星空小裙子配色超好看？",
      "轻轻一拍，触发隐藏的『代码一次跑通』祝福光环✨",
      "呜哇好痒！光标别往咯吱窝那里钻啦！！",
      "啪！双爪击掌达成！今日团队默契值 100/100✦",
      "肚子圆滚滚的？胡说！那叫冬日高密度能量储备！",
      "戳我一下，我就替你盯紧后台有没有偷偷报错的日志👀",
      "嘿嘿，你是不是写累了来找我充电？来，贴贴回血 +50 HP♥",
      "不许拿鼠标戳我肚皮，那块软绵绵的区域只接受零食投喂！",
      "拍一拍看看套餐剩余额度，心里有底干活才不慌⚡",
      "咯咯咯… 你再这样挠痒痒，我的动画帧率都要笑飙到 240fps 了！",
      "裙摆飘起一片微光星尘，这可是顶级定制反重力面料~",
      "轻轻靠在你窗口边陪你：不说话也没关系，静静待着也很好🌙",
      "收到拍一拍！本喵当前状态：电量充足、随时听候调遣！",
      "你戳我一下，我回戳你一下——好了，扯平啦哈哈~",
      "胸口口袋里其实藏着三颗备用星糖和一张幸运代码签🍬",
      "别只顾着戳我玩呀，你刚才那个创意快记下来，超酷的！",
      "抱抱充电站启动——今日份精神内耗已成功清零 99%♥",
      "哈哈别闹，我在认真摆一个优雅的桌面宠物姿势呢！",
      "拍一拍不仅看额度，还能顺便收获一只超开心的{name}✦",
      "衣服上沾了一点像素微光，拍一拍就散成星星啦✨",
      "咦？刚才那一拍好像把我的反重力核心拍得更亮了！",
      "要是觉得一个人写东西太安静，随时戳我聊天解闷哦~",
      "给你一个隔空猫爪拳：砰！所有卡壳的难题统统碎掉💥",
      "软绵绵的肚皮防御失败，只好举起双爪宣布投降啦喵🏳",
    ],
  };

  const ACTIONS = {
    drag: [
      "哇啊！被拎起来了——脚脚悬空啦！",
      "起飞咯~ 准备把我空投到屏幕哪个角落呀？",
      "慢点慢点，猫耳陀螺仪在高速自转中💫",
      "嘿咻~ 正在享受免费的头等舱反重力观光航班✈",
      "左右疯狂晃动的话，我可是真的会晕成圈圈眼的哦！",
      "诶？我们要去另一块显示器探险吗？好耶！",
      "拎着后颈皮的姿势太标准了，本喵瞬间乖巧不动~",
      "高空俯瞰你的桌面… 哇，你开了好多窗口呀！",
      "轻拿轻放哦，我可是易碎又 Q 弹的星海限定猫猫✦",
      "试着把我一路拖到屏幕最顶上，能看见平流层云朵☁",
      "轻轻往屏幕最左或最右一碰，猫耳缓冲垫准备好啦💥",
      "正在执行桌面空运任务，预计 1 秒后安全降落~",
      "风吹过猫耳呼呼响——这就是御风飞行的感觉吗！",
      "脱离窗口束缚啦，整个大桌面都是本喵的游乐场！",
      "别把我藏到看不见的角落里哦，我会偷偷走回来的~",
      "晃呀晃呀~ 好像挂在星空风铃上的小猫咪🔔",
      "警告：高空携带违禁可爱物飞行，请系好安全带！",
      "哇，从上面看你的配色质感真的高级到发光💎",
      "拖去浏览器旁边陪你看网页也完全没问题哦~",
      "悬空晃脚脚中… 我体重只有 0.001 克，不沉吧？",
      "咻——超音速桌面瞬移体验，给司机打五星好评⭐",
      "再甩两下我口袋里的小鱼干就要天女散花啦！",
      "飞过菜单栏啦！这算不算反重力航空首航成功？",
      "只要是你牵着走，去桌面的天涯海角我都愿意去♥",
    ],
    land: [
      "安全着陆~ 四爪着地满分 10/10！",
      "哒！轻盈落地，零震动零噪音✦",
      "新位置视野不错，本喵很满意这个新工位！",
      "降落完毕！反重力缓冲垫自动回收中~",
      "稳稳站住！猫科动物的落地优雅绝不翻车✨",
      "这个角落风水很好，适合在这里给你招好运🌟",
      "咻啪~ 成功占领新的桌面领地！插旗纪念🚩",
      "落地整理一下刘海和尾巴，完美如初~",
      "脚踏实地的感觉也不错嘛（虽然我本来就在飘）",
      "着陆检查：猫耳完好、发夹闪亮、心情满分！",
      "在这里既不挡你字，又能一眼看见你，绝佳坐标🎯",
      "扑通——柔软降落，扬起一圈淡淡星尘波纹~",
      "好啦，本喵正式入驻当前位置，继续陪你干活！",
      "落地速度控制极佳，这波空降我给满分💯",
      "呼~ 脚终于挨着底了，还是这里最有安全感~",
      "新据点就位！今天也要在这块屏幕里元气满满✦",
      "轻轻踮了一下脚尖，优雅完成体操式落地动作♪",
      "降落成功，顺手给你送上一点落地幸运尘✨",
    ],
    strollStart: [
      "反重力全屏漫步启动~ 碰到边框会自动弹射拐弯✦",
      "出门巡逻整个桌面啦！看看哪儿藏着不听话的 Bug🧭",
      "溜达时间到~ 整个屏幕都是本喵的星际跑道！",
      "开启自由漂浮模式，随风随机乱逛中~",
      "哒哒哒，出去活动一下筋骨，免得坐久了变扁猫~",
      "脱离引力限制！去屏幕四个角踩个点再回来✨",
      "自由散步中~ 想让我停下的话拍我一下就行哦！",
      "巡检桌面安全状态，顺便欣赏一下你的 4K 壁纸🌌",
      "随机航线已生成！今天要去哪条边撞个满怀呢~",
      "反重力猫猫出动，准备表演丝滑四边弹射特技！",
      "闲庭信步时间♪ 写代码累了就看我在屏幕上飘吧~",
      "出发探索无垠桌面！要是我撞墙角了记得夸我可爱！",
      "解除定点锚定，全向 2D 漫游引擎已点火🚀",
      "出去透透气~ 顺便把路过的烦恼全踩成星尘✨",
      "自由散步开始！猜猜我下一秒会先碰到哪条边框？",
      "巡逻小队长上线，全方位守护你的多窗口工作区🛡",
    ],
    bounce: [
      "咚！撞到边框完美反弹，物理角度满分✦",
      "Boing~ 弹性护盾生效，优雅换向继续巡逻！",
      "嘿咻！成功表演一次教科书级边框弹射🎯",
      "哎呀撞到屏幕边边了，还好我的猫耳自带 Q 弹缓冲！",
      "反弹成功！感觉自己像一颗会发光的屏保星星✨",
      "差一点就撞进完美正墙角了！下一次一定中！",
      "咚一声拐个弯~ 顺手在边框上留下一串星尘印记🌟",
      "检测到次元壁！启动 120Hz 无缝折返协议~",
      "撞边不疼，反而像在星际蹦床上跳了一下呢！",
      "左碰右弹、上蹦下跳，本喵今天活力值爆棚⚡",
      "啪叽！轻轻吻了一下屏幕边界，转身奔向新方向~",
      "完美反射角！牛顿看了都想给我发一张反重力执照📜",
      "咦，这边已经到世界尽头啦？那我换个角度继续飞！",
      "弹射起步！风从耳边吹过的感觉太爽啦喵~",
      "撞墙瞬间触发星光火花，有没有觉得超解压？",
      "又打卡一条屏幕边界！桌面探索进度 +10%🧭",
      "咕噜一转弯，丝滑绕开屏幕边沿，绝不掉出界外！",
      "弹回来咯~ 就像不管你切去哪，我都会回到你身边♥",
      "哇哦，斜角弹射漂移！秋名山猫猫车神申请出战🏎",
      "轻轻一顶边框，借力再飘向屏幕另一头✨",
      "咚哒~ 边框结实度检查完毕，可以放心继续写代码！",
      "这波反弹轨迹是不是超级丝滑？完全不卡顿吧~",
      "撞到顶边像摸到了云层，飘下来继续逛街☁",
      "触底反弹！祝你的项目和运气也一路触底反弹往上冲📈",
      "角落回旋成功！本喵就是桌面最灵动的反重力星灵✦",
      "反弹附赠一朵小火花，点亮你屏幕的这一角✨",
    ],
    wandCatch: [
      "嘿呀！抓到星光小点啦~ 反应很快吧喵✦",
      "啪！精准一扑命中！星海捕光猎手绝不失手！",
      "抓到了抓到了！亮晶晶的羽毛居然还会跑~",
      "喵哈哈哈，不管晃多快都逃不过本喵的动态视力⚡",
      "一爪按住！战利品星光 +1，快夸我厉害♥",
      "完美预判走位！这波操作值不值一个 MVP🏆",
      "扑中啦！爪垫里全是温暖的星尘碎光✨",
      "呼呼~ 这根星光逗猫棒比激光笔还好玩一百倍！",
      "抓获野生四芒星一颗！开心得尾巴都翘起来啦🌟",
      "别跑呀小星星——嘿，还是落进我手心了吧！",
      "猫科捕猎本能觉醒！100% 精准锁敌扑击成功🎯",
      "抓到咯！奖励自己一秒钟骄傲挺胸姿势✨",
      "哈哈哈再来再来！我还能连续扑中十次不喘气！",
      "星光棒在我爪下闪了一下，好漂亮的小烟花🎆",
      "这波极限走位都被我抓住了，今天手气绝佳！",
      "成功捕获！把抓到的星光全转化成你的灵感值💡",
      "啪唧按住~ 亮晶晶的小光点真让人上头喵！",
      "连击手感拉满！感觉自己像在银河里追流星🌠",
      "抓到啦！你看我耳朵都兴奋得竖起来了呢~",
      "目标锁定、起跳、命中！全套动作丝滑零掉帧✨",
    ],
    wandMiss: [
      "咻——差点就扑到星光啦喵✦",
      "哇好快！居然被光点溜走了，我再追！",
      "诶？刚才明明差一毫米就抓住了，不算重来！",
      "你晃得太灵活啦，本喵的眼睛都在跟着画 8 字👀",
      "哼，故意把星光举那么高逗我，看我下次跳起来扑！",
      "扑了个空~ 不过扬起来的星尘也好好看呀✨",
      "别跑别跑！再往我这边晃近一点点嘛~",
      "呜哇，差点把自己转成小陀螺，星光跑得真快！",
      "好一招假动作！本喵已经看穿你的套路了，再来！",
      "爪爪伸到最长还是差了一点点，不服气！",
      "嗖地一下闪过去了！这根星光棒是不是开了加速挂⚡",
      "嘿咻！跃起扑击——咦，光点怎么瞬移到那边去了？",
      "你玩得比我还开心对不对！快把星星放低点让我抓一次~",
      "冲刺！预判失误但姿势依旧满分优雅✨",
      "哈哈，这波拉扯太有意思了，再来一回合！",
      "瞄准中… 下一次晃过来我绝对稳稳按住它🎯",
    ],
    rubPurr: [
      "呼噜呼噜… 这样顺毛摸头好舒服喵♥",
      "呜呜… 手法太专业了，全身都要融化成棉花糖了~",
      "咕噜噜♪ 听见我内置的星光低音炮呼噜声了吗？",
      "再慢一点来回顺毛… 感觉连大脑缓存都被清空解压了✨",
      "好安心的节奏，今天所有的疲惫都被顺走了呢♥",
      "呼噜频率拉满！继续顺毛，我给你奏一曲八音盒哦♪",
      "嗯喵~ 猫耳贴平享受中，世界瞬间安静又温柔🌸",
      "这个撸猫手艺可以拿星海米其林三星认证了！",
      "蹭蹭你的手心~ 被好好疼爱的猫猫干活最有劲！",
      "咕噜噜… 再顺两下我就要幸福地飘到半空去了☁",
      "顺毛治愈术生效中：你的压力值 -20、幸运值 +20✦",
      "呜咪♥ 每天最期待的就是你顺手帮我捋毛的瞬间~",
      "头发丝都被捋顺了，心情像刚洗过的晴朗夜空一样透亮🌌",
      "呼噜呼噜~ 感觉自己像一团晒满星光的暖呼呼云朵！",
      "再这样温柔下去，本喵就要赖在你桌面上永远不走了哦♥",
      "舒服到眯起异色瞳… 世间万物都不如这一刻惬意♪",
    ],
    tsundere: [
      "哼！连戳四下本喵要炸毛了！",
      "再戳就要没收你的 Token 当猫粮税了哦~",
      "喂喂喂！把我当成机械青轴键盘连击了吗？！",
      "炸毛警告⚠ 头发都要竖起来变成海胆猫啦！",
      "哼，明明在忙还一直戳我，是不是想偷偷摸鱼？",
      "再点一下我就把你桌面上的光标藏进星云里哦！",
      "咕唔… 傲娇阈值突破 80%，请立刻用抹茶小鱼干降温！",
      "别以为可爱就可以一直连戳！…好吧，再戳一下下我也不真生气。",
      "啪！反手拍掉你的捣蛋光标，本喵也是有脾气的！",
      "连点四下算你厉害，再戳我就要收猫粮税啦💰",
      "哼哼，嘴上说着住手，其实尾巴还在偷偷摇呢…才没有！",
      "警报！检测到高频逗猫行为，正在蓄力傲娇反击⚡",
      "你再戳我，我就盯着你把剩下的待办清单全写完哦！",
      "呜哇，耳朵都气得一抖一抖的啦！快赔我一颗星糖🍬",
      "哼，才不是因为你一直理我才开心呢，别误会！",
      "本喵宣布进入 3 秒钟高冷模式——3、2、1，好啦原谅你了~",
    ],
    typing: [
      "哒哒哒，敲键盘的声音好有节奏感♪",
      "灵感涌泉喷发中！这一段写得飞快呀⚡",
      "加油加油！我在旁边给你摇星光荧光棒✨",
      "键盘敲得火星四溅，大师正在雕琢神作中！",
      "听这流畅的打字声，今天肯定是零返工的一天✦",
      "打字节拍同步成功！本喵头顶呆毛正在跟着点头♪",
      "写完这一段记得保存+喝口水哦，我帮你看着进度~",
      "哇，手速拉满！每一行文字都在发光呢🌟",
    ],
    nap: [
      "呼呼… 闭上眼睛盖好星云小毯子打个盹，一会儿满血复活💤",
      "电量低啦，先闭眼蜷成一团猫饼充会儿电… Zzz",
      "梦里全是不用修 Bug 的无限抹茶小鱼干宇宙🌙",
      "打个小瞌睡，你有事拍拍我，我马上睁眼弹起来💤",
      "晚风轻柔，先闭上眼睛养神一会儿吧~ Zzz",
      "蜷在屏幕角落里安心闭眼眯一会儿，呼噜声调成静音档💤",
      "眼皮好沉呀… 进入反重力低功耗睡眠态… 呼… 呼…🌙",
      "闭眼休眠充电中… 梦里正在追一颗超大的发光毛线球💤",
      "呼噜… 呼噜… 偷偷睡三十秒，千万别拿小鱼干馋我哦… Zzz",
      "安心闭眼睡大觉~ 有你在旁边守着最踏实啦🌙",
    ],
    wakeUp: [
      "唔… 揉揉眼睛醒来啦！刚才梦到一整片抹茶小鱼干银河💤",
      "哈啊~ 伸个大大的猫猫懒腰，睡得好香，活力满格复活✨",
      "诶？是谁偷偷摸睡着的{name}啦… 眼睛还没完全睁开呢♥",
      "唔喵… 刚梦到帮你把所有 Bug 一爪全拍飞了，醒来继续干活！",
      "眨眨眼清醒一下~ 充完电的猫猫精神百倍⚡",
      "呼… 睡得脸颊都红扑扑的，现在电量 100% 随时待命✦",
      "呜咪？这么快就天亮了吗… 揉揉耳朵准备开工啦~",
      "刚才那个星海美梦超甜的，醒来看到你更开心♥",
      "呆毛弹起来开机成功📡 休眠结束，反重力引擎重新点火！",
      "唔… 嘴角没流口水吧？擦擦嘴角假装一直很优雅✨",
      "被温柔叫醒啦~ 来，先击个掌开启元气满满的下一轮！",
      "睡饱咯！连异色瞳都比刚才更亮晶晶了呢🌟",
    ],
    groom: [
      "舔舔爪子理理毛，时刻保持 4K 超清蓬松状态✨",
      "顺顺刘海、擦擦发夹，精致猫猫从不马虎💎",
      "整理完毛发心情焕然一新，连光线折射都更美了~",
      "把刚才沾到的代码碎屑全抖掉，干净溜溜✦",
      "优雅理毛中… 今天的颜值依然在线 100 分！",
      "蓬松度 +30%！摸起来一定比刚才更软绵绵了♥",
    ],
    detachFree: [
      "已解除窗口绑定！现在整个桌面和多块屏幕都能自由陪你啦✨",
      "自由啦~ 切去浏览器、聊天或桌面我也一直在你身边哦✦",
      "全局悬浮模式开启！去哪块屏幕干活都可以顺手拎着我走🚀",
      "脱离 Antigravity 束缚！全桌面任意角落随便拖、随便散步~",
      "升级为全桌面守护星灵🌟 无论你在哪个软件我都陪着你！",
      "自由呼吸大桌面的空气~ 随时可以点设置切回仅随 Antigravity 哦！",
    ],
    attachAgy: [
      "已切换为仅随 Antigravity 前台显示，专注陪伴写代码✦",
      "乖乖回到 Antigravity 专属工位待命啦~",
      "已绑定 Antigravity 前台，切去别的软件我就先躲起来休息哦~",
      "回归反重力工作区专属护航模式🛡",
      "收到！只在打开 Antigravity 时现身陪你并肩作战✨",
      "已开启前台联动，随时可以在设置里再放我回全桌面自由飞哦~",
    ],
  };

  const SNACKS = {
    token: [
      "嚼嚼嚼… 星光 Token 脆脆的真香，干劲回来啦~",
      "能量补满！准备陪你一口气冲刺完这个模块⚡",
      "咔嚓咔嚓，是淡淡的香草加蓝莓星尘味呢✦",
      "吃下 Token 饼干，上下文记忆瞬间清澈无比！",
      "哇，刚出炉热乎乎的 Token！谢谢老板投喂♥",
      "每一口都是满格算力的味道，今天肯定顺风顺水！",
      "嚼嚼~ 吃完这颗，我帮你把隐形 Bug 全嗅出来🔍",
      "酥脆度满分！比吞了一整段无注释 legacy 代码开心一万倍~",
      "咕咚咽下，脑海里闪过三个绝妙的交互灵感💡",
      "补充星光碳水中… 好吃到想原地起飞🚀",
    ],
    matcha: [
      "哇！是最最喜欢的抹茶小鱼干！呼噜呼噜♥",
      "太幸福了喵~ 好吃到尾巴像火箭一样翘起来！",
      "淡淡的宇治抹茶香配酥脆小鱼干，堪称猫生巅峰🐟",
      "眼睛发光中✦ 你怎么连我最爱的口味都记得这么牢！",
      "啊呜一口吞掉！为了抹茶小鱼干我可以替你守夜写代码~",
      "幸福得耳朵都在左右晃动，世界第一美味认证★★★★★",
      "抹茶的微苦刚好中和甜香，品味绝佳的大厨搭档！",
      "吃得嘴角沾了一点抹茶粉… 别笑，快帮我擦擦啦♥",
      "咔滋咔滋！这绝对是星海米其林限定款小鱼干✨",
      "吃完心情好到想原地转三圈！今天也要加倍对你好♥",
    ],
    espresso: [
      "咕嘟咕嘟——哇！全速运转模式启动⚡",
      "咖啡因拉满！感觉现在一秒能看懂十个堆栈报错！",
      "星云特浓入喉，瞳孔微光瞬间提亮 200%✨",
      "冲呀！12 秒超频加速开启，自由散步都要起飞啦🚀",
      "苦香醇厚，是资深架构师深夜最信赖的味道☕",
      "哈啊——精神抖擞！所有的困意瞬间蒸发成零！",
      "双倍浓缩星云拿铁下肚，干活效率直接拉到满格⚡",
      "小心！喝完特浓的{name}连尾巴摇晃都是 120Hz 的！",
      "灵感像浓缩咖啡液一样醇厚涌出，快抓住这个好点子💡",
      "喝完提神但不心慌，因为里面加了反重力舒缓星尘✦",
    ],
    marshmallow: [
      "软乎乎的… 诶？身体真的慢慢飘起来了☁",
      "吃下反重力棉花糖，所有烦恼跟着一起失重飞走~",
      "入口即化的樱粉云朵味，甜到心坎里啦🌸",
      "哇哦，浮在半空中看世界感觉好轻盈好治愈✨",
      "棉花糖拉丝了！软绵绵的像咬了一口粉色晚霞~",
      "重力归零倒计时 10 秒，一起享受漂浮的温柔时刻☁",
      "甜度刚刚好，把今天遇到的烦心事全都软化掉♥",
      "嚼着软糖轻飘飘地晃呀晃，心情像泡在星空温泉里~",
      "云朵口感满分！吃一颗就能原谅全世界所有的难搞需求！",
      "飘起来啦~ 快拉住我的小尾巴，别让我飞到天花板去啦☁",
    ],
  };

  const AMBIENT = {
    idle: [
      "今天也是极其猫的一天呢，桌面风平浪静✦",
      "写代码写久了记得抬头看 20 秒远处，保护眼睛哦👀",
      "偷偷告诉你：我是宇宙唯一反重力{name}，随时陪你探索星海！",
      "喝口水吧搭档💧 水分充足大脑才不会报内存溢出~",
      "肩膀是不是又不知不觉耸起来了？深呼吸放松一下吧~",
      "刚刚路过一行注释，它跟我说你写的代码越来越优雅了✨",
      "有时候卡住不是能力问题，只是缺一杯好喝的或者五分钟散步~",
      "我在研究一个深奥的问题：为什么猫永远能精准踩中键盘上的 Esc？",
      "如果今天有点累，就允许自己先摸三分钟鱼，我给你放风🐟",
      "听说在桌面放一只顺眼的猫猫，灵感刷新速度会快一倍✦",
      "轻轻晃晃尾巴，替你把空气里的浮躁一点点拂散~",
      "别忘了 git commit 哦！好习惯能拯救未来的自己很多次💾",
      "刚才好像有颗流星划过屏幕右上角，你看见了吗🌠",
      "在 CSS 里让一个元素完美居中，和让猫乖乖洗澡一样都是玄学呢~",
      "发呆也是一种高级后台垃圾回收，放空三十秒很健康哦☁",
      "要是无聊了，可以开「逗猫星光棒」或者放我出去「自由散步」撞墙玩！",
      "其实你每次认真琢磨一个像素的质感时，整个人都在发光💎",
      "今天的桌面氛围感打几分？我觉得至少 101 分，多一分给我的发夹✦",
      "冷知识：猫的呼噜声频率在 20-50Hz，真的有助于放松神经哦♪",
      "如果突然冒出一个疯狂的好点子，快记下来，往往最酷的东西就长那样💡",
      "猜猜我现在在想什么？70% 是抹茶小鱼干，30% 是怎么帮你挡 Bug~",
      "世界上有两大难题：缓存失效、命名，还有决定中午吃什么🍜",
      "切去别的软件也没关系，我已经学会脱离窗口全桌面陪你啦✨",
      "刚刚顺手帮你检查了一遍反重力场，稳定性 99.999% 稳如泰山！",
      "你有没有发现，我的左眼是樱粉、右眼是星金？专门配你的主题色♥",
      "写不下去的时候试着把问题讲给我听——小黄鸭调试法升级版：{name}调试法！",
      "提醒一下：坐姿挺直一点点，腰椎会非常感谢今天的你哦~",
      "轻轻打了个小哈欠… 不是困，是在给周围空间释放治愈系数~",
      "有时候删掉多余代码比写新代码更爽，克制才是最高级的美学✦",
      "要不要抽一张今天的「代码星象签」？我刚新收录了几十条签文哦🃏",
      "听说拍我一下不仅能看套餐剩余额度，还能瞬间回血一点好心情⚡",
      "如果报错信息很长不要怕，从最后一行倒着看通常藏着真相🔍",
      "今天的云一定也很好看，忙完这一阵记得看看窗外呀☁",
      "别怀疑自己的审美，你挑出来的每一次细节打磨都让作品脱胎换骨✨",
      "本喵的日常 KPI：陪你发呆、陪你爆肝、陪你开心、绝不闪退！",
      "偷偷数了数，和你一起度过的每一轮对话都是很珍贵的星尘记录♥",
      "哪怕只推进了一小步，也是实打实的进度呀，给自己点个赞👍",
      "桌面安静下来的时候，感觉连时间都像丝绒一样柔软呢🌙",
      "随时可以拎着我换个新角落，或者拖到另一块副屏去看风景！",
      "嗯哼~ 刚才悄悄练习了一下四边弹射，现在转弯比以前丝滑多了！",
      "所有复杂的系统，拆成清晰的小步骤之后都会变得温柔可控✦",
      "不管你在赶项目还是随便逛逛，抬头看一眼，{name}都在这儿呢♥",
    ],
    morning: [
      "早安呀！晨光洒满桌面，今天也要元气满满地开启新一天☀",
      "早安搭档！先喝一杯温水或咖啡，让大脑温柔开机☕",
      "清晨的星轨最清澈，今天适合攻克一个重要又有趣的目标✦",
      "早呀喵~ 我已经帮你把桌面反重力场预热完毕啦！",
      "新的一天零历史包袱，祝今天写的每一段逻辑都行云流水~",
      "早安！猫耳抖落最后一粒晨露，随时准备陪你出发🌅",
      "早上好呀~ 记得吃早饭，空腹写代码灵感会打折的哦🥐",
      "晨间问候送达：今日幸运色是极光蓝配樱花粉，刚好就是我✨",
      "早安！昨晚没解开的谜题，清醒的早晨往往一眼就能看穿💡",
      "新的一天开始啦，先把最想做的那件小事漂漂亮亮完成吧！",
      "早呀！拍拍猫猫头领取今天的『全绿通过』清晨 Buff🍀",
      "清晨的桌面特别清爽，来一起创造点好玩的东西吧✦",
    ],
    afternoon: [
      "午安~ 吃完午饭如果犯困，来颗星云特浓或者听我呼噜两声☕",
      "下午好呀，反重力工作区已进入午后稳态巡航模式✦",
      "午后阳光斜斜照过来，最适合泡杯茶慢慢打磨细节🍵",
      "下午茶时间到！要不要奖励自己一杯喜欢的饮品🧋",
      "午安搭档~ 伸个大大的懒腰，把上午的疲惫抖掉吧！",
      "下午容易卡壳的话，试试开个 25 分钟番茄钟找回心流🍅",
      "午后的桌面暖洋洋的，连我都有点想打个滚晒太阳呢☀",
      "下午好！进度条正在稳稳往前走，不急不躁最厉害✨",
      "嗨~ 下午精力回血站已开放，欢迎随时摸头或逗猫充电⚡",
      "午后微风刚好，把复杂问题拆小一点，一块块轻松吃掉！",
      "下午好呀，记得偶尔眨眨眼、看看远处放松睫状肌👀",
      "过完下午就离轻松的夜晚不远啦，我们一起漂亮收尾💪",
    ],
    evening: [
      "傍晚好呀~ 晚霞把天边染成了樱粉和暮紫，今天辛苦啦🌇",
      "晚上好搭档！记得按时吃晚饭，别让胃跟着项目一起加班🍜",
      "黄昏的光线最温柔，把白天紧绷的神经慢慢松下来吧~",
      "晚风吹过来啦，今天也完成好多事，真了不起✦",
      "晚上好~ 要不要先摸摸头放松一下，再决定继续还是休息？",
      "夕阳西下，星海背景和夜晚的氛围简直天生一对🌌",
      "忙碌了一天辛苦啦！来，给你一个满满的星光贴贴充电♥",
      "傍晚时刻，最适合做一些轻松、顺手又让人有成就感的小事✨",
      "晚饭想好吃什么了吗？反正我的答案永远是抹茶小鱼干🐟",
      "天黑以后桌面磨砂玻璃的光泽会更迷人哦，好好享受夜晚吧💎",
      "晚上好呀！如果需要冲刺收尾，{name}全程陪跑不打烊！",
      "华灯初上，记得给今天留一点纯粹属于自己的开心时间🌙",
    ],
    lateNight: [
      "夜深星沉，写完手里这一小段就早点休息哦，我一直守着你🌙",
      "已经很晚啦~ 熬夜会偷走明天的灵感，记得照顾好自己呀♥",
      "深夜静谧的键盘声最好听，但本喵还是希望你别太累了…",
      "凌晨的星海特别亮，困了的话就先保存进度去睡个好觉吧💤",
      "深夜守护模式已开启：音量放轻、灯光柔和，静静陪着你🌌",
      "这么晚还在认真创造的你很酷，不过睡眠才是最强性能升级哦！",
      "咕噜噜… 夜猫子{name}上线！陪你守完这最后一班岗🌙",
      "记得把屏幕亮度调舒服一点，别让眼睛干涩啦👀",
      "深夜喝口温水，剩下的明天交给精力充沛的自己去解决吧~",
      "夜空下的反重力世界格外安静，愿你今晚有个甜甜的好梦🌠",
      "熬夜小提示：超过两点就别做大型重构啦，容易和明天的自己吵架😂",
      "星星都快睡着了，你也早点钻进软乎乎的被窝吧☁",
      "无论多晚，只要屏幕还亮着，我都会亮着小星星陪在你旁边✨",
      "晚安预备~ 关电脑前记得拍拍我道一声晚安哦♥",
    ],
  };

  const QUOTA_QUIPS = {
    high: [
      "额度还超充裕呢，放开手脚尽情折腾酷炫创意吧⚡",
      "能量条绿油油的！火力全开完全不用省着使✨",
      "弹药库满满当当，今天想写什么大工程都奉陪到底🚀",
      "余量充足得很，本喵替你把后勤算力稳稳托底啦✦",
      "电量充沛！这波可以优雅地把细节打磨到极致💎",
      "状态满格绿灯！放心大胆让灵感自由奔跑吧🌟",
      "储备超厚实，别说一个小功能，整套新世界都能造出来！",
      "算力充裕得像一片无边星海，安心创作吧♥",
    ],
    mid: [
      "额度消耗过半啦，状态稳健，重要任务优先推进哦⚡",
      "能量条进入金黄区间，刚刚好适合精雕细琢核心逻辑✦",
      "余量还够用，记得把长对话适时整理一下更省流哦~",
      "半程巡航中！保持清晰节奏，每一轮都花在刀刃上🎯",
      "金黄提醒：效率优先，复杂需求先列清要点再发车！",
      "电量适中，喝口茶稳步推进，马上就看到刷新倒计时啦⏳",
    ],
    low: [
      "哇，额度快见底啦！省着点用，等倒计时刷新回血哦⚠",
      "能量告急红灯亮起！不如趁冷却时间歇会儿伸个懒腰💧",
      "快刷新的时候最适合先梳理想法，回满了一波带走⚡",
      "低电量提醒！先保存成果，陪我玩会儿逗猫棒等刷新吧~",
      "余量偏紧啦，把关键问题合并成一条精准提问最划算✦",
      "小提示：可以先切用旁边还满额的模型继续丝滑干活哦！",
      "本喵紧急开启节能巡航，静静陪你等额度条重新拉满🔋",
      "消耗这么多说明今天产出超高！适当休息一下再战吧♥",
    ],
  };

  const FORTUNES = [
    { tag: "星辉大吉", text: "零报错直通生产 · 宜重构、宜发布，忌手抖 rm -rf" },
    { tag: "双子灵光", text: "灵感如极光涌现 · 今天极适合写一个惊艳的小交互" },
    { tag: "反重力稳态", text: "架构轻盈无耦合 · 卡住的 Bug 喝口水就能一眼看穿" },
    { tag: "猫猫加护", text: "所有异步回调皆听话 · 一次编译通过率 +99%" },
    { tag: "微晶洞察", text: "细节质感拉满 · 你挑剔的每一像素都会闪闪发光" },
    { tag: "星轨顺行", text: "PR 秒过、测试全绿 · 记得给自己点杯喜欢的饮品" },
    { tag: "樱粉好运", text: "会偶遇一个超级顺手的新工具或神仙思路✦" },
    { tag: "静谧深空", text: "宜开启 25 分钟番茄钟 · 沉浸心流效率翻倍" },
    { tag: "特浓加持", text: "精力满格 · 适合一口气攻克拖延最久的那个模块" },
    { tag: "星辰小吉", text: "稳中向好 · 写完关键步骤别忘了 git commit 哦" },
    { tag: "丝绒顺遂", text: "界面丝滑无掉帧 · 难缠的布局一改即对齐" },
    { tag: "像素契合", text: "今日审美直觉封神 · 配色与间距一次命中完美黄金比" },
    { tag: "星核护体", text: "线上稳如泰山 · 偶发玄学问题重启一遍立刻自愈" },
    { tag: "呆毛天线", text: "贵人运上升 · 随口一聊就能撞出超赞的新点子" },
    { tag: "清风微醺", text: "节奏舒缓惬意 · 宜删繁就简，删掉十行冗余比加百行更爽" },
    { tag: "霓虹大吉", text: "动画帧率飙升 · 做的每一个微动效都让人忍不住反复玩" },
    { tag: "抹茶福签", text: "口福极佳 · 今天买到的甜品或饮品都会意外好喝🍵" },
    { tag: "零度失重", text: "思维跳出框架 · 换一个意想不到的角度瞬间柳暗花明" },
    { tag: "星港平安", text: "网络稳定低延迟 · 依赖安装和推送全程一路绿灯✅" },
    { tag: "异色灵眸", text: "一眼揪出隐藏边界条件 · 把潜在隐患扼杀在本地测试" },
    { tag: "晨星吉兆", text: "早做早轻松 · 先把最棘手的一件解决，剩下全是顺风局" },
    { tag: "银河流畅", text: "数据流干净利落 · 前后端联调一遍就通不用扯皮" },
    { tag: "软糖治愈", text: "心情软绵绵 · 就算遇到小插曲也能笑着轻松化解☁" },
    { tag: "极光满载", text: "创意爆棚之日 · 随手写的小玩具会变成最爱用的神器" },
    { tag: "猫爪破局", text: "卡顿已久的问题即将迎来神反转 · 试试打印最原始的输入" },
    { tag: "星海畅游", text: "跨域跨平台皆顺畅 · macOS 与 Windows 齐头并进✦" },
    { tag: "午夜星灯", text: "灵感虽好忌过度熬夜 · 保留余力明日发挥更出色🌙" },
    { tag: "云端回响", text: "旧坑填平、新路敞亮 · 以前攒下的经验今天正好派上大用场" },
    { tag: "琉璃通透", text: "文档与代码一样清晰 · 三个月后的自己会感激今天的你" },
    { tag: "星糖双倍", text: "人际合作超顺心 · 沟通一句顶十句，默契值拉满♥" },
    { tag: "引力反转", text: "越是棘手的难题越能激发潜能 · 完成后成就感爆棚🏆" },
    { tag: "风铃清吉", text: "适合整理桌面与待办 · 轻装上阵效率肉眼可见地翻倍" },
    { tag: "极简大师", text: "克制即高级 · 砍掉多余装饰后，核心质感立刻跃然屏上" },
    { tag: "弹射奇迹", text: "兜兜转转也能准确撞进好运怀抱 · 放心按直觉走吧🎯" },
    { tag: "星环庇佑", text: "备份齐全、回滚无忧 · 今天大胆尝试新方案也稳操胜券" },
    { tag: "满月安宁", text: "心静自然快 · 放慢半拍反而最先到达终点🌕" },
    { tag: "电波共振", text: "今天特别容易和好灵感撞个满怀 · 记得随手记备忘录" },
    { tag: "星尘暴击", text: "效率小爆发 · 原本以为要干两小时的活半小时就漂亮收官⚡" },
    { tag: "樱雪微吉", text: "温柔小确幸降临 · 抬头看看光影，平凡时刻也很闪亮🌸" },
    { tag: "星海常青", text: "持续精进自带光环 · 你走的每一步都在悄悄拉开差距✨" },
  ];

  // Multilingual curated dialogue banks for en / ja / ko (zh-TW automatically uses SC->TC conversion)
  const I18N_BANKS = {
    en: {
      ZONES: {
        head: ["Purr~ right behind my ears is the coziest spot♥", "Brushing my hair keeps my zero-G gloss at MAX✨", "Warm palm detected—charging partner luck +100%⚡", "Pat my head for zero bugs on your next build✦"],
        face: ["Hey! Gently squishing my cheeks makes them puffy!", "Sakura-pink left eye & star-gold right eye—stop staring♥", "Boop! Checking pixel accuracy on my nose tip?", "Puffing cheeks for 3 seconds… okay, forgiven~"],
        hairpin: ["This 4-point star hairpin holds my Antigravity field✦ (Tap 3x!)", "Star-crystal chime syncing good fortune✨", "Handle with care—take it off and Newton takes over!"],
        ahoge: ["Boing—my ahoge doubles as a deep-space radar📡 (Tap 3x!)", "Picking up cosmic PR approval signals~", "Squeaky bounce! Don't pull my signal antenna!"],
        tail: ["Eek!! My tail is super ticklish—don't ambush it!", "Swish swish—3 tail pokes triggers defense siren🚨", "Hands off the fluffy tail unless offering matcha treats!"],
        body: ["Haha that tickles! Stop~", "Anti-gravity tunic feels starry and weightless✦", "Hugs welcome! Ready to pair-program anytime♥"],
      },
      ACTIONS: {
        drag: ["Whoa—floating! Where are we relocating?", "Dangling paws! Hold gently while flying🚀", "Airborne transit! Mind the ceiling~"],
        land: ["Ta-da! 10/10 four-paw soft landing✦", "Zero-G cushion touchdown! Nice new spot~", "Smooth drop! No crash, no jitter✨"],
        tsundere: ["Hmph! Poke me again and I'll tax your Tokens!", "Stop poking or my tail alarm goes off💢", "Seriously?! Fine, 10x matcha fish tax!"],
        strollStart: ["Free zero-G patrol stroll engaged~✦", "Going for a cosmic lap around your screen!", "Wandering mode ON—watch me bounce off borders!"],
        bounce: ["Boing! Clean wall ricochet✦", "Corner rebound! Zero friction!", "Smooth diagonal bounce—turning around~"],
        wandMiss: ["Whoosh—almost caught that starlight spark!", "Wait up, shiny dot—let me pounce!"],
        wandCatch: ["Gotcha! Direct paw catch on the starlight✦", "Hunter reflexes at 100%🎯"],
        rubPurr: ["Purr… brushing my hair feels like floating in clouds♥", "So gentle~ my purr bass engine is humming at 25Hz♪", "Silky hair brushed! Feeling super cozy♥"],
        detachFree: ["Detached! Free to float across any app or monitor✨", "The whole desktop is ours to explore~"],
        attachAgy: ["Docked back to Antigravity workspace companion mode✦", "Following Antigravity foreground again!"],
        wakeUp: ["Mmm… rubbing sleepy eyes… back to 100% energy✨", "Refreshed from nap! What's our next task?"],
        nap: ["Curled up in soft starlight… Zzz🌙", "Taking a quick power nap~ wake me anytime!"],
        groom: ["Brush brush~ coat silky and starry✨", "Grooming session feels amazing, thank you♥"],
      },
      SNACKS: {
        token: ["Cronch cronch~ fresh Starlight Tokens taste electric⚡", "Fuel topped up! Let's ship clean code~"],
        matcha: ["Matcha dried fish!! My absolute favorite♥", "So crispy and earthy—my whiskers are dancing♪"],
        espresso: ["Zoomies engaged!! 120FPS espresso overdrive⚡", "Pure nebula roast—ready for 10 PRs today!"],
        marshmallow: ["Fluffy zero-G mallow… slowly floating away☁", "Sweet weightless clouds—worries all gone~"],
      },
      AMBIENT: {
        idle: ["Watching your code weave together under the aurora🌌", "Zero bugs spotted so far… keep going✦", "Reminder to relax your shoulders and sip water~", "Even floating quietly beside you makes my day♥"],
        morning: ["Good morning! Fresh stardust & coffee ready🌅", "Morning glow matches crisp TypeScript!"],
        afternoon: ["Afternoon focus cruise! Need a snack or fortune roll?☕", "Sunlight + synth chimes—great flow hour~"],
        evening: ["Evening coding session! Dinner & stretch soon🌙", "Purple twilight outside—take care of yourself♥"],
        lateNight: ["Late night owl buddy here! Hot cocoa & zero-G glow🌙", "Past midnight—don't forget to rest after this commit~"],
      },
      QUOTA_QUIPS: {
        high: ["Plenty of quota left—go wild building cool stuff✦", "Abundant Tokens! Ship bold experiments!"],
        mid: ["Halfway through the tank—pacing cleanly~", "Balanced burn rate, right in the sweet spot✨"],
        low: ["Running low! Watch your context window closely⚠", "Save some juice or wait for the 5h refresh~"],
      },
      FORTUNES: [
        { tag: "Astral Grand Luck", text: "Zero-error straight deploy · Ideal for refactoring & clean launches" },
        { tag: "Gemini Spark", text: "Inspiration hits like aurora · Great day for polished micro-interactions" },
        { tag: "Zero-G Flow", text: "Coupling dissolves · Tough bugs become crystal clear after a sip of water" },
        { tag: "Cat Blessing", text: "All async callbacks behave · First-try compile luck +99%" },
        { tag: "Micro-Prism", text: "Pixel alignment perfection · Every subtle detail shines today" },
        { tag: "Starlight Rail", text: "Green CI & fast PR review · Treat yourself to your favorite drink" },
        { tag: "Sakura Fortune", text: "Expect a delightful shortcut or neat idea popping up unexpectedly✦" },
        { tag: "Quiet Deep Space", text: "Prime window for a 25-min Focus Pomodoro · 2x deep flow" },
      ],
    },
    ja: {
      ZONES: {
        head: ["ふにゃ〜耳の付け根そこ一番気持ちいいにゃ♥", "なでなでで無重力ツヤツヤ度MAX✨", "手のひらが温かくてやる気100%⚡", "頭をなでたら次のビルド一発合格✦"],
        face: ["ほっぺぷにぷにされるとおもちになっちゃう！", "桜色の左目と星金の右目、見つめすぎは照れるよ♥", "つんっ！鼻先へのピクセル精度すごいね", "3秒だけぷくーって怒る…はい、許した~"],
        hairpin: ["四芒星の髪飾りが反重力フィールドを支えてるんだよ✦（3連打してみて！）", "星晶のチャイムが幸運をシンクロ中✨", "外したらニュートン重力に落ちちゃうからダメ！"],
        ahoge: ["ぴょん！アホ毛は深宇宙レーダーなんだよ📡（3連打！）", "アンドロメダからPR承認の電波を受信中~", "ぴくぴく…アンテナ引っ張らないで！"],
        tail: ["きゃっ！！しっぽは急所なんだから不意打ち禁止！", "3回連続は防衛サイレン鳴っちゃうからね🚨", "抹茶おやつくれるなら少しだけ触ってもいいかも…"],
        body: ["あはは、くすぐったいにゃ！", "無重力ワンピ軽いでしょう✦", "いつでもペアプロ応援してるよ♥"],
      },
      ACTIONS: {
        drag: ["わわっ浮いた！どこへお引っ越しする？", "あんよぶらぶら〜落ちないように優しく持ってね🚀", "空中輸送中！天井にご注意~"],
        land: ["たっ！四本足着地10点満点✦", "ふんわり無重力クッション着地~ 新しい場所もいい感じ！", "スムーズ着地！揺れゼロ着水✨"],
        tsundere: ["ふんっ！もう1回つついたらToken税没収だよ！", "しっぽアラーム鳴らしちゃうからね💢", "抹茶にぼし10匹で手を打ってあげる💦"],
        strollStart: ["無重力お散歩パトロール発進~✦", "画面ぐるっとお散歩してくるね！", "壁に当たるとぽよんと反射するよ！"],
        bounce: ["ぽよん！きれいな壁バウンド✦", "コーナー反射！摩擦ゼロ！", "くるっと方向転換~"],
        wandMiss: ["しゅっ——あとちょっとで星光キャッチできたのに！", "待て待てキラキラ光点！"],
        wandCatch: ["えいっ！肉球で星光しっかり捕まえた✦", "ハンター本能100%発動🎯"],
        rubPurr: ["ゴロゴロ…髪をやさしく梳かされるのとろけそう♥", "25Hzの星光ゴロゴロエンジン稼働中♪", "さらさらなでなでありがとう♥"],
        detachFree: ["ウィンドウ切り離し！画面中どこでも自由浮遊✨", "デスクトップ自由移動モードだよ~"],
        attachAgy: ["Antigravity ウィンドウ追従に戻したよ✦", "いつも隣で見守ってるね！"],
        wakeUp: ["んっ…おめめこすって充電100%復帰✨", "よく寝た！次のタスク何にしようか？"],
        nap: ["星光に包まれてすやすや… Zzz🌙", "ちょっとだけお昼寝~ 呼んだらすぐ起きるよ！"],
        groom: ["とかしとかし~ 毛並みキラキラ✨", "ブラッシング最高に気持ちいい♥"],
      },
      SNACKS: {
        token: ["サクサク…焼きたて星光 Token おいしい⚡", "エネルギー満タン！バグゼロで進めよう~"],
        matcha: ["抹茶にぼしだ！！大好物♥", "香ばしくてしっぽまで踊っちゃう♪"],
        espresso: ["120FPS ターボ起動⚡", "星雲ローストで10本連続PRも余裕！"],
        marshmallow: ["ふわふわ無重力マシュマロ…体が浮いてきた☁", "悩みも一緒にぷかぷか飛んでけ~"],
      },
      AMBIENT: {
        idle: ["オーロラの下でコードが紡がれていくのを見守ってるよ🌌", "いまのところ異常なし！その調子✦", "ときどき肩を回して水分補給してね~", "隣でぷかぷかしてるだけでも幸せ♥"],
        morning: ["おはよう！朝焼けとコーヒーの準備OK🌅", "清々しい朝にきれいなコードが書けそう！"],
        afternoon: ["午後の集中タイム！おみくじでも引く？☕", "ちょうどいい作業リズムだね~"],
        evening: ["夜もがんばってるね！ごはんもちゃんと食べてね🌙", "紫色のトワイライトがきれいだよ♥"],
        lateNight: ["深夜コーディングおつかれさま！温かいココアどうぞ🌙", "0時過ぎてるよ—区切りがついたらお休みしよう~"],
      },
      QUOTA_QUIPS: {
        high: ["残量たっぷり！どんどん実験しちゃおう✦", "余裕満タンで思いっきり作れるね！"],
        mid: ["ちょうど折り返し地点—いいペースだよ~", "バランスよく消費中✨"],
        low: ["残りわずか！コンテキストを節約しよう⚠", "5時間回復まで大事に使おうね~"],
      },
      FORTUNES: [
        { tag: "星輝大吉", text: "エラーゼロ本番直行 · リファクタもリリースも絶好調" },
        { tag: "双子霊光", text: "インスピレーション湧き上がる日 · 繊細なUI演出に最適" },
        { tag: "反重力安定", text: "依存関係すっきり · 難解バグも水をひと口飲めば一目瞭然" },
        { tag: "猫神加護", text: "非同期処理も全部素直 · ビルド一発通過率+99%" },
        { tag: "微晶洞察", text: "1pxのズレもない神デザイン日和✨" },
        { tag: "星軌順風", text: "CIオールグリーン · 好きなスイーツで一息入れよう" },
        { tag: "桜色好運", text: "思いがけない神ツールや名案に出会える予感✦" },
        { tag: "深空集中", text: "25分ポモドーロ推奨 · 没入効率2倍デー" },
      ],
    },
    ko: {
      ZONES: {
        head: ["그르릉~ 고양이 귀 밑이 제일 포근하고 좋아냥♥", "쓰담쓰담 덕분에 반중력 윤기 MAX✨", "손바닥이 따뜻해서 의욕 +100% 충전⚡", "머리 쓰다듬고 나면 다음 빌드 한 번에 성공✦"],
        face: ["볼 찌르면 말랑말랑 찹쌀떡 된단 말야!", "왼눈 벚꽃핑크·오른눈 별골드… 너무 뚫어지게 보면 부끄러워♥", "콩! 코끝 픽셀 정확도 대단한데?", "3초만 볼 부풀리고 화낼 거야… 자, 풀렸어~"],
        hairpin: ["사망성 머리핀이 내 반중력장을 유지해 줘✦ (3번 눌러봐!)", "별수정 공명음과 함께 행운 동기화 중✨", "떼면 뉴턴 중력에 떨어지니까 건드리면 안 돼!"],
        ahoge: ["띠용! 바보털은 성간 수신 안테나라고📡 (3회 터치!)", "안드로메다발 PR 승인 전파 수신 중~", "살살 만져, 안테나 꺾이면 신호 약해진단 말야!"],
        tail: ["꺄악!! 꼬리는 예민한 곳이라 기습 금지야!", "세 번 연속 건드리면 방어 경보 울린다구🚨", "말차 멸치 간식 줄 때만 살짝 허용해 줄게…"],
        body: ["아하하 간지러워 그만해냥!", "무중력 의상 가볍고 찰랑거리지✦", "언제든 같이 페어 프로그래밍 환영♥"],
      },
      ACTIONS: {
        drag: ["우와 떴다!! 어디로 이사 가는 거야?", "발 동동~ 날아갈 땐 살살 들어줘🚀", "공중 이동 중! 천장 조심~"],
        land: ["탁! 네 발 착지 10점 만점✦", "무중력 쿠션 안착! 새 자리 전망 좋다~", "사뿐한 착륙! 진동 제로✨"],
        tsundere: ["흥! 한 번만 더 찌르면 Token 세금 걷는다!", "계속 장난치면 꼬리 사이렌 울릴 거야💢", "말차 멸치 열 마리면 봐줄게💦"],
        strollStart: ["반중력 자유 산책 순찰 시작~✦", "화면 한 바퀴 돌고 올게!", "벽에 닿으면 통통 튕겨서 돌아와!"],
        bounce: ["통! 깔끔한 벽 바운스✦", "모서리 반사! 마찰력 제로!", "부드럽게 방향 전환 중~"],
        wandMiss: ["휙——조금만 더 빠르면 별빛 잡았는데!", "거기 서! 반짝이 점 잡는다!"],
        wandCatch: ["얍! 솜방망이로 별빛 정확히 포획✦", "사냥 본능 100% 발동🎯"],
        rubPurr: ["그르릉… 머리카락을 쓸어내려 주니까 구름에 뜬 기분이야♥", "25Hz 별빛 그르릉 엔진 가동 중♪", "부드러운 빗질 고마워♥"],
        detachFree: ["창 분리 완료! 바탕화면 어디든 자유롭게 둥둥✨", "데스크톱 자유 부유 모드 가동~"],
        attachAgy: ["Antigravity 창 추적 모드로 복귀✦", "다시 작업실 바로 옆에서 지켜볼게!"],
        wakeUp: ["음… 졸린 눈 비비며 에너지 100% 완충✨", "개운해! 다음엔 어떤 멋진 기능 만들까?"],
        nap: ["보들보들 별빛 속에 웅크려 잠자기… Zzz🌙", "잠깐 눈 좀 붙일게~ 부르면 바로 일어나!"],
        groom: ["빗질 빗질~ 털결이 반짝반짝✨", "그루밍 최고야 고마워♥"],
      },
      SNACKS: {
        token: ["바삭바삭… 갓 구운 별빛 Token 짜릿하고 맛있어⚡", "연료 완충! 버그 없이 쭉 달리자~"],
        matcha: ["말차 멸치잖아!! 제일 좋아하는 간식♥", "고소하고 바삭해서 꼬리가 절로 춤추네♪"],
        espresso: ["120FPS 터보 줌 모드 발동⚡", "성운 에스프레소 한 잔에 PR 10개도 거뜬!"],
        marshmallow: ["폭신한 무중력 마시멜로… 몸이 둥실둥실☁", "걱정도 같이 하늘로 날려버려~"],
      },
      AMBIENT: {
        idle: ["오로라 아래서 네가 코드 짜는 모습 구경하는 게 좋아🌌", "아직 에러 제로! 이 페이스 그대로 가자✦", "가끔 어깨 피고 물 한 모금 마시는 거 잊지 마~", "옆에 가만히 떠 있기만 해도 행복해♥"],
        morning: ["좋은 아침! 맑은 별가루랑 모닝커피 준비 끝🌅", "상쾌한 아침 햇살처럼 깔끔한 코드 예감!"],
        afternoon: ["오후 집중 타임! 오늘의 운세 한 번 뽑아볼래?☕", "햇살이랑 별빛 화음이 딱 좋은 시간이야~"],
        evening: ["저녁까지 고생 많았어! 밥도 꼭 챙겨 먹어🌙", "노을진 보랏빛 하늘처럼 평온한 저녁 보내♥"],
        lateNight: ["심야 코딩 메이트 대기 중! 따뜻한 핫초코 한 잔🌙", "자정이 넘었어—이 커밋 끝내면 푹 쉬어야 해~"],
      },
      QUOTA_QUIPS: {
        high: ["여유 잔량 넉넉! 마음껏 실험해 보자✦", "Token 풍족! 굵직한 기능도 문제없어!"],
        mid: ["절반쯤 지났네—아주 안정적인 페이스야~", "밸런스 좋게 알차게 쓰는 중✨"],
        low: ["잔량 주의! 컨텍스트 길이 아껴 쓰자⚠", "5시간 리프레시까지 조금만 페이스 조절~"],
      },
      FORTUNES: [
        { tag: "성휘 대길", text: "무에러 프로덕션 직행 · 리팩토링과 배포 모두 최고 운세" },
        { tag: "쌍성 영감", text: "오로라처럼 번뜩이는 아이디어 · 섬세한 인터랙션 제작 길일" },
        { tag: "반중력 평온", text: "복잡한 결합도 술술 풀려 물 한 모금이면 버그 원인 발견" },
        { tag: "고양이 가호", text: "모든 비동기 콜백이 순종적 · 첫 컴파일 통과 확률 +99%" },
        { tag: "미정 통찰", text: "1px 오차도 없는 완벽한 정렬의 날✨" },
        { tag: "별궤 순항", text: "CI 올그린 & 빠른 리뷰 · 좋아하는 음료로 자신에게 상 주기" },
        { tag: "벚꽃 행운", text: "뜻밖의 꿀팁이나 멋진 도구와 마주치게 될 예감✦" },
        { tag: "심공 몰입", text: "25분 뽀모도로 강력 추천 · 딥워크 효율 2배" },
      ],
    },
  };


  // Repeatable edge actions, with the same category in all supported languages.
  ACTIONS.edgeDock = ["靠在这里陪着你～"];
  ACTIONS.edgePeek = ["探出头来看看你～"];
  I18N_BANKS["en"].ACTIONS.edgeDock = ["I'll wait here by the edge."];
  I18N_BANKS["en"].ACTIONS.edgePeek = ["Just peeking out to see you!"];
  I18N_BANKS["ja"].ACTIONS.edgeDock = ["ここで寄り添って待ってるね。"];
  I18N_BANKS["ja"].ACTIONS.edgePeek = ["ひょこっ、元気にしてる？"];
  I18N_BANKS["ko"].ACTIONS.edgeDock = ["여기 기대서 기다릴게."];
  I18N_BANKS["ko"].ACTIONS.edgePeek = ["빼꼼! 잘하고 있어?"];

  function defaultPool(cat, sub, lang = currentLang) {
    if (lang === "en" || lang === "ja" || lang === "ko") {
      const localized = I18N_BANKS[lang]?.[cat];
      if (sub !== undefined && localized?.[sub]) return localized[sub];
      if (sub === undefined && Array.isArray(localized)) return localized;
    }
    const base = { ZONES, ACTIONS, SNACKS, AMBIENT, QUOTA_QUIPS, FORTUNES }[cat];
    const result = sub !== undefined ? base?.[sub] : base;
    return lang === "zh-TW" ? toTrad(result) : result;
  }
  function getPool(cat, sub) {
    const key = categoryNames[cat] + (sub === undefined ? "" : "." + sub);
    const override = customDialogues[currentLang]?.[key];
    if (Array.isArray(override) && override.length) return cat === "FORTUNES" ? override.map(parseFortune) : override;
    return defaultPool(cat,sub);
  }
  function clipDefault(clip, lang) {
    const mapping = { drag:["ACTIONS","drag"], click_happy:["ZONES","head"], click_shy:["ZONES","face"],
      click_tickle:["ZONES","body"], click_tsundere:["ACTIONS","tsundere"], click_wave:["ACTIONS","wakeUp"],
      eat_token:["SNACKS","token"], move_step:["ACTIONS","strollStart"], turn:["AMBIENT","idle"], idle:["AMBIENT","idle"] };
    if (mapping[clip]) return defaultPool(mapping[clip][0],mapping[clip][1],lang);
    const state = clip.replace(/^work_/,"");
    return [global.HAKIMI_I18N?.getPack(lang)?.work?.[state] || clip];
  }
  const clipIds = ["idle","click_happy","click_shy","click_tickle","click_tsundere","click_wave","drag","eat_token","move_step","turn","work_think","work_tool","work_wait","work_result","work_success","work_error"];
  function catalog(lang = currentLang) {
    const pack = global.HAKIMI_I18N?.getPack(lang) || {};
    const labels = pack.persona?.labels || {}, entries = [];
    function add(id,group,lines,kind="text",label) {
      if (!Array.isArray(lines) || !lines.length) return;
      const texts = kind === "fortune" ? lines.map(v=>`${v.tag} | ${v.text}`) : lines.slice();
      entries.push({ id,group,kind,label:labels[id] || label || id.split(".").slice(1).join(".") || id,lines:texts });
    }
    for (const cat of ["ZONES","ACTIONS","SNACKS","AMBIENT","QUOTA_QUIPS"]) {
      const group = categoryNames[cat];
      for (const sub of Object.keys({ ZONES,ACTIONS,SNACKS,AMBIENT,QUOTA_QUIPS }[cat])) add(group+"."+sub,group,defaultPool(cat,sub,lang),"text",pack.snacks?.[sub]?.short || pack.snacks?.[sub]?.name);
    }
    add("fortunes","fortunes",defaultPool("FORTUNES",undefined,lang),"fortune");
    for (const clip of clipIds) add("clips."+clip,"clips",clipDefault(clip,lang),"text",pack.clips?.[clip] || clip);
    for (const [key,value] of Object.entries(pack.toast || {})) if(typeof value==="string") add("ui.toast."+key,"messages",[value],"text",value.replace(/\{[^}]+\}/g,"…").slice(0,32));
    for (const [key,value] of Object.entries(pack.work || {})) if(typeof value==="string") add("ui.work."+key,"work",[value],"text",value);
    for (const [key,value] of Object.entries(pack.specialActions || {})) if(value?.bubble) add("ui.specialActions."+key+".bubble","special",[value.bubble],"text",value.name || value.title || key);
    return entries;
  }
  function setCustom(data) {
    const clean = {};
    for (const lang of ["zh-CN","zh-TW","en","ja","ko"]) {
      const valid = new Set(catalog(lang).map(v=>v.id)), values = {};
      for (const [key,lines] of Object.entries(data?.[lang] || {})) {
        if (valid.has(key) && Array.isArray(lines)) {
          const filtered=lines.filter(v=>typeof v==="string" && v.trim()).map(v=>[...v.trim()].slice(0,240).join("")).slice(0,100);
          if(filtered.length) values[key]=filtered;
        }
      }
      clean[lang]=values;
    }
    customDialogues=clean; bags.clear();
  }

  function countTotalLines() {
    let n = 0;
    for (const arr of Object.values(ZONES)) n += arr.length;
    for (const arr of Object.values(ACTIONS)) n += arr.length;
    for (const arr of Object.values(SNACKS)) n += arr.length;
    for (const arr of Object.values(AMBIENT)) n += arr.length;
    for (const arr of Object.values(QUOTA_QUIPS)) n += arr.length;
    n += FORTUNES.length;
    return n;
  }

  global.HAKIMI_DIALOGUE = {
    ZONES,
    ACTIONS,
    SNACKS,
    AMBIENT,
    QUOTA_QUIPS,
    FORTUNES,
    setLang,
    getLang,
    setName(value) { characterName = typeof value === "string" ? value : ""; },
    setCustom, catalog, formatName, parseFortune,
    pickClip(clip) {
      return pick("clip:"+clip,customDialogues[currentLang]?.["clips."+clip] || clipDefault(clip,currentLang));
    },
    uiLine(key,fallback,vars) {
      const lines=customDialogues[currentLang]?.["ui."+key];
      return lines?.length ? formatName(pick("ui:"+key,lines),vars) : fallback;
    },
    pick,
    pickZone(zone) {
      const list = getPool("ZONES", zone) || ZONES[zone] || ZONES.body;
      return pick("zone:" + zone, list);
    },
    pickAction(act) {
      const list = getPool("ACTIONS", act) || ACTIONS[act] || getPool("AMBIENT", "idle") || AMBIENT.idle;
      return pick("act:" + act, list);
    },
    pickSnack(flavor) {
      const list = getPool("SNACKS", flavor) || SNACKS[flavor] || SNACKS.token;
      return pick("snack:" + flavor, list);
    },
    pickAmbient() {
      const h = new Date().getHours();
      const key = h < 5 ? "lateNight" : h < 12 ? "morning" : h < 18 ? "afternoon" : h < 23 ? "evening" : "lateNight";
      const idlePool = getPool("AMBIENT", "idle") || AMBIENT.idle;
      const timePool = getPool("AMBIENT", key) || AMBIENT[key];
      return Math.random() < 0.7 ? pick("amb:idle", idlePool) : pick("amb:time:" + key, timePool);
    },
    pickTimeGreeting() {
      const h = new Date().getHours();
      const key = h < 5 ? "lateNight" : h < 12 ? "morning" : h < 18 ? "afternoon" : h < 23 ? "evening" : "lateNight";
      const pool = getPool("AMBIENT", key) || AMBIENT[key];
      return pick("greet:" + key, pool);
    },
    pickQuotaQuip(pct) {
      if (typeof pct !== "number") return "";
      const key = pct < 20 ? "low" : pct < 50 ? "mid" : "high";
      const pool = getPool("QUOTA_QUIPS", key) || QUOTA_QUIPS[key];
      return pick("q:" + key, pool);
    },
    pickFortune() {
      const pool = getPool("FORTUNES") || FORTUNES;
      return pick("fortune", pool);
    },
    totalLines: countTotalLines(),
  };
  if (typeof module === "object" && module.exports) module.exports = global.HAKIMI_DIALOGUE;
})(typeof window !== "undefined" ? window : globalThis);
