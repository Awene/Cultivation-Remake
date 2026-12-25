import { 人物工具定义 } from '../generate.mjs';
import { 可选穿搭, 抽取穿搭, 生成穿戴件, 穿搭概览, 试穿部位, 空款, 协调款式 } from '../outfit.mjs';
import { 款式范围, 生成元阴元阳 } from '../traits.mjs';
import { 装备回执 } from '../../equipment/generate.mjs';
import { 大境界, 品质系数 } from '../../balance/prices.mjs';

const el = id => document.getElementById(id);
const 状态 = { '': undefined, true: true, false: false, null: null };
for (const id of ['yin', 'yang']) {
  for (const [value, label] of [['', '省略'], ['true', '保有'], ['false', '已失'], ['null', '无']])
    el(id).add(new Option(label, value));
}
el('yin').value = 'true';
el('yang').value = 'null';
for (const key of 人物工具定义.function.parameters.properties.战斗倾向.items.enum)
  el('skill').add(new Option(key, key));

for (const [i,k] of 大境界.entries()) el('realm').add(new Option(k,i));
for (const [i,k] of Object.keys(品质系数).entries()) el('quality').add(new Option(k+'品',i));
el('realm').value = el('quality').value = '2';
const 部位 = 试穿部位;
const 标签 = x => x === null ? '无' : x ? '保有' : '已失';
const 选项 = id => el(id).value ? [el(id).value] : [];
let 人物, 当前, 方案;
const 选择 = () => Object.fromEntries([...el('gallery').querySelectorAll('select')]
  .filter(x => x.value).map(x => [x.name,x.value]));

function 试穿(款式 = 选择(), 上次) {
  方案 = 抽取穿搭(人物, Math.random, 款式, 上次);
  展示();
}
function 展示() {
  const L = Number(el('realm').value), Q = Number(el('quality').value);
  const 穿戴计划 = Object.fromEntries(部位.map(slot => [slot, { L, Q }]));
  const { 衣样, 成品 } = 生成穿戴件(人物, 穿戴计划, { 衣样:方案 });
  当前 = 衣样.衣物;
  el('worn').textContent = '试穿 ' + Object.keys(成品).length + ' 件';
  el('title').textContent = 穿搭概览(衣样,部位);
  el('style').textContent = [衣样.适用,衣样.风格,大境界[L]+' · '+Object.keys(品质系数)[Q]+'品'].join('　/　');
  el('palette').innerHTML = 衣样.色样.map(c => '<i style="background:#' + c + '"></i>').join('');
  衣样.色样.forEach((value, i) => document.querySelector('.cover').style.setProperty('--c' + i, '#' + value));
  el('pieces').innerHTML = 部位.map(slot => {
    const item = 成品[slot];
    if (当前[slot].空置) return '<div class="empty"><small>'+slot+'</small>'+当前[slot].分类+' · 空槽</div>';
    const { 名称, 描述, 词条, 五行, 子类 } = 装备回执(item);
    const essence = Object.entries(item.装备.五行精华).map(([k, v]) => k + ' ' + v).join('　');
    return '<details><summary><small>' + slot + '</small><div><b>' + 名称 + '</b><span class="kind">' + 当前[slot].分类 +
      '</span><p>' + 描述 + '</p></div></summary><div class="stats">' + 子类 + ' · ' + 五行 + '系　｜　' + essence +
      词条.map(x => '<p>' + x.描述 + '</p>').join('') + '</div></details>';
  }).join('');
}

function 刷新(e) {
  e?.preventDefault();
  const 体质 = 生成元阴元阳({ 元阴:状态[el('yin').value], 元阳:状态[el('yang').value] });
  const 生平 = 选项('bio');
  人物 = { 体质, 生平, 战斗倾向:选项('skill') };
  const 范围 = 款式范围(体质, 生平);
  el('info').textContent = '元阴' + 标签(体质.元阴) + ' · 元阳' + 标签(体质.元阳)
    + '　/　' + ({ 女款:'女款与通用', 男款:'男款与通用', 通用:'通用', 不限:'全部款式' })[范围];
  const 候选 = 可选穿搭(人物);
  const 保留 = 选择();
  el('count').textContent = Object.values(候选).flat().length + ' 种衣样';
  el('gallery').replaceChildren(...部位.map(slot => {
    const label = document.createElement('label');
    label.textContent = slot;
    const select = document.createElement('select');
    select.name = slot;
    select.add(new Option('随机',''));
    if (空款[slot]) select.add(new Option(空款[slot]+' · 空槽',空款[slot]));
    const 类别 = 候选[slot].map(x=>x.分类);
    for (const name of new Set(类别)) select.add(new Option(name+' · '+类别.filter(x=>x===name).length+' 款',name));
    if (保留[slot] && (类别.includes(保留[slot]) || 空款[slot]===保留[slot])) select.value = 保留[slot];
    label.append(select);
    return label;
  }));
  el('skirt').hidden = !候选.下装.some(x => x.分类 === '短裙');
  el('ankle').hidden = !候选.饰品.some(x => x.分类 === '脚链');
  el('leg').hidden = !候选.饰品.some(x => x.分类 === '腿带');
  el('dance').hidden = !候选.上装.some(x => x.分类 === '舞衣');
  设置(保留);
}
function 设置(款式, 优先) {
  const 下拉框 = [...el('gallery').querySelectorAll('select')];
  for (const x of 下拉框) x.value = 款式[x.name] ?? '';
  const 选中 = 协调款式(选择(),优先);
  const 调整 = [];
  for (const x of 下拉框) {
    const 新值 = 选中[x.name] ?? '';
    if (x.value !== 新值) 调整.push(x.name+'改为'+(新值 || '随机'));
    x.value = 新值;
  }
  el('changed').textContent = 调整.length ? '已按搭配调整，'+调整.join('，')+'。' : '';
  试穿();
}
el('controls').onsubmit = 刷新;
el('controls').onchange = 刷新;
el('gallery').onchange = e => 设置(选择(),e.target.name);
el('realm').onchange = el('quality').onchange = 展示;
el('clear').onclick = () => 设置({});
el('skirt').onclick = () => 设置({上装:'短衫',下装:'短裙',袜装:'丝袜',足部:'高跟鞋'});
el('ankle').onclick = () => 设置({饰品:'脚链',足部:'裸足',袜装:'裸腿'});
el('leg').onclick = () => 设置({饰品:'腿带',袜装:'裸腿'});
const 拣 = (...款) => 款[Math.floor(Math.random()*款.length)];
el('dance').onclick = () => 设置({上装:'舞衣',下装:拣('流苏裙','舞裙','高开衩裙','纱裙'),
  足部:拣('舞鞋','细带鞋','裸足'),袜装:'裸腿',饰品:'飘带'});
const 可选 = (部位,分类) => 可选穿搭(人物)[部位].some(x=>x.分类===分类);
el('train').onclick = () => 设置({上装:可选('上装','绷带裹胸')?'绷带裹胸':'无袖衫',下装:拣('短裤','紧身裤','束腿裤'),足部:拣('布鞋','短靴','裸足'),袜装:'裸腿'});
el('night').onclick = () => 设置({上装:'紧身衣',下装:'紧身裤',内衣:可选('内衣','无痕内衣')?'无痕内衣':'内衫',足部:'短靴'});
el('swap').onclick = () => 试穿(Object.fromEntries(部位.map(k=>[k,当前[k].分类])), 当前);
刷新();
