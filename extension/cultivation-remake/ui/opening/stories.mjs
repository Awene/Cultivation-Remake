import { 大境界 } from '../../lib/balance/prices.mjs';
import { icon } from './icons.mjs';

// 封存按序号读取，新增模板追加在末尾。仅作者明确标为“剧情开局”的条目进剧情页。
// 可选 requires 示例：{races:['妖族'], sexes:['女'], realms:['炼气','筑基'],
//   rooted:true, homes:{loc_fj_04_005:'松津城'}, domains:{'04':'辰州'}}。不同条件须同时满足，同一项内任选。
// cultivator 只区分凡人与修士。local 从所选故乡的某处起步，id 仅作预设默认故乡。
// 身份用现有的人物.身份称谓数组，不由开篇或身世文本反推。
// 旧卡正文取自 tavern_helper_template-main/src/自定义开局/config/stories.ts 的 body。
// 通用篇只写局部场景，不预定故乡地貌、门派组织或开智条件。机缘由玩家在开篇后决定。
export const stories=[
  {name:'雪谷巡山',category:'剧情开局',art:'snow',tag:'剑脉巡山，冰崖遇伏',roles:['天玄剑宗飞雪剑脉弟子'],
    requires:{homes:{loc_fj_04_001:'天玄剑宗'},cultivator:true},
    id:'loc_fj_04_001',spot:'剑麓外山雪谷',date:[7217,12,6,'申时',6600],
    text:[
      '冬末，剑麓外山又落了一场雪。',
      '你随飞雪剑脉脉主韩映雪巡查东线。去时还能看清石阶两旁的界桩，待从谷底折返，风卷着碎雪横过山道，近处的一根也只露出寸许的红漆。',
      '转过冰崖，韩映雪忽然停了步。你循着她的目光望去，前头几级石阶上，积雪被人拂得干干净净。一名穿绿绮短衫的修士正坐在阶上，低头倒靴子里的雪。',
      '“韩脉主。”那人抬起头来，朝你二人笑了一笑，“可算等着了。”',
      '他提好靴子站了起来。绿袖一扬，袖口的白鹿纹在雪光里一闪，一面灵盾已横在石阶当中。扑面而来的风雪骤然一歇，盾沿抵着两侧冰壁，连一人侧身而过的空隙也没留下。',
      '韩映雪的手按上剑柄，目光却越过那人的肩头，落在了更高处的拐弯上。',
    ].join('\n')},
  {name:'萍水仙缘',category:'标准开局',art:'inn',tag:'客店拼桌，残图指路',roles:['散修'],mortalRoles:['旅人'],
    local:true,id:'loc_fj_04_005',spot:'客店',date:[7156,11,12,'酉时',0],
    text:[
      '客店正逢换班，柜台前堆着卸下来的行李，伙计抱着一摞碗碟在人缝里穿行。你所在的方桌还空着半边，一位背旧布囊的修士过来问了声，便在对面落座。',
      '那人没有点饭，只向伙计要了一盏灯。他从布囊里取出一张磨薄的旧图，用杯底压平卷角，先看图，再看窗外，眉头越皱越紧。图上大半字迹已被水渍浸坏，唯独一个三道短横围成的记号还很清楚。',
      '“这里原先是不是有座卖药的院子？”他忽然问你。柜台后的掌柜听见，隔着人群答了一句：“早关了。钥匙倒还在，可谁也不愿替那家看门。”',
      '修士正要细问，门外有人急急唤他的姓。他回头望了一眼，脸色微变，将旧图折回，只撕下画着记号的一角压在灯旁：“我今夜得走。若你肯替我问问院子的旧主人，下次回来，我拿一册修行手记换消息。”',
      '布帘落下，桌对面已经空了。掌柜走过来收杯子，看见那片纸，手却停在半空：“他给你的？……你先别忙着答应，我有件事得说在前头。”',
    ].join('\n')},
  {name:'自由开局',category:'自由开局',art:'jade',tag:'自拟',roles:[],
    id:'loc_fj_04_004',spot:'码头',date:[7217,1,1,'辰时',0],text:''},
  {name:'劫后余途',category:'标准开局',art:'chapter-embers',focus:45,banner:71,tag:'旧宅成灰，暗号重现',roles:['散修'],mortalRoles:['避难客'],
    local:true,spot:'客店后厢',date:[7188,7,22,'寅时',0],
    text:[
      '客店后院的偏房很窄，一张床、一只掉漆木柜，桌腿底下垫着半片碎瓦。你抵达时只租了三日，行李至今没有摊开，带来的包袱仍放在随时能够取走的位置。',
      '旧居遇袭那夜的细节总在安静时浮上来。院门先被人从里面打开，随后护阵才熄灭，火是最后才烧起来的。带头的袭击者没有搜寻财物，而是径直去了存放旧卷的屋子。你辗转脱身，只记清了对方衣角的一枚残缺印记。',
      '桌上摊着你反复描过的印记。白日问过的几家铺子都说没见过，最后那位卖旧货的老板却在看清图样后匆匆收了摊，连已经谈好的生意也不肯做了。',
      '更鼓刚过，门外响起极轻的摩擦声。有人从门缝底下塞进一张折纸，随即便是脚步离开的声音。纸角用朱砂描了半只蝶翼，恰好与你画的那一半合成一对。纸上没有署名，只写着一句旧日同伴之间才会使用的暗号，末尾另添了六个字。',
      '“后门，不要点灯。”',
      '隔壁房客翻了个身，床板吱呀作响。后院那扇平常上锁的小门，此刻被风推开一线，门外看不见人。',
    ].join('\n')},
  {name:'旧梦问道',category:'标准开局',art:'chapter-dream',focus:27,tag:'梦中残句，讲席问师',roles:['散修'],mortalRoles:['听讲人'],
    local:true,spot:'讲经台下',date:[7301,3,3,'卯时',0],
    text:[
      '这些时日，你总梦见同一间讲堂。窗格缺了一角，案上的铜灯倾向左侧，有人背对着你写下一行口诀。每次将要看清那人的面容，梦便断了，只剩最后半句话留在记忆里。',
      '今日，坊间有修士设席讲法。你赶到时蒲团已经坐满，只在廊柱后寻到一个空位。主讲的老修士展开一卷残本，讲到灵力回转之处时停了停，解释原卷有缺，这一段只能按前后文推补。',
      '他念出的前半句，竟与梦中一字不差。而那段被他略过的口诀，此刻也清清楚楚地浮上你的心头。你低声跟着念了几个字，旁人尚未留意，台上的戒尺却突然落了下来。',
      '“柱子后面的道友，请再说一遍。”',
      '满堂目光转向你。老修士拨开残卷，从夹层里取出一张发黄的拓片，拓片上的字迹与你梦里见过的笔画极像。他将那几个字低低念了一遍，放下拓片，走到廊柱前，郑重地向你行了一礼。',
      '“这不是坊间流传的补本。”他压低声音，示意身边弟子暂且关门，“教你这句话的人，如今在哪里？”',
    ].join('\n')},
  {name:'笼中奇货',category:'标准开局',art:'chapter-keys',focus:48,tag:'暗市落槌，买主递钥',roles:['暗市囚徒'],
    local:true,spot:'暗市地窖',date:[7246,10,3,'戌时',0],
    text:[
      '醒来时，你已被困在一座铁笼中。笼外罩着黑布，四角各贴了一道符。隔着布缝，依稀能看见地上锁灵阵的纹路。',
      '帷幕后人声嘈杂。拍卖师将你称作今夜最后一件奇货。黑布一掀，台下的目光便齐齐落在你身上，价码也在一次次举牌中被推高。',
      '最终，角落里一位始终隐在兜帽下的人报出无人再敢跟进的数字。木槌落下，黑布重新垂了下来。',
      '过了许久，笼外只剩下两个人低声交谈。一个清点完灵石，嘱咐了几句催动契书的法子，便收拾东西走了。另一个俯下身，掀起黑布一角，将一串钥匙送进笼来。',
      '“左边那把，能解开第一层禁制。”那人将契书折好，收进袖中，“别急着把我当主人。先让我听听，你打算如何换回自己的自由？”',
    ].join('\n')},
  {name:'尘世一隅',category:'标准开局',art:'chapter-errand',focus:35,banner:22,tag:'街坊相托，绕路送匣',roles:['账房帮工'],requires:{cultivator:false},
    local:true,spot:'临街账房',date:[7222,5,18,'巳时',0],
    text:[
      '街口的木牌被伙计翻到“开市”那面，沿街铺子陆续卸下门板。裁衣铺把改好的衣裳挂到檐下，修锅匠敲着一口裂锅试音，两家摊贩为谁多占了半尺地方争了几句，又被送货车的铃声打断。',
      '你借住的小屋就在这条街后面。平日替人抄契、记账，也帮熟客跑腿送物，所得刚够付房租与日用。桌上还压着昨日没算完的账，窗外便有人连着叫了三声你的名字。',
      '来的是隔壁开铺的阿婆。她平常说话慢吞吞，今日却连门槛都没跨稳，就把一只包着旧布的木匣放到桌上。匣子不大，铜锁擦得很亮，布角却沾着新鲜泥点。',
      '“替我送到街尾那家旧货铺，亲手交给柜台后的老板娘。赶在打烊前送到，回来我把上回欠你的工钱一并结了。”说完，她又特意叮嘱，绕后巷走，别从正街过去。',
      '你还没来得及问缘由，外面忽然有人打听她的铺子。阿婆脸上的笑僵了一瞬，伸手将窗扇掩上半边。“只是有人跟我争一件旧物……你若不愿接，我再找别人。”',
      '木匣留在桌沿，压住了半页账纸。街上传来的叫卖声仍和平常一样，门外问路的人却已经走近了。',
    ].join('\n')},
  {name:'问道之始',category:'标准开局',art:'chapter-disc',focus:10,banner:51,tag:'别院试灵，光纹初显',roles:['求道者'],requires:{realms:['凡人','炼气'],rooted:true},
    local:true,spot:'招生别院',date:[7203,1,5,'辰时',0],
    text:[
      '招生别院的门前排着长队。有人捧着引荐书反复默读，有人低声询问测试的规矩。门房依次核对姓名，将等候的人引入院中。你也在队伍里，等着参加灵根测试。',
      '正堂里，一面测灵盘摆在长案中央。应试者依次将手放上盘面，随着光纹明灭，负责记录的弟子将各人的灵根资质记入名册。有人听完结果喜形于色，也有人默默退到一旁。',
      '队伍渐渐缩短，考官终于叫到你的名字。你走到长案前，他指了指测灵盘中央：“将手放在这里，放松心神。”旁边的弟子提起笔，等着记录你的结果。',
      '你依言伸出手，掌心触到微凉的盘面。细密的光纹随即亮起，沿着刻痕缓缓流转，你的灵根资质开始显现。',
    ].join('\n')},
  {name:'续根机缘',category:'标准开局',art:'chapter-needles',focus:40,banner:47,tag:'看铺还情，银针续根',roles:['守铺人'],requires:{cultivator:false,rooted:false},
    local:true,spot:'旧铺里间',date:[7268,10,7,'亥时',0],
    text:[
      '街角那间旧铺已经关门多日。住在里面的落魄修士托你照看铺面，又请你跑了几趟腿，送一封信，取一包药，把门前被人挪走的石阶搬回原处。说好的酬劳一直没有给，他每次都说，再等两日。',
      '今夜，铺内终于亮起灯。你推门进去，见货架已经收空，柜台上只剩一只银针匣、一盏黑色小灯，还有两张被反复修改过的图纸。那修士换了件干净衣裳，正把最后一件行李扎紧。',
      '“我要走了，欠你的账不能再拖。”他让你坐下，把几日前替你测过的灵盘放到灯边。盘面仍旧沉寂，你身上没有能够引气的灵根，这一点他已经确认过。',
      '他把灵盘压在图纸一角，将图纸朝你展开。“我会一门接续灵根的法子。眼下少一味引灵材料。附近有位旧货商，手里或许有，但她不肯卖给我。你若愿意替我去谈，材料取回之后，我替你施术，算是还这份人情。”',
      '另一张纸上列着所需之物、施术后的休养安排与可能失败的代价。他把两张纸并排压好，将灯拨亮了些。“先看完，再问。那家铺子的买卖不好谈，你要是打算去，我先把她的规矩说清楚。”',
    ].join('\n')},
  {name:'仙子诱宠',category:'标准开局',art:'chapter-cakes',focus:39,banner:28,tag:'松下设饵，灵糕诱宠',roles:['山野散妖'],requires:{races:['妖族']},
    local:true,spot:'老松坡',date:[7246,4,23,'辰时',0],
    text:[
      '老松下有一块平整的大石，往常这个时辰，你总爱在上头晒一会儿太阳。今日却有人捷足先登，在你惯常歇脚的地方摆了一碟灵果糕。',
      '糕是才出笼的，白生生的花瓣里透出一点果肉的粉红。风一吹，甜香便往你这边飘。树后那位白衣仙子探出半张脸，见你望过来，连忙将手里的御兽环往袖中一藏。',
      '这已是她第三回来寻你了。头一回，她捧着本《驭兽要诀》，隔着老远学了半日鸟叫。第二回倒是学乖了，带了吃食来，可惜没等到你，尽数便宜了树上的松鼠。',
      '“今日的糕是我自己蒸的。”她蹲下身来，把碟子往你跟前推了推，“你若肯随我回去，往后天天都有。”',
      '松枝上窸窣一响。她抬头瞪了一眼，赶紧用袖子护住了碟子。',
      '“没你的份。前日那一碟还不够你吃的？”',
    ].join('\n')},
  {name:'守兽相候',category:'标准开局',art:'chapter-spring',focus:28,tag:'泉边久候，守兽引路',roles:['泉畔灵族'],requires:{races:['灵族']},
    local:true,spot:'灵泉畔',date:[7247,3,14,'卯时',0],
    text:[
      '自你有记忆以来，灵泉畔便卧着一头老兽。',
      '早些年，你问它从哪里来，它不答。问它守在这里做什么，它也不答。倒是每逢你说起想出去看看，它便慢吞吞地起身，往去路上一躺，任你说尽好话，也只肯挪一挪尾巴。',
      '今日破晓，泉边破天荒地空了。你等到晨光照进水底，才听见熟悉的踏水声。老兽浑身湿透，嘴里衔着一截断索，走近了，低头把它搁在你面前。',
      '索上缠着几缕尚未散尽的灵息。那气息你再熟悉不过，与你的本源一般无二。',
      '它走出几步，回头等你。见你仍望着那截断索，老兽低下头，轻轻叹了口气。水面倒映的兽首渐渐化作一张眉目温和的人脸。',
      '“往年你问我的那些话，如今都能答了。”那人弯腰拾起断索，“趁着还有些工夫，你想先听哪一桩？”',
    ].join('\n')},
  {name:'洞府遗珍',category:'标准开局',art:'chapter-grotto',focus:34,banner:60,tag:'封门初破，来客认主',roles:['洞府遗灵'],requires:{races:['物化生灵']},
    local:true,spot:'旧洞府',date:[7246,7,9,'午时',0],
    text:[
      '这座洞府已经沉寂太久。昔日主人留下的阵纹一层层熄灭，丹炉蒙尘，书架腐朽，只有你仍在最深处的石台上守着无人归来的岁月。',
      '日子一久，洞里的声响你都听熟了。石隙间的水滴落在炉盖上，每隔七八声，便有一滴沿着铜兽的下颌滚进炉膛。今日，那一滴水迟迟没有落下。',
      '洞府外层接连传来几声破阵的震响。石门开了一线，一名满身尘土的年轻修士提灯挤进密室。他举着灯绕石台走了两圈，脸上的喜色再也掩不住了。“竟是件无主的宝贝。”',
      '他腾出一只手，咬破了指尖。',
      '一滴鲜血悬在他指前，缓缓向你落下。他低声念起认主法诀，想让这件遗物从此归于自己——却不知道石台上的你，正清醒地审视着他的每一个动作。',
    ].join('\n')},
  {name:'精血养灵',category:'标准开局',art:'chapter-covenant',focus:28,banner:69,tag:'温养多年，炉前问名',roles:['随身器灵'],requires:{races:['物化生灵']},
    local:true,spot:'炼器室',date:[7246,1,12,'卯时',0],
    text:[
      '早些年，你是一件再寻常不过的法宝。斗法时被人祭起，平日里便收在丹田中温养。',
      '炼制你的那位修士性情谨慎。每逢温养，必先洗净双手，再取一滴精血，沿着器身的纹路细细抹匀。等炉里那炷香燃尽，她才肯收功。',
      '这些年，她倒养成了一个习惯。每到这时候，总要同你絮叨几句。起初说的是火候、用料，后来连隔壁送来的梅子太酸，徒弟背地里学她训人的口气，也都一件件说给你听。',
      '今晨，窗纸刚透亮，她又来温养你。说到那小徒弟昨日终于出了师，她笑了几声，指腹却久久停在最后一道纹路上。过了片刻，一缕暖意从你的器身深处透出来，轻轻抵住了她的指尖。',
      '“这些年……你一直听得见？”',
      '她静坐良久，转身从案角翻出一纸旧契，拂去炉灰，蘸了墨。笔尖将要落下，她又把契书掉了个头，连笔一道递到你面前。',
      '“这回，你的名字，你自己来写，好不好？”',
    ].join('\n')}
];

export function sexLabel(c){
  return c.yin===null?(c.yang===null?'无性征':'男'):(c.yang===null?'女':'双性人');
}

const categories=['剧情开局','标准开局','自由开局'];
const isFree=s=>stories[s.story].category==='自由开局';
export const storyArt=s=>stories[s.story].art||'cloud';
// 主图和圆图用 focus。横幅下缘有篇名和渐隐区，可以用 banner 单独取景。
export function storyCrop(a,wide=false){
  const y=wide ? a?.banner??a?.focus : a?.focus;
  return y==null?'':' style="object-position:40% '+y+'%"';
}
const roles=(s,a=stories[s.story])=>a.category==='自由开局'?[(s.freeIdentity??'').trim()].filter(Boolean):
  (!s.L&&a.mortalRoles)||a.roles||[];
export const storyIdentity=s=>roles(s).join('、')||'未设身份';
export function storyStart(s){
  const a=stories[s.story];
  return {id:isFree(s)||a.local?s.loc:a.id,spot:isFree(s)?s.spot.trim():a.spot};
}

// 目录、选择、回改、离页和建档共用条件。不从故乡别名、身世或立绘推断。
function requirements(s,a=stories[s.story]){
  const r=a.requires??{}, rules=[];
  function match(name,choices,value){
    if(choices)rules.push([name+'须为'+choices.join('或'),choices.includes(value)]);
  }
  match('种族',r.races,s.race);
  match('性别',r.sexes,sexLabel(s));
  match('境界',r.realms,大境界[Math.floor(s.L)]);
  if(r.cultivator!==undefined)rules.push([r.cultivator?'须为修士':'须为凡人',r.cultivator===!!s.L]);
  if(r.rooted!==undefined)rules.push([r.rooted?'须有灵根':'须无灵根',r.rooted===(s.mortalRoot!=='无灵根')]);
  if(r.domains)rules.push(['故乡须在'+Object.values(r.domains).join('或'),Object.hasOwn(r.domains,s.loc.slice(7,9))]);
  if(r.homes)rules.push(['故乡须为'+Object.values(r.homes).join('或'),Object.hasOwn(r.homes,s.loc)]);
  return rules;
}
const unmet=(s,a)=>requirements(s,a).filter(([,met])=>!met).map(([why])=>why);

// 每次捏人单独暂存，换模板保留各自的文字。只有当前选中的已确认文本参与封存。
const editors=new WeakMap();
function editor(s){
  if(!editors.has(s))editors.set(s,{draft:null,prose:new Map(),last:new Map()});
  return editors.get(s);
}
export const storyEditing=s=>editor(s).draft!==null;
function checkProse(text){
  if(typeof text!=='string'||!text.trim())throw Error('请先写下开篇');
  if(text.length>600)throw Error('开篇最多 600 字');
}
export function validateStory(s){
  if(!Number.isInteger(s.story)||!stories[s.story])throw Error('请选择开局故事');
  if(storyEditing(s))throw Error('请先暂存或取消改写');
  checkProse(s.prose);
  const invalid=unmet(s);
  if(invalid.length)throw Error('《'+stories[s.story].name+'》'+invalid.join('，')+'。请回开局故事重选。');
  if(s.freeIdentity!==undefined&&(typeof s.freeIdentity!=='string'||s.freeIdentity.length>40||(isFree(s)&&/[<>\r\n]/.test(s.freeIdentity))))
    throw Error('初始身份限 40 字以内的单行称谓');
}
export function applyStory(s,save){
  validateStory(s);
  save.人物[save.玩家名].身份=[...roles(s)];
}

function select(s,i){
  const state=editor(s);
  state.last.set(stories[s.story].category,s.story);
  state.prose.set(s.story,s.prose);
  state.previous=null;
  s.story=i;
  s.prose=state.prose.get(i)??stories[i].text;
}

// 仅进入开篇页与旧版迁移时回退。建档和当前版本校验不得替换玩家所选的故事。
export function ensureStory(s){
  const previous=s.story,state=editor(s);
  if(!stories[previous]||storyEditing(s)||!unmet(s).length)return;
  // 回退到随故乡起步的通用篇，不会因为刚好出生在辰州就拜入剑宗。
  const i=stories.findIndex(a=>a.category==='标准开局'&&a.local&&!a.requires);
  if(i<0)return;
  select(s,i);
  state.previous=previous;
}

const lock='<svg aria-hidden="true" class="ic" viewBox="0 0 24 24" stroke-width="1.5">'+
  '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>';
const inCategory=category=>stories.flatMap((a,i)=>a.category===category?[i]:[]);
const eligible=(s,category)=>inCategory(category).filter(i=>!unmet(s,stories[i]).length);

function storyPicker(s,esc){
  const current=stories[s.story],state=editor(s);
  const tabs=categories.map((category,index)=>{
    const empty=!stories.some(a=>a.category===category);
    return '<button type="button" data-a="story-category" data-v="'+index+'" aria-pressed="'+(current.category===category)+'"'+(empty?' disabled':'')+'>'+
      (empty?'':icon(['scroll','book','edit'][index]))+'<b>'+category+'</b>'+(empty?'<small>暂无</small>':'')+'</button>';
  }).join('');
  const count=eligible(s,current.category).length;
  const turn=(dir,title)=>'<button class="storyTurn" aria-label="'+title+'" type="button" data-a="story-turn" data-v="'+dir+'"'+(count<2?' disabled':'')+'>'+icon('prev')+'</button>';
  const body=isFree(s)?
    '<label class="storyByline">初始身份<input data-f="freeIdentity" maxlength="40" autocomplete="off" placeholder="选填，如玄药堂掌柜" value="'+esc(s.freeIdentity??'')+'"></label>':
    '<div class="storyNames" role="group" aria-label="开局模板">'+turn(-1,'上一篇可选故事')+
      '<button type="button" data-a="story-index" aria-haspopup="dialog"><span aria-live="polite">'+esc(current.name)+'</span>'+
      '<small>'+icon('book')+'选篇 · '+count+' 篇可选</small></button>'+turn(1,'下一篇可选故事')+'</div>'+
    '<span class="storyRole"><small>身份</small>'+esc(storyIdentity(s))+'</span>';
  const before=stories[state.previous],missing=before&&unmet(s,before);
  const notice=!before?'':missing.length?
    '《'+esc(before.name)+'》'+esc(missing.join('，'))+'，已改选《'+esc(current.name)+'》。原稿仍在本次试选中。':
    '<button type="button" data-a="story-choose" data-v="'+state.previous+'">可重新选用《'+esc(before.name)+'》'+icon('next')+'</button>';
  return '<section class="storyPicker"><div class="storylist" role="group" aria-label="开局类别">'+tabs+'</div>'+
    '<div class="storyLine">'+body+'</div>'+
    (notice?'<p class="storyNotice" role="status">'+notice+'</p>':'')+'</section>';
}

// 目录按可选性排序，序号始终指回原始模板。搜索、筛选与查看锁因不改变当前开局。
function catalog(s,category,{open,esc,modal,art}){
  const state=editor(s);
  const rows=inCategory(category).map(i=>{
    const a=stories[i],rules=requirements(s,a),missing=rules.filter(([,ok])=>!ok);
    const reason=(missing.length?missing:rules).map(([t])=>t).join('，');
    const chosen=i===s.story,locked=missing.length>0;
    const changed=(chosen?s.prose:state.prose.get(i)??a.text)!==a.text;
    const role=roles(s,a).join('、');
    const status=locked?lock+esc(reason):chosen?icon('check')+'当前开篇'+(reason?' · '+esc(reason):''):esc(reason||role);
    const key=[a.name,a.tag,a.spot,role,...rules.map(([t])=>t)].join(' ');
    const html='<button type="button" class="storyEntry" data-a="story-choose" data-v="'+i+'" aria-pressed="'+chosen+'"'+(locked?' disabled':'')+'>'+
      '<span class="storyMoon"><span><img alt="" width="72" height="72" loading="lazy"'+storyCrop(a)+' src="'+esc(art(a.art||'cloud'))+'"></span></span>'+
      '<span class="storyCopy"><b>'+esc(a.name)+(changed?'<em>改</em>':'')+'</b><span>'+esc(a.tag||role)+'</span><small>'+status+'</small></span></button>';
    return {html,key,locked,homeRequired:a.requires?.homes&&!Object.hasOwn(a.requires.homes,s.loc)};
  }).sort((a,b)=>Number(a.locked)-Number(b.locked));
  if(rows.length===1){
    const {html,homeRequired}=rows[0];
    const back=homeRequired?'<button type="button" class="storyHome" data-a="jump" data-v="4">'+icon('map')+'返回选择出生地'+icon('next')+'</button>':'';
    open(category+'选集','<div class="storySingle">'+html+back+'</div>');
    return;
  }
  open(category+'选集','<div class="storyIndex">'+
    '<div class="storyFilters"><label>'+icon('search')+'<input aria-label="查找开篇" type="search" name="find-story" autocomplete="off" placeholder="搜篇名、身份、条件…"></label>'+
    '<button type="button" aria-pressed="false" class="onlyStories">'+icon('check')+'只看可选</button>'+
    '<output aria-live="polite"></output></div>'+
    '<div class="storyLeaves" role="group" tabindex="0" aria-label="开篇目录"></div></div>');
  const search=modal.querySelector('.storyFilters input'),only=modal.querySelector('.onlyStories');
  const results=modal.querySelector('.storyLeaves'),total=modal.querySelector('.storyFilters output');
  function filter(){
    const q=search.value.trim(),hide=only.getAttribute('aria-pressed')==='true';
    const list=rows.filter(r=>(!hide||!r.locked)&&r.key.includes(q));
    total.textContent=list.length+' 篇';
    results.innerHTML=list.map(r=>r.html).join('')||'<p>没有相符的开篇，请换个词或查看全部。</p>';
    results.scrollTop=0;
  }
  only.onclick=()=>{only.setAttribute('aria-pressed',only.getAttribute('aria-pressed')!=='true');filter()};
  search.oninput=filter;
  filter();
}

// 段首留白仅用于阅读，开篇原文连同玩家自己的空行照常封存和写入聊天。
export function storyParagraphs(text,esc){
  return text.split(/\r\n?|\n/).map(line=>
    '<p'+(/^\s/.test(line)?' class="spaced"':'')+'>'+(line?esc(line):'<br>')+'</p>'
  ).join('');
}

export function renderStory(s,{locationText,dateText,loc,esc,btn}){
  const edit=storyEditing(s),text=editor(s).draft??s.prose,free=isFree(s);
  // 只读的 textarea 仍会选中文字，并且翻页手势会跳过表单控件。
  const passage=edit?
    '<textarea id="storyText" aria-label="开篇" aria-describedby="count" maxlength="600" rows="10" placeholder="写下你在此地遇见的第一件事……">\n'+esc(text)+'</textarea>':
    '<div id="storyText" class="storyReading">'+(text?storyParagraphs(text,esc):'<span>点「撰写开篇」，从故乡起笔。</span>')+'</div>';
  const actions=edit?
    btn('story-save',icon('check')+'暂存')+btn('story-cancel','取消')+(free?'':btn('story-reset','还原原文')):
    btn('story-edit',icon('edit')+(text?'改写开篇':'撰写开篇'))+
    (text!==stories[s.story].text&&editor(s).prose.has(s.story)?'<small class="storyChanged">已暂存</small>':'');
  const tools='<div class="wordcount"><span id="storyActions">'+actions+'</span>'+
    (edit?'<small id="count">'+text.length+' / 600</small>':'')+'</div>';
  return storyPicker(s,esc)+
    '<section class="manuscript" aria-label="开篇">'+
      '<div class="storyHead"><div class="storymeta"><span>'+icon('map')+esc(locationText())+'</span><span>'+esc(dateText())+'</span></div>'+
      (edit?'':tools)+'</div>'+passage+(edit?tools:'')+
    '</section>'+
    '<div class="storyLife"><div class="label"><h2>身世</h2><small id="bioCount">'+s.background.length+' / 300</small></div>'+
      '<textarea aria-label="身世" data-f="background" rows="3" maxlength="300" placeholder="选填。你从何处来，曾跟谁学艺，又为何踏上这条路？">\n'+esc(s.background)+'</textarea></div>'+
    '<p class="tip">'+(free?'自由开局从故乡写起。':(stories[s.story].local?'故事从故乡写起。':'故乡仍是'+esc(loc().domain+' · '+loc().name)+'。')+'改写开篇会保留身份和起点。')+'</p>';
}

export function bindStory(s,root=document){
  if(!storyEditing(s))return;
  const field=root.getElementById('storyText');
  field.oninput=()=>{
    editor(s).draft=field.value;
    root.getElementById('count').textContent=field.value.length+' / 600';
  };
}

export function handleStory(s,a,v,ctx){
  const {toast,render,modal}=ctx;
  const state=editor(s),current=stories[s.story];
  let focus='#storyText';
  switch(a){
    case 'story-index':
    case 'story-turn':
    case 'story-category':
    case 'story-choose':{
      if(storyEditing(s))return toast('请先暂存或取消改写');
      if(a==='story-index')return catalog(s,current.category,ctx);
      let i=Number(v);
      focus='[data-a="story-index"]';
      if(a==='story-category'){
        const category=categories[i];
        if(!inCategory(category).length)return;
        if(category===current.category){
          if(!isFree(s))catalog(s,category,ctx);
          return;
        }
        const list=eligible(s,category),last=state.last.get(category);
        if(!list.length)return catalog(s,category,ctx);
        i=list.includes(last)?last:list.find(k=>stories[k].local&&!stories[k].requires)??list[0];
        focus='[data-a="story-category"][aria-pressed=true]';
      }else if(a==='story-turn'){
        const list=eligible(s,current.category);
        if(list.length<2||![-1,1].includes(i))return;
        i=list[(list.indexOf(s.story)+i+list.length)%list.length];
        focus='[data-a="story-turn"][data-v="'+v+'"]';
      }
      if(!stories[i])return;
      const reasons=unmet(s,stories[i]);
      if(reasons.length)return toast('《'+stories[i].name+'》'+reasons.join('，'));
      if(modal?.open)modal.close();
      if(s.story===i)return;
      select(s,i);
      break;
    }
    case 'story-edit':
      if(storyEditing(s))return;
      state.draft=s.prose;
      break;
    case 'story-reset':
      if(!storyEditing(s)||isFree(s))return;
      state.draft=current.text;
      break;
    case 'story-cancel':
    case 'story-save':
      if(!storyEditing(s))return;
      if(a==='story-save'){
        try{checkProse(state.draft)}catch(e){return toast(e.message)}
        s.prose=state.draft;
        state.prose.set(s.story,s.prose);
        toast('开篇已暂存，本次开局切换模板时保留');
      }
      state.draft=null;
      focus='[data-a="story-edit"]';
      break;
    default:return;
  }
  render();
  const target=globalThis.document?.querySelector(focus);
  target?.focus({preventScroll:true});
  if(a==='story-save'||a==='story-cancel')target?.scrollIntoView({block:'nearest'});
}
