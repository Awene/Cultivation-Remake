import { 大境界, 品质系数, 熟练度倍率 } from '../../balance/prices.mjs';
import { 命中, 层级 } from '../../combat/rules.mjs';
import { 五维, 突破五维, 技艺读数, 修炼倍率, 参悟试算, 分解修正, 神识命中率 } from '../curves.mjs';
import { 生成人物根基, 天资档位 } from '../../character/talent.mjs';
import { 五行表 } from '../../equipment/essence.mjs';
import { 打坐试算, 境界历程, 灵根倍率, 界域浓度 } from '../cultivation.mjs';
import { 生成岁月 } from '../../character/age.mjs';
import { 生成人物 } from '../../character/generate.mjs';
import { 实力档位 } from '../../character/biography.mjs';
import { 配装概率 } from '../../character/loadout.mjs';

const el = id => document.getElementById(id);
const num = id => Number(el(id).value);
const fmt = n => n.toLocaleString('zh-CN', { maximumFractionDigits: 6 });
const rows = (list, marked) => list.map((row, i) => {
  const tag = i ? 'td' : 'th';
  return '<tr' + (i === marked ? ' class="selected"' : '') + '>' +
    row.map(t => '<' + tag + '>' + t + '</' + tag + '>').join('') + '</tr>';
}).join('');
const ranks = 大境界.slice(1);
for (const k of ranks) el('rank').add(new Option(k, k, k === '金丹', k === '金丹'));

function grow(start, points, potency) {
  let 属性 = { 根骨: start, 悟性: 8, 机敏: 8, 气感: 8, 神魂: 8 };
  const values = [start], gains = ['—'];
  for (const k of ranks.slice(1)) {
    const result = 突破五维(属性, k, { 根骨: points, 气感: 2, 悟性: 1, 机敏: 2 - points },
      { 维度: '根骨', 提升值: potency });
    属性 = result.属性;
    values.push(属性.根骨);
    gains.push('+' + result.洗髓所得);
  }
  return { values, gains };
}

function draw(lines) {
  const high = Math.ceil(Math.max(...lines.flat()) / 4) * 4;
  const x = i => 42 + i * 75, y = n => 174 - n / high * 152;
  const parts = ranks.map((k, i) => '<text x="' + x(i) + '" y="199" text-anchor="middle">' + k + '</text>');
  for (let j = 0; j <= 4; j++) {
    const n = high * j / 4;
    parts.push('<path stroke="#e4e7db" d="M38 ' + y(n) + 'h549"/><text x="27" y="' + (y(n)+4) + '" text-anchor="end">' + n + '</text>');
  }
  for (const i of [2,1,0]) {
    const c = ['var(--jade)', 'var(--amber)', 'var(--blue)'][i];
    const coords = lines[i].map((v, j) => x(j) + ',' + y(v)).join(' ');
    parts.push('<polyline fill="none" stroke="' + c + '" stroke-width="' + (i ? 2.4 : 3.3) + '" stroke-dasharray="' + ['none','7 5','2 4'][i] + '" points="' + coords + '"/>');
    lines[i].forEach((v, j) => parts.push('<circle cx="' + x(j) + '" cy="' + y(v) + '" r="4" fill="' + c + '" stroke="#fffef9"><title>' + ranks[j] + ' · ' + v + '</title></circle>'));
  }
  el('graph').innerHTML = parts.join('');
}

function attributes() {
  const own = grow(num('start'), num('bonus'), num('pill'));
  const base = grow(num('ref'), 1, 0).values;
  const same = grow(num('ref'), num('bonus'), num('pill')).values;
  const a = own.values;
  draw([a, base, same]);
  el('growth').innerHTML = rows([['境界', ...ranks], ['你的根骨', ...a], ['本次洗髓', ...own.gains],
    ['均衡', ...base], ['同投入', ...same]], 1);
  const first = a.findIndex((n, i) => n >= base[i]);
  const diff = a.at(-1) - same.at(-1);
  const last = diff === 0 ? '与同投入组持平' : '比同投入组' + (diff > 0 ? '高 ' : '低 ') + Math.abs(diff) + ' 点';
  el('catchup').textContent = (first < 0 ? '全程低于均衡组。' : ranks[first] + '时首次' + (a[first] === base[first] ? '追平均衡组。' : '超过均衡组。'))
    + '大乘时你的根骨为 ' + a.at(-1) + '，' + last + '。';
}

// 把试算的总分交给当前的对骰函数，只对照命中，不调用整轮战斗。
function chance({ L, B }, 熟练度) {
  const atk = { L, 技艺: { 炼体: 熟练度 } };
  const def = { L, 遁速: B * 60 / 50 };
  let n = 0;
  for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) {
    if (命中(atk, def, '近身', 0, a, b).结果 !== '未命中') n++;
  }
  return (n / 4).toFixed(2) + '%';
}

function skills() {
  const 大 = el('rank').value, 小 = el('stage').value;
  const stage = { 大境界: 大, 小境界: 小 };
  const B = 技艺读数(stage, 0).B;
  const { 成功率, 获取比例, 成功所得: perBook } = 参悟试算(num('wisdom'), num('book'), num('threshold'));
  const count = num('count');
  const buttons = [...document.querySelectorAll('.presets button')];
  for (const b of buttons) b.classList.toggle('active', +b.textContent === count);
  const counts = [...new Set([count, ...buttons.map(b => +b.textContent)])].sort((a, b) => a - b);
  const value = n => num('initial') + n * perBook;
  if (!Number.isSafeInteger(value(counts.at(-1)))) {
    el('total').textContent = '累计熟练度超出整数精度，请调低已有熟练度、每本技艺值或本数。';
    for (const k of ['metrics','sample','next']) el(k).replaceChildren();
    return;
  }
  const T = value(count);
  const current = 技艺读数(stage, T);
  el('metrics').innerHTML = [['参悟成功率',percent(成功率)], ['技艺获取比例',percent(获取比例)], ['每本成功所得',fmt(perBook)]].map(([k,n]) =>
    '<div>' + k + '<b>' + n + '</b></div>').join('');
  el('total').textContent = '技艺基数 ' + fmt(B * 熟练度倍率) + '　·　累计熟练度 ' + fmt(T);
  el('sample').innerHTML = rows([['本数','熟练度','判定分','威力加值','命中率'], ...counts.map(n => {
    const v = 技艺读数(stage, value(n));
    return [fmt(n), fmt(value(n)), v.判定分, '+' + fmt(v.威力加值), chance(v, value(n))];
  })], counts.indexOf(count) + 1);
  const next = 小 === '后期' ? ranks[ranks.indexOf(大)+1] : 大;
  const phase = { 前期:'中期', 中期:'后期', 后期:'前期' }[小];
  if (!next) {
    el('next').textContent = '已到大乘后期。继续积累熟练度仍可提升威力。';
    return;
  }
  const later = 技艺读数({ 大境界:next, 小境界:phase }, T);
  el('next').textContent = '保留 ' + fmt(T) + ' 点熟练度突破至' + next + phase +
    '，判定分 ' + current.判定分 + ' → ' + later.判定分 + '，威力加值 ' + fmt(current.威力加值) + ' → ' + fmt(later.威力加值) + '。';
}

const percent = x => (x * 100).toFixed(2) + '%';
function practice() {
  const { 打坐, 排毒 } = 修炼倍率({ 气感: num('sense'), 根骨: num('bone') });
  el('practice').textContent = '打坐效率 ' + percent(打坐) + '，排毒效率 ' + percent(排毒) +
    '。基础进度为 1% 的时长内，可修炼 ' + percent(打坐 / 100) + '，排出 ' + fmt(打坐 * 2 * 排毒) + ' 点丹毒。';
  const own = num('spirit'), other = num('defender'), start = Math.max(0, own - 2);
  const list = [['神魂', '净修正', '命中率', '比前一点']];
  let prev = start > 0 ? 神识命中率(start - 1, other) : 0;
  for (let i = 0; i < 6; i++) {
    const x = start + i;
    const value = 神识命中率(x, other);
    list.push([x, sign((x - other) / 5), percent(value), x ? '+' + ((value - prev) * 100).toFixed(2) + ' 个百分点' : '—']);
    prev = value;
  }
  el('spiritTable').innerHTML = rows(list, own - start + 1);
  const delta = (own - other) / 5;
  const { 整分, 进位概率 } = 分解修正(delta);
  el('fraction').textContent = '神魂净修正 ' + sign(delta) + '。' + (进位概率
    ? percent(进位概率) + ' 的概率按 ' + sign(整分 + 1) + ' 结算，其余按 ' + sign(整分) + ' 结算。'
    : '刚好是整数，直接结算。');
}
const sign = x => (x > 0 ? '+' : '') + fmt(x);

for (const k of 大境界) el('birthRank').add(new Option(k, k, k === '炼气', k === '炼气'));
for (const k of 天资档位) el('talentGrade').add(new Option(k, k));
for (const k of 五行表) el('element').add(new Option(k, k));

function birthOptions() {
  const L = 层级(el('birthRank').value, el('birthStage').value);
  return { L, 天资: el('talentGrade').value || undefined, 五行倾向: (L && el('element').value) || undefined };
}

function rollOne() {
  const p = 生成人物根基(birthOptions());
  const { 天资, 灵根, 体质, 先天属性, 属性 } = p;
  const { 寿元, 剩余寿命, 修炼进度, 推断 } = 生成岁月(p);
  el('lifespan').textContent = 寿元.年龄 + ' 岁，寿命 ' + 寿元.寿命 + ' 年，余寿 ' + 剩余寿命 + ' 年' +
    (p.境界.大境界 === '凡人' ? '' : '　·　修炼进度 ' + 修炼进度.修炼进度 + '%') +
    (推断.length ? '　·　' + 推断.join('、') : '');
  el('portrait').innerHTML = [['天资', 天资], ['灵根', 灵根.品阶], [体质.品阶, 体质.名称]]
    .map(([key, val]) => '<div>' + key + '<b>' + val + '</b></div>').join('');
  const bonus = Object.entries(体质.效果 ?? {}).map(([k, v]) => k + ' ' + v).join('、');
  el('passive').textContent = (灵根.品阶 === '未检测' ? '灵根待剧情检测' : 灵根.五行.join(' · ')) +
    '　／　' + (bonus || '无额外体质效果');
  const stat = (title, obj) => [title, ...五维.map(k => obj[k]), 五维.reduce((s, k) => s + obj[k], 0)];
  el('birthStats').innerHTML = rows([['五维', ...五维, '合计'], stat('先天', 先天属性), stat('当前', 属性)], 2);
}

function rollBatch() {
  const options = birthOptions();
  const roots = { 四灵根: 0, 三灵根: 0, 双灵根: 0, 单灵根: 0 };
  const bodies = { 凡体: 0, 灵体: 0, 道体: 0, 仙体: 0 };
  for (let i = 0; i < 1000; i++) {
    const r = 生成人物根基(options);
    if (options.L) roots[r.灵根.品阶]++;
    bodies[r.体质.品阶]++;
  }
  const chart = counts => '<p class="counts">' + Object.entries(counts).map(([k, n]) =>
    '<span>' + k + ' <b>' + n + '</b> 人</span>').join('') +
    '</p><div class="bar" aria-hidden="true">' + Object.values(counts).map(n => '<i style="width:' + n/10 + '%"></i>').join('') + '</div>';
  el('population').innerHTML = (options.L ? chart(roots) : '<p>灵根未检测 1,000 人</p>') + chart(bodies);
}

function resetTalent() {
  const mortal = el('birthRank').value === '凡人';
  el('birthStage').disabled = el('element').disabled = mortal;
  el('birthStage').selectedIndex = mortal ? -1 : Math.max(0, el('birthStage').selectedIndex);
  if (mortal) el('element').value = '';
  el('talentHint').textContent = mortal ? '凡人只抽取天资、体质和先天五维。' :
    '指定的五行必定入选。混沌单算一项。当前五维含突破加点，未计入洗髓丹。';
  el('population').replaceChildren();
  rollOne();
}
el('talent').onchange = resetTalent;
el('rollOne').onclick = rollOne;
el('rollBatch').onclick = rollBatch;

for (const [k, v] of Object.entries(界域浓度)) el('realm').add(new Option(k + ' · ' + v, k));
for (const [i, s] of 境界历程.entries()) if (i) el('trainingRank').add(new Option(s.大境界 + s.小境界, i));
const roots = Object.keys(灵根倍率);
for (const name of roots) el('trainingRoot').add(new Option(name, name, name === '四灵根', name === '四灵根'));

function meditation() {
  const 选中 = 境界历程[num('trainingRank')];
  const 品阶 = el('trainingRoot').value;
  const 灵根 = { 品阶, 五行: 五行表.slice(0, ['单灵根','双灵根','三灵根','四灵根','五灵根'].indexOf(品阶) + 1) };
  const 五行 = el('manual').value;
  const 时长秒 = num('days') * 86400;
  const 地点 = { 世界: el('realm').value };
  const 环境 = el('density').value === '' ? {} : { 灵气浓度: num('density') };
  const 表 = [['境界', '需求', '环境倍率', '修满年数']];
  let 当前;
  for (const s of 境界历程.slice(1).filter(x => x.小境界 === 选中.小境界)) {
    const { 大境界, 小境界, 标准心法 } = s;
    const 修炼进度 = { 大境界, 小境界, 修炼进度: 0, 丹毒: 100, 天谴: 0 };
    const 甲 = { 灵根, 修炼进度, 属性: { 气感: num('sense'), 根骨: num('bone') },
      运转功法: { 心法: 五行 ? '经' : null }, 持有: { 功法: ['经'] } };
    const 经 = { 类型: '心法', 五行, 大境界, 基础数值: { 修炼速度: 标准心法 } };
    const r = 打坐试算({ 地点, 人物: { 甲 }, 功法库: { 经 } }, { 人物: '甲', 时长秒 }, 环境);
    if (s === 选中) 当前 = r;
    表.push([大境界 + 小境界, s.需求, '×' + fmt(r.灵气.倍率), r.年进度 ? fmt(100 / r.年进度) : '—']);
  }
  const { 灵气, 心法, 进度增加, 排毒 } = 当前;
  el('manualHint').textContent = '灵根含' + 灵根.五行.join('、') + '。' +
    (五行 ? '同阶标准心法' + (心法.契合 ? '契合' : '不契合') : '未运转心法') + '，心法倍率为 ' + 心法.倍率 + '。';
  el('comparison').innerHTML = rows(表, 大境界.indexOf(选中.大境界));
  el('meditationStats').innerHTML = [[灵气.来源 + '浓度', 灵气.浓度], ['供需比', 灵气.供需比], ['修为进度', 进度增加]]
    .map(([k, v], i) => '<div>' + k + '<b>' + Number(v.toPrecision(4)) + (i === 2 ? '%' : '') + '</b></div>').join('');
  el('meditationResult').textContent = 选中.大境界 + 选中.小境界 + '打坐 ' + fmt(num('days')) + ' 天，最多排出 ' +
    fmt(排毒) + ' 点丹毒。' + (进度增加 === 100 ? '修为已满，等待突破。' : '该阶段基础寿命为 ' + fmt(选中.寿命) + ' 年。');
}

for (const [i,s] of 境界历程.entries()) {
  el('bioRank').add(new Option(i ? s.大境界 + s.小境界 : '凡人', i, i === 3, i === 3));
}
function biography() {
  if (!el('bioSeed').checkValidity()) return;
  let seed = num('bioSeed');
  const 随机 = () => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
  const s = 境界历程[num('bioRank')];
  const tags = el('bioTags').value.trim();
  const 生平 = tags === '[]' ? [] : tags ? tags.split(/[、,，]+/).map(x=>x.trim()).filter(Boolean) : undefined;
  const 关键词 = el('bioKeys').value.split(/[、,，]+/).map(x=>x.trim()).filter(Boolean);
  const k = el('bioSkill').value;
  el('bioArts').hidden=el('bioUnmatched').hidden=true;
  el('bioArtEffects').replaceChildren();
  try {
    const {人物:p,物品库,功法库,功法搭配,基准实力,配装档,主人档,伙伴搭配} = 生成人物({ 姓名:'陆长青', L:层级(s.大境界,s.小境界),
      同阶实力:el('bioPower').value, 战斗倾向:[k], 生平, 关键词 }, {随机});
    el('bioStats').innerHTML = [['同阶实力',p.同阶实力],[k+'熟练度',fmt(p.技艺.战斗类[k])],['灵石',fmt(p.持有.灵石)]]
      .map(([title,n])=>'<div>'+title+'<b>'+n+'</b></div>').join('');
    el('bioSummary').textContent = '陆长青　·　' + p.寿元.年龄 + ' 岁　·　' + (p.生平.join('、') || '无特殊经历');
    const equipped = new Map(Object.entries(p.战斗配装.装备栏).map(([slot,id])=>[id,slot]));
    el('bioGear').hidden=false;
    el('gearTitle').textContent='装备最高品质 · '+(实力档位[配装档] ?? '顶配')+'档';
    const grades = Object.keys(品质系数);
    const worn = [...equipped.keys()].map(id=>物品库[id].品质);
    const peak = Math.max(...worn.map(q=>grades.indexOf(q)));
    const count = worn.filter(q=>q==='天').length;
    const [凡,黄,玄,地,单天,双天] = 配装概率[配装档];
    el('gearPeak').textContent='本次 · '+(count ? count+' 件天品' : grades[peak]+'品');
    el('gearOdds').innerHTML=[凡,黄,玄,地,单天+双天].map((n,i)=>
      '<div style="--chance:'+n+'%" class="'+(i===peak?'picked':'')+'">'+grades[i]+'品<b>'+n+'%</b></div>').join('');
    const entries = [['随身物品与功法','境界','品质','类型 / 部位']];
    if (伙伴搭配.名称) {
      const {类别,名称}=伙伴搭配;
      const u=p.持有[类别][名称];
      entries.push([名称+'（'+u.成长.原型+'）',u.大境界??u.修炼进度.大境界,u.品质,(p.出战配置?'出战':'随行')+类别]);
    }
    let marked;
    for(const id of p.持有.功法) {
      const a=功法库[id];
      entries.push([a.名称,a.大境界,a.品质,a.类型]);
      const block=document.createElement('div'), title=document.createElement('strong');
      title.textContent=a.名称+' · '+a.品质+'品'+a.类型+' · '+(a.消耗 ?? (Object.values(p.运转功法).includes(id) ? '运转中' : a.类型==='阵法' ? '结阵' : '无消耗'));
      block.append(title);
      for (const line of 功法搭配.词条[id]) {
        const effect=document.createElement('p');
        effect.textContent=line;
        block.append(effect);
      }
      el('bioArtEffects').append(block);
    }
    el('bioArts').hidden=!p.持有.功法.length;
    el('bioArtsTitle').textContent='查看所学功法（'+p.持有.功法.length+' 门）'+
      (功法搭配.联动.length ? ' · '+功法搭配.联动.join(' → ') : '');
    el('bioUnmatched').hidden=!功法搭配.未匹配.length;
    el('bioUnmatched').textContent='未匹配的功法关键词　'+功法搭配.未匹配.join('、');
    for(const [id,a] of Object.entries(物品库)) {
      if(!equipped.has(id)) marked=entries.length;
      entries.push([a.名称,a.大境界,a.品质,equipped.get(id) ?? (a.类型==='典籍'?'未读':'仅持有')]);
    }
    el('bioInventory').innerHTML=rows(entries,marked);
    el('bioResult').textContent='基准实力「'+基准实力+'」，生平修正后为「'+p.同阶实力+'」。'+
      (伙伴搭配.占档?'伙伴占用 '+伙伴搭配.占档+' 档，主人按「'+主人档+'」分配战斗技艺与装备、功法品质。':'')+
      (双天 ? '一件天品的概率为 '+单天+'%，两件为 '+双天+'%。' : '先抽一件最高品质，其余装备逐件抽取，最高玄品。')+
      (marked?'高阶传承留在背包，不计入穿戴品质。':'');
  } catch(e) {
    el('bioGear').hidden=true;
    for (const k of ['bioStats','bioSummary','bioInventory']) el(k).replaceChildren();
    el('bioResult').textContent=e.message;
  }
}
el('biography').oninput=biography;
[...el('bioCases').children].forEach((b,i)=>b.onclick=()=>{
  el('bioTags').value=['家道中落、身经百战','家境富裕、养尊处优','苦修之士、久困瓶颈'][i];
  biography();
});
el('nextBio').onclick=()=>{ el('bioSeed').value=(num('bioSeed')+1)>>>0; biography(); };
el('randomBio').onclick=()=>{ el('bioTags').value=''; el('nextBio').click(); };

function render() {
  if (!el('settings').checkValidity()) return;
  if (['start','ref','count','initial','book','wisdom','spirit','defender','sense','bone'].some(k => !Number.isSafeInteger(num(k) + 50))) return;
  attributes();
  skills();
  practice();
  meditation();
}
for (const b of document.querySelectorAll('.presets button')) b.onclick = () => {
  el('count').value = b.textContent;
  render();
};
el('settings').oninput = e => { if (!e.target.closest('#talent,#biography')) render(); };
el('settings').onreset = () => queueMicrotask(() => { render(); resetTalent(); biography(); });
el('settings').onsubmit = e => e.preventDefault();
render();
resetTalent();
biography();
