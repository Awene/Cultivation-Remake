import test from 'node:test';
import assert from 'node:assert/strict';
import { 人物工具定义, 生成人物 } from './generate.mjs';
import { 生成元阴元阳, 款式范围 } from './traits.mjs';
import { 可选穿搭, 生成穿戴件, 抽取穿搭, 空款, 协调款式 } from './outfit.mjs';
import { 衣橱 } from './wardrobe.mjs';
import { 抽配装品质 } from './loadout.mjs';
import { 生成装备, 登记装备, 装备工具定义 } from '../equipment/generate.mjs';
import { 穿戴部位 } from '../combat/items.mjs';
import { 读取配装 } from '../combat/equipment.mjs';

const base = { 姓名: '青竹', L: 2.2 };
const rng = (seed = 41) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const 女 = { 元阴: false, 元阳: null }, 男 = { 元阴: null, 元阳: false };
const 双 = { 元阴: true, 元阳: false }, 无 = { 元阴: null, 元阳: null };
const 计划 = Object.fromEntries(穿戴部位.map(位置 => [位置, { L: 2, Q: 2 }]));

test('男女款共用发簪分类，七类女款不进男款的试穿和单件生成', () => {
  const 男修={体质:男}, 女修={体质:女};
  const 分类 = p => new Set(Object.values(可选穿搭(p)).flat().map(x=>x.分类));
  const m=分类(男修), f=分类(女修);
  for (const 描述分类 of ['绷带裹胸','飘带','脚链','绷带','无痕内衣','面纱','长袜']) {
    assert.ok(!m.has(描述分类) && f.has(描述分类),描述分类);
    assert.throws(()=>生成装备({L:1,Q:1},{穿戴者:男修,描述分类}),/没有可用/);
    assert.ok(生成装备({L:1,Q:1},{穿戴者:女修,描述分类}).原款);
  }
  for (const set of [m,f]) {
    assert.ok(set.has('发簪') && !set.has('银簪') && !set.has('木簪'));
  }
  const 发簪=可选穿搭(男修).头部.filter(x=>x.分类==='发簪').map(x=>x.名称);
  assert.ok(发簪.includes('竹节木簪') && 发簪.includes('浮云银簪'));
  const 随机=rng();
  for (let i=0;i<32;i++) {
    const {装备}=生成装备({L:2,Q:2,位置:'袜装',适配对象:'甲'},{存档:{人物:{甲:男修}},随机});
    assert.match(装备.名称,/短袜$/);
  }
});

test('元阴元阳可省略，禁止手填性别、穿搭或无品阶的体质', () => {
  const fields = 人物工具定义.function.parameters;
  for (const key of ['元阴', '元阳']) {
    assert.deepEqual(fields.properties[key].type, ['boolean','null']);
    assert.ok(!fields.required.includes(key));
    assert.ok(!Object.hasOwn(装备工具定义.function.parameters.properties, key));
    for (const bad of [0, 'false', 'null', [], {}]) assert.throws(() => 生成人物({ ...base, [key]: bad }), /仅接受/);
  }
  assert.throws(() => 生成人物({ ...base, 体质: '女' }), /体质/);
  for (const key of ['性别', '穿搭', '衣样']) {
    assert.throws(() => 生成人物({ ...base, [key]: '女' }), /不接受/);
  }
});

test('全部显式组合原样保留，保有与已失共用选款范围，不影响五维', () => {
  const ref = 生成人物(base, { 随机: rng() }).人物;
  for (const 元阴 of [true, false, null]) for (const 元阳 of [true, false, null]) {
    const { 人物, 衣样 } = 生成人物({ ...base, 元阴, 元阳 }, { 随机: rng() });
    assert.equal(人物.体质.元阴, 元阴);
    assert.equal(人物.体质.元阳, 元阳);
    assert.deepEqual(人物.属性, ref.属性);
    assert.ok(!('性别' in 人物) && !('穿搭' in 人物) && !('衣样' in 人物));
    const 范围 = 元阴 === null ? (元阳 === null ? '通用' : '男款') : (元阳 === null ? '女款' : '不限');
    assert.equal(款式范围(人物.体质), 范围);
    const list = 可选穿搭(人物);
    for (const k of 穿戴部位) {
      if (衣样.衣物[k].空置) {
        assert.equal(衣样.衣物[k].分类,空款[k]);
        assert.ok(!人物.战斗配装.装备栏[k]);
      } else assert.ok(list[k].some(x=>x.分类===衣样.衣物[k].分类));
      if (衣样.衣物[k].原款) assert.ok(list[k].some(x=>x.名称===衣样.衣物[k].原款));
      assert.deepEqual(list[k], 衣橱[k].filter(x => 范围 === '不限' || x.适用 === 范围 || x.适用 === '通用'));
    }
  }
});

test('省略与 null 分开处理，单项输入按常规补齐，全部省略时只随机一次', () => {
  for (const 值 of [true, false]) {
    assert.deepEqual(生成元阴元阳({ 元阴: 值 }), { 元阴: 值, 元阳: null });
    assert.deepEqual(生成元阴元阳({ 元阳: 值 }), { 元阴: null, 元阳: 值 });
  }
  assert.deepEqual(生成元阴元阳({ 元阳: null }), { 元阴: true, 元阳: null });
  assert.deepEqual(生成元阴元阳({ 元阴: null }), { 元阴: null, 元阳: true });
  assert.deepEqual(生成元阴元阳(无, () => assert.fail()), 无);
  for (const [u, 范围] of [[0, '女款'], [0.5, '男款'], [0.999, '男款']]) {
    let n = 0;
    assert.equal(款式范围(生成元阴元阳({}, () => { n++; return u; })), 范围);
    assert.equal(n, 1);
  }
});

test('七个位置分开选款，成品都能登记并交给原战斗配装读取', () => {
  const 随机 = rng();
  for (const 款 of Object.values(衣橱)) {
    assert.equal(new Set(款.map(x=>x.名称)).size,款.length);
    for (const x of 款) {
      assert.match(x.描述,/^[^。]+。[^。]+。$/);
      assert.match(x.色样,/^[0-9a-f]{6}$/);
    }
  }
  for (let i=0;i<20;i++) {
    const 预选 = structuredClone(抽取穿搭({体质:双},随机,{},{},穿戴部位));
    const { 成品,衣样 } = 生成人物({ ...base, ...双 }, { 随机: rng(), 衣样:预选, 穿戴计划: 计划 });
    const 库 = {}, 背包 = {}, 装备栏 = {};
    for (const 位置 of 穿戴部位) {
      const 物 = 成品[位置].装备;
      const 款 = 衣橱[位置].find(x=>x.名称===衣样.衣物[位置].原款);
      assert.equal(款.分类,预选.衣物[位置].分类);
      if (物.描述.startsWith(款.灵材)) assert.ok(物.名称.endsWith(款.尾字[1]));
      else {
        assert.ok(物.描述.startsWith(款.分类));
        assert.ok(物.名称.endsWith(款.分类) || ['绷带裹胸','发簪','水晶鞋','束发玉环'].includes(款.分类));
      }
      assert.equal(物.名称, 衣样.衣物[位置].名称);
      assert.equal(物.描述, 衣样.衣物[位置].描述);
      assert.match(物.描述, /^[^。]+。[^。]+。$/);
      assert.equal(物.类型, 位置);
      assert.equal(物.品质, '玄');
      assert.equal(物.大境界, '筑基');
      assert.ok(!('性别' in 物) && !('适用' in 物) && !('分类' in 物));
      背包[位置] = 登记装备(库, 位置, 成品[位置]);
      装备栏[位置] = 位置;
    }
    assert.equal(读取配装(背包, { 装备栏 }, {}, 库).按槽.size, 7);
  }
});

test('乔装只换候选，保留元阴元阳。单件定制不受衣样限制', () => {
  for (const [体质, 经历, 款] of [[男, '男扮女装', '女款'], [女, '女扮男装', '男款']]) {
    const { 人物 } = 生成人物({ ...base, ...体质, 生平: [经历] });
    assert.equal(人物.体质.元阴, 体质.元阴);
    assert.equal(人物.体质.元阳, 体质.元阳);
    assert.ok(Object.values(可选穿搭(人物)).flat().every(x => x.适用 === 款 || x.适用 === '通用'));
  }
  const 定制 = { 名称: '青玉高跟鞋', 描述: '靴跟是一截青玉。', 攻击动作: { 近身: '鞋跟踢刺' } };
  const 特例 = 生成穿戴件({ 体质: 男 }, { 足部: { ...计划.足部, ...定制 } });
  assert.deepEqual(Object.keys(特例.成品), ['足部']);
  for (const k of Object.keys(定制)) assert.deepEqual(特例.成品.足部.装备[k], 定制[k]);
});

test('同一组分类可交叉抽取不同单品，短裙、丝袜和高跟鞋实际入库并参战', () => {
  const 款式 = { 上装:'短衫', 下装:'短裙', 袜装:'丝袜', 足部:'高跟鞋' };
  const 随机 = rng(17), 组合 = new Set();
  const 样本 = Object.fromEntries(Object.keys(款式).map(k=>[k,new Set()]));
  for (let i=0;i<40;i++) {
    const { 人物:p, 物品库, 衣样 } = 生成人物({...base,...女,生平:[]},{随机,款式});
    const 配装 = 读取配装(p.持有.装备,p.战斗配装,{},物品库,p.修炼进度.大境界);
    for (const [k,v] of Object.entries(款式)) {
      const id=p.战斗配装.装备栏[k];
      assert.ok(配装.已装备.has(id));
      assert.equal(衣样.衣物[k].分类,v);
      assert.equal(物品库[id].名称,衣样.衣物[k].名称);
      样本[k].add(物品库[id].名称);
    }
    组合.add(Object.keys(款式).map(k=>衣样.衣物[k].名称).join('/'));
  }
  for(const 款 of Object.values(样本)) assert.ok(款.size>=3);
  assert.ok(组合.size>=25);
  const 试穿 = 上次=>生成穿戴件({体质:女},计划,{随机:()=>0,衣样:抽取穿搭({体质:女},()=>0,款式,上次)}).衣样;
  const 前 = 试穿(), 后 = 试穿(前.衣物);
  for (const k of Object.keys(款式)) assert.notEqual(前.衣物[k].原款,后.衣物[k].原款);
  assert.throws(()=>抽取穿搭({体质:男},随机,款式),/不可用的款式/);
  assert.throws(()=>生成人物({...base,款式}),/不接受/);
});

test('自然搭配不锁整套，副件不额外抽地、天品，武器支持对应攻击方式',()=>{
  const 随机=rng(133), 组合=new Set(), 武器=new Set();
  for(let i=0;i<100;i++){
    const 战斗倾向=[['炼体'],['御物'],['炼体','御物']][i%3];
    const {人物:p,物品库,成品}=生成人物({...base,...女,战斗倾向,同阶实力:'致命',生平:[]},{随机});
    const 兵=物品库[p.战斗配装.装备栏.武器一];
    武器.add(兵.子类);
    if(战斗倾向.includes('炼体')) assert.ok(兵.攻击动作.近身);
    if(战斗倾向.includes('御物')) assert.ok(兵.攻击动作.御物);
    assert.ok([3,4].includes(Object.keys(成品).length));
    if (!成品.足部) assert.ok(衣橱.饰品.some(x=>x.分类==='脚链' && x.名称===成品.饰品.原款));
    组合.add([成品.上装,成品.下装,成品.足部??成品.饰品].map(x=>x.装备.名称).join('/'));
    for(const k of ['头部','外套','袜装','内衣']) if(成品[k]) assert.match(成品[k].装备.品质,/^[凡黄玄]$/);
  }
  assert.ok(组合.size>60);
  assert.ok(武器.size>=6 && 武器.has('乐器'));
});

test('已有人物和玩家别名的单件自动配装过滤女款，普通商店保留全池', () => {
  const 随机 = rng();
  const 模式 = [['下装','法衣'],['足部','常服'],['足部','刀剑'],['袜装','常服']];
  for (const [位置, 子类] of 模式) {
    const spec = { L: 2, Q: 1, 位置, 子类 };
    const 女装 = /长裙|高跟鞋|罗袜|刃跟鞋/;
    const 存档 = { 人物: { 青竹: { 体质: 男 } } };
    let seen = false;
    for (let i = 0; i < 50; i++) {
      const item = 生成装备({ ...spec, 适配对象: i % 2 ? '玩家' : '青竹' }, { 随机, 存档, 玩家名: '青竹' });
      assert.doesNotMatch(item.装备.名称, 女装);
      if (女装.test(生成装备(spec, { 随机 }).装备.名称)) seen = true;
    }
    assert.ok(seen);
  }
});

test('按战斗倾向次序及生平加权，真值变化不改变同种子穿搭', () => {
  const count = opts => Array.from({ length: 200 }, (_, i) => 抽取穿搭({ 体质: 女, ...opts }, () => (i + 0.5) / 200).风格);
  const attack = xs => xs.filter(x => x === '重装' || x === '武修').length;
  assert.ok(attack(count({ 战斗倾向: ['炼体', '幻术'] })) > attack(count({ 战斗倾向: ['幻术','炼体'] })));
  assert.ok(count({ 生平: ['家境富裕'] }).filter(x => x === '华贵').length > count({}).filter(x => x === '华贵').length);
  assert.deepEqual(count({}), count({ 体质: { 元阴: true, 元阳: null } }));
});

test('女修随机配装偏轻，常年披甲偏轻甲，手选重甲与战盔仍然可用',()=>{
  function 分布(体质,战斗倾向=[],生平=[]) {
    const 统计={重甲:0,轻甲:0,绷带裹胸:0,紧身衣:0};
    const 随机=rng(203);
    for(let i=0;i<1000;i++) {
      const {衣物}=抽取穿搭({体质,战斗倾向,生平},随机);
      const k=衣物.上装.分类;
      if (Object.hasOwn(统计,k)) 统计[k]++;
      if (k!=='重甲') for (const v of Object.values(衣物)) assert.ok(!['战盔','战靴','甲裙'].includes(v.分类));
    }
    return 统计;
  }
  const 日常=分布(女),炼体=分布(女,['炼体']),披甲=分布(女,['炼体'],['常年披甲']);
  assert.ok(日常.重甲>0 && 日常.重甲<40 && 日常.重甲<分布(男).重甲);
  assert.ok(炼体.重甲<100 && 炼体.轻甲>炼体.重甲 && 炼体.绷带裹胸>日常.绷带裹胸);
  assert.ok(披甲.轻甲>披甲.重甲 && 披甲.重甲>炼体.重甲);
  const 指定={上装:'重甲',头部:'战盔',下装:'甲裙',足部:'战靴'};
  const {成品}=生成人物({...base,...女,生平:[]},{随机:rng(),款式:指定});
  for(const k of Object.keys(指定))assert.equal(成品[k].装备.子类,'重甲');
});

test('舞姬的舞裙和飘带各自选款，饰品占一格，不参与攻防',()=>{
  const 随机=rng(314),搭配=new Set(),舞裙=new Set();
  for(let i=0;i<24;i++) {
    const 款式={上装:'舞衣',饰品:'飘带'};
    const {人物:p,衣样,物品库}=生成人物({...base,...女,生平:['舞姬']},{随机,款式});
    const 配装=读取配装(p.持有.装备,p.战斗配装,{},物品库,p.修炼进度.大境界);
    const id=p.战斗配装.装备栏.饰品一;
    assert.equal(配装.已装备.get(id),'饰品一');
    assert.equal(配装.饰品.length,1);
    assert.equal(物品库[id].子类,'佩饰');
    assert.equal(物品库[id].名称,衣样.衣物.饰品.名称);
    assert.ok(!配装.战斗装备.some(x=>x.类型==='饰品'));
    assert.match(物品库[id].品质,/^[凡黄玄]$/);
    搭配.add(衣样.衣物.上装.原款+衣样.衣物.饰品.原款);
    舞裙.add(衣样.衣物.下装.分类);
  }
  assert.ok(搭配.size>=5 && 舞裙.size>=3);
});

test('裸腿留鞋，裸足同时留空袜装，空槽不补装也不占主件名额',()=>{
  for(const 足部 of ['细带鞋','裸足']){
    const 款式={上装:'舞衣',下装:'流苏裙',袜装:'裸腿',足部,饰品:'不佩戴'};
    const 穿戴计划={足部:{L:4,Q:4},袜装:{L:2,Q:0},饰品:{L:2,Q:0}};
    const {人物:p,成品,物品库}=生成人物({...base,...女,生平:[]},{随机:rng(),款式,穿戴计划});
    for(const k of ['袜装','饰品',...(足部==='裸足'?['足部']:[])]) {
      assert.ok(!成品[k] && !p.战斗配装.装备栏[k==='饰品'?'饰品一':k]);
      assert.ok(!Object.values(物品库).some(x=>x.类型===k));
    }
    assert.equal(!!成品.足部,足部!=='裸足');
  }
  const {衣物}=抽取穿搭({体质:女},rng(),{足部:'裸足',袜装:'过膝袜'});
  assert.ok(衣物.袜装.空置 && 衣物.足部.空置);
  for(const 武器 of [true,false]) {
    const 品质=抽配装品质(4,武器,()=>0.9999,true);
    assert.ok(!Object.hasOwn(品质,'足部'));
    assert.equal(Object.values(品质).filter(q=>q===4).length,2);
  }
});
