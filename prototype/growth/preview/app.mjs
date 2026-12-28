import { 大境界, 品质系数, 熟练度倍率 } from '../../balance/prices.mjs';
import { 命中, 层级, 人物气血上限 } from '../../combat/rules.mjs';
import { 意境技艺, 化神三考 } from '../trials.mjs';
import { 五维, 突破五维, 技艺读数, 修炼倍率, 参悟试算, 读完收益, 分解修正, 神识命中率 } from '../curves.mjs';
import { 熟练度效率 } from '../proficiency.mjs';
import { 技艺基数 } from '../scales.mjs';
import { 生成人物根基, 天资档位 } from '../../character/talent.mjs';
import { 五行表 } from '../../equipment/essence.mjs';
import { 打坐试算, 境界历程, 灵根倍率, 界域浓度 } from '../cultivation.mjs';
import { 境界名称, 突破预览, 突破结算 } from '../breakthrough.mjs';
import { 大境界试算, 大境难度, 试算药力, 回灵药力, 九转门槛 } from './major.mjs';
import { 质量奖励 } from '../major.mjs';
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
  const { 研读分, 达标, 还差 } = 参悟试算(num('wisdom'), 技艺读数(stage, num('initial')).判定分, num('threshold'));
  const { 获取比例, 所得 } = 读完收益(num('wisdom'), num('book'));
  const D = 技艺基数(大境界.indexOf(大));
  const gain = t => 达标 ? Math.round(所得 * 熟练度效率(D, t)) : 0;
  const perBook = gain(num('initial'));
  const count = num('count');
  const buttons = [...document.querySelectorAll('#bookCounts button')];
  for (const b of buttons) b.classList.toggle('active', +b.textContent === count);
  const counts = [...new Set([count, ...buttons.map(b => +b.textContent)])].sort((a, b) => a - b);
  const totals = [num('initial')];
  for (let i = 0; i < counts.at(-1); i++) totals.push(totals[i] + gain(totals[i]));
  const value = n => totals[n];
  if (!Number.isSafeInteger(value(counts.at(-1)))) {
    el('total').textContent = '累计熟练度超出整数精度，请调低已有熟练度、每本技艺值或本数。';
    for (const k of ['metrics','sample','next']) el(k).replaceChildren();
    return;
  }
  const T = value(count);
  const current = 技艺读数(stage, T);
  el('metrics').innerHTML = [['研读分 ' + 研读分,达标 ? '达标' : '差 ' + 还差 + ' 分'], ['技艺获取比例',percent(获取比例)], ['首本实得',fmt(perBook)]].map(([k,n]) =>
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
    fmt(排毒) + ' 点丹毒。' + (进度增加 === 100
      ? (选中.小境界 === '后期' ? '本期修满，须手动突破大境界。' : '本期修满，打坐时会自动尝试小突破。此表只试算当前一期。')
      : '该阶段基础寿命为 ' + fmt(选中.寿命) + ' 年。');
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

for (const [i, s] of 境界历程.entries()) {
  const selected = 境界名称(s) === '元婴中期';
  el('breakRank').add(new Option(境界名称(s), i, selected, selected));
}
const grades = Object.keys(品质系数);
for (const id of ['breakFirst','breakSecond']) {
  el(id).add(new Option('不服丹',0));
  回灵药力.forEach((v,i)=>el(id).add(new Option(grades[i]+'品 +'+v,v)));
}
const intentions=[['breakArt','breakSkill','医术'],['breakMinor','breakMinorSkill','炼丹'],['breakLast','breakLastSkill','神识']];
for (const [id,,start] of intentions) {
  for (const art of 意境技艺) el(id).add(new Option(art,art,art===start,art===start));
}
function gradeSelect(id, kind, desc) {
  const select = el(id);
  if (select.dataset.kind === kind) return;
  const index = Math.max(0,select.selectedIndex);
  select.dataset.kind = kind;
  select.replaceChildren(new Option('不选用',''));
  const down=kind==='元婴'||kind==='化神';
  grades.forEach((grade,i) => select.add(new Option(grade+'品 · '+desc+(down?' −':' +')+试算药力[kind][i]+(kind==='化神'?'%':''),grade)));
  select.selectedIndex = index;
}
for (const btn of el('majorCases').children) btn.onclick = () => {
  const stage = Number(btn.dataset.stage);
  const fields = {Rank:stage,Root:'双灵根',Wisdom:12,Poison:0,Karma:0,Status:0,Gate:1,
    Bone:6,Qi:10,Agility:6,Soul:12,Air:2,Spent:0,First:回灵药力[4],Second:回灵药力[4],
    Illusion:38000,Mind:38000,Art:'医术',Skill:125595,Minor:'炼丹',MinorSkill:376785,Last:'神识',LastSkill:1004760,World:'凡界',Health:100};
  if (stage===3) Object.assign(fields,{Root:'四灵根',Wisdom:0,Qi:6,Soul:7});
  if (stage===6) Object.assign(fields,{Root:'四灵根',Wisdom:0,Qi:0,Air:3,Bone:10,Agility:10,Soul:10});
  for (const [k,v] of Object.entries(fields)) el('break'+k).value=v;
  showBreakthrough();
  el('majorBonus').value=stage<=6?'天':'';
  el('majorAssist').value='天';
  showBreakthrough();
};

function showMajor(save,pills,target) {
  const stages=el('majorSteps'), table=el('majorDetail'), hint=el('breakHint'), result=el('breakResult');
  table.innerHTML='';
  stages.innerHTML='';
  hint.textContent='此处只作预演。正式突破按实际库存与属性结算，突破丹须与目标境界一致。';
  let trial;
  try {
    trial=大境界试算(save,'甲',pills,{补气:[num('breakFirst'),num('breakSecond')],意境:intentions.map(([id])=>el(id).value)});
  } catch (e) {
    result.textContent=e.message;
    return;
  }
  const {判定阶段:a,质量阶段:q,结算阶段:r}=trial;
  if (trial.凡界反噬) {
    const f=trial.凡界反噬;
    stages.innerHTML='<div>判定阶段<b>凡界必败</b></div><div>质量阶段<b>跳过</b></div><div>结算阶段<b>损寿 5 年</b></div>';
    table.innerHTML=rows([['气血上限','强冲前','损失','强冲后'],[f.气血上限,f.剩余气血+f.损血,f.损血,f.剩余气血]]);
    hint.textContent='化神后期起，在凡界强冲下一大境界直接失败，扣除气血上限的 80%，气血最低留 1 点。切换到灵界可比较基础难度。';
    result.textContent=trial.原因+'。保留原境界和满修为。';
    return;
  }
  const values=[['判定阶段',a?a.强度+' / '+a.难度:'未满足'],['质量阶段',q?.品质??(trial.仅判定?'待设计':'未进入')],['结算阶段',r?'五维 +'+r.五维点数:'未结算']];
  stages.innerHTML=values.map(([label,value])=>'<div>'+label+'<b>'+value+'</b></div>').join('');
  if (!a) { result.textContent=trial.原因; return; }
  const calc='强度 '+a.强度+'，难度 '+a.难度+'。';
  if (trial.仅判定) {
    result.textContent=calc+'达到晋入'+target+'的试算门槛。质量和奖励尚未设计。';
    return;
  }
  if (!a.达标) {
    result.textContent=calc+'还差 '+a.还差+' 点。未进入质量阶段，辅助丹不生效。';
    return;
  }
  if (target==='筑基') {
    const names=['人道','地道','天道'];
    table.innerHTML=rows([['道基评定','数值','结果'],['永久五维 + 辅助丹',q.五维总和+' + '+q.辅助,q.计分+' 点'],
      ['基础档位',q.计分,names[q.基础档]],['灵气浓度',q.浓度,sign(q.灵气调档)+' 档'],
      ['丹毒',num('breakPoison'),sign(q.丹毒调档)+' 档'],['天谴',num('breakKarma'),sign(q.天谴调档)+' 档']]);
    hint.textContent='已备筑基丹。计分满 55 为地道，满 75 为天道。灵气低于 0.5 降一档，达到 2 升一档。丹毒、天谴达到 30 各降一档。辅助丹不改永久五维。';
  } else if (target==='金丹') {
    table.innerHTML=rows([['聚气','注入','轮后回灵','余量'],...q.轮次.map((x,i)=>['第 '+(i+1)+' 轮',x.注入,i===2?'—':x.回复,x.剩余])]);
    hint.textContent='灵气上限 '+q.上限+'，每轮最多注入 '+q.每轮上限+'。实注 '+q.实注+' + 辅助丹 '+q.辅助+' + 借灵 '+q.借灵+' = '+q.总量+'。前八转每 100 点一转，保底一转。九转需 '+九转门槛+' 点'+(q.转数<9?'，还差 '+(九转门槛-q.总量)+' 点':'')+'。浓度达到 3 时，天品辅助丹可借灵补足初始差额。';
  } else if (target==='元婴') {
    table.innerHTML=rows([['攻势','原攻分','药后','守分','结果'],...q.记录.map(x=>[x.强度+' · '+x.方式,x.原攻分,x.攻分,x.守分,x.命中?'命中':'抵御'])]);
    hint.textContent='每击降低 '+q.辅助+' 点攻分。命中 0～1、2～3、4～6 次依次得 7、6、5 点。命中至少 5 次时，结算后气血仅余 25%。';
  } else {
    table.innerHTML=rows([['考验','意境','熟练度','门槛','技艺奖励'],...q.记录.map(x=>[x.名称,x.技艺,fmt(x.熟练度),fmt(x.难度),x.通过?'+'+fmt(x.奖励):'未通过'])]);
    hint.textContent='三道考验的基础门槛为同阶标尺的 8%、24%、64%。辅助丹让各道门槛降低 '+q.辅助+'%。每通过一考升一档，只有通过的技艺获得熟练度。'+化神三考.map(x=>x.考题).join('');
  }
  result.textContent=calc+'试算通过，'+q.品质+'。五维待分配 +'+r.五维点数+' 点，增寿 '+r.增寿+' 年。'+(q.重创?'重创，气血仅余 25%。':'')+'正式突破时玩家可留点，NPC 自动分配。';
}

function showBreakthrough(settle = false) {
  const stage = 境界历程[num('breakRank')];
  const mortal = stage.大境界 === '凡人';
  const isSmall = !mortal && stage.小境界 !== '后期';
  const target = 境界历程[num('breakRank')+1]?.大境界;
  const major = stage.小境界==='后期' && Object.hasOwn(大境难度,target);
  const gate = major && target==='筑基';
  const assist = major && Object.hasOwn(试算药力,target);
  const late = major && !assist;
  for (const b of el('majorCases').children) b.classList.toggle('active',b.dataset.stage===el('breakRank').value);
  if (major) gradeSelect('majorBonus','加成','强度');
  if (assist) gradeSelect('majorAssist',target,{筑基:'五维计分',金丹:'初始注灵',元婴:'每击攻分',化神:'三考难度'}[target]);
  const bonus = isSmall ? num('breakPill') : major ? 试算药力.加成[el('majorBonus').selectedIndex-1] : 0;
  const aid = assist ? 试算药力[target][el('majorAssist').selectedIndex-1] : 0;
  const hasGate = gate && num('breakGate');
  const status = num('breakStatus');
  const shown = new Set(['Rank',...(mortal ? ['Root'] : ['Karma'])]);
  if (isSmall || major) for (const k of ['Root','Wisdom','Status','Poison']) shown.add(k);
  if (isSmall) shown.add('Pill');
  if (major) {
    const extra = {筑基:['Gate','Bone','Qi','Agility','Soul','Air'],金丹:['Qi','Spent','First','Second','Air'],
      元婴:['Soul','Illusion','Mind'],化神:['Art','Skill','Minor','MinorSkill','Last','LastSkill']};
    if (late) for (const k of ['World','Health','Bone']) shown.add(k);
    for (const k of extra[target]??[]) shown.add(k);
  }
  for (const field of document.querySelectorAll('#breakthrough .inputs :is(select,input)')) {
    const visible=field.id==='majorBonus'?major:field.id==='majorAssist'?assist:shown.has(field.id.slice(5));
    field.disabled = field.parentElement.hidden = !visible;
  }
  const bag = {};
  const defs = {};
  function addPill(id, 效果, 品质='凡') {
    bag[id] = 1;
    defs[id] = {名称:id, 描述:'仅用于试算', 类型:'消耗品', 形式:'丹药', 品质, 大境界:target, 效果};
  }
  if (bonus) addPill('试算丹药',{突破强度:bonus},major?el('majorBonus').value:'凡');
  if (aid) addPill('辅助丹',{突破辅助:aid},el('majorAssist').value);
  if (hasGate) addPill('筑基丹',{突破门槛:'筑基'});
  const p = {
    灵根: { 品阶: el('breakRoot').value }, 持有: { 物品: bag },
    属性: { 悟性:num('breakWisdom'), 根骨:num('breakBone'), 气感:num('breakQi'), 机敏:num('breakAgility'), 神魂:num('breakSoul') },
    寿元: { 年龄: 20, 寿命: stage.寿命 },
    资源池: { 气血损失: 0, 灵气损失: 0, 常规状态: status
      ? [{名称:status>0?'强化':'弱化',层数:1,效果:{突破强度:String(status)}}] : [] },
    修炼进度: { 大境界: stage.大境界, 小境界: stage.小境界, 修炼进度: mortal ? 0 : 100, 丹毒: num('breakPoison'), 天谴: num('breakKarma') },
  };
  const save = { 人物: { 甲: p }, 物品库: defs, 地点:{世界:late?el('breakWorld').value:'凡界',灵气浓度:num('breakAir')} };
  const pills = { ...(bonus && {pillId:'试算丹药'}), ...(hasGate && {gatePillId:'筑基丹'}), ...(aid && {assistPillId:'辅助丹'}) };
  el('majorReport').hidden=!major;
  el('tryBreak').hidden=major;
  if (major) {
    el('breakComparison').hidden=true;
    el('breakTarget').textContent=境界名称(stage)+' → '+target+'前期 · 试算';
    p.资源池.灵气损失=num('breakSpent');
    p.技艺={战斗类:{幻术:num('breakIllusion'),神识:num('breakMind')},生产类:{}};
    if (late) p.资源池.气血损失=Math.floor(人物气血上限(p)*(100-num('breakHealth'))/100);
    if (target==='化神') for (const [id,val] of intentions) {
      const art=el(id).value;
      if (art) p.技艺[['御物','神识','幻术','阵法','咒法','炼体'].includes(art)?'战斗类':'生产类'][art]=num(val);
    }
    showMajor(save,pills,target);
    return;
  }
  const next = 突破预览(save, '甲', pills);
  el('breakTarget').textContent = [next.当前境界, next.目标境界].filter(Boolean).join(' → ');
  const table = el('breakComparison');
  table.hidden = mortal || !next.可尝试;
  el('tryBreak').disabled = !next.可尝试;
  el('tryBreak').textContent = !next.可尝试 ? '暂不可突破' : mortal ? '试算引气入体' : bonus ? '试算服丹突破' : '试算直接突破';
  el('breakResult').textContent = next.原因 || '突破失败保留 100% 修为。选择服丹后，无论成败都消耗一枚。';
  el('breakHint').textContent = '';
  if (!next.可尝试) return;
  if (mortal) {
    el('breakHint').textContent = '已确认'+next.灵根+'，无需修满或服丹。';
    el('breakResult').textContent = '引气入体成功率 100%。';
    if (settle) {
      const {突破} = 突破结算(save, '甲', {step:1});
      el('breakResult').textContent = '引气入体成功，晋入'+突破.当前境界+'，增寿 '+突破.增寿+' 年。';
    }
    return;
  }
  const clean = structuredClone(save);
  clean.人物.甲.修炼进度.丹毒 = 0;
  const cleared = 突破预览(clean, '甲');
  const options = [['直接尝试', next]];
  if (bonus) options.push(['服用丹药', next.选用加成丹.服用后]);
  options.push(['排尽丹毒', cleared]);
  const body = options.map(([name,r]) => [name,r.强度,r.难度,
    r.还差 ? '还差 '+r.还差+' 点' : r.差额 ? '超出 '+r.差额+' 点' : '恰好达标']);
  table.innerHTML = rows([['方式','强度','难度','判定'], ...body], bonus ? 2 : 1);
  options.forEach(([,r],i) => table.rows[i+1].classList.toggle('short',!r.达标));
  const m = next.修正;
  el('breakHint').textContent = m.灵根+'基础强度 '+m.灵根强度+'，悟性修正 '+m.悟性修正+'，状态修正 '+status+
    '。境界难度 '+m.境界难度+'，丹毒和天谴增加 '+m.丹毒天谴阻力+' 点难度。排毒一栏按未服丹计算。';
  if (settle) {
    const r = 突破结算(save, '甲', { step: 1, ...pills });
    el('breakResult').textContent = (bonus ? '消耗一枚丹药。' : '') + (r.突破.成功
      ? '突破成功，晋入'+r.突破.当前境界+'，增寿 '+r.突破.增寿+' 年，气血和灵气恢复至上限。'
      : '突破失败，强度还差 '+r.突破.还差+' 点。仍为'+r.突破.当前境界+'，修炼进度保持 100%。');
  }
}
el('tryBreak').onclick = () => { if (el('settings').reportValidity()) showBreakthrough(true); };
function budget() {
  const start=num('budgetStart'), data=[['晋入','本次','累计','原总和','现总和','多出']];
  let gain=0;
  for (let k=2;k<=5;k++) {
    const 档=el('budget'+k).selectedIndex;
    const n=质量奖励({大境界:大境界[k-1],小境界:'后期'},大境界[k],{档}).五维点数;
    gain+=n;
    data.push([大境界[k],'+'+n,'+'+gain,start+5*(k-1),start+gain,gain-5*(k-1)]);
  }
  el('budgetStats').innerHTML=[['原总和',start+20],['化神总和',start+gain],['总和增幅',((gain-20)*100/(start+20)).toFixed(1)+'%']]
    .map(([k,n])=>'<div>'+k+'<b>'+n+'</b></div>').join('');
  el('budgetDetails').innerHTML=rows(data,4);
  el('budgetNote').textContent='四境共得 '+gain+' 点，比原曲线多 '+(gain-20)+' 点。每境同一项最多加 2 点，四境单项上限仍为 +8。未分配的点数暂不计入实际属性。';
}
document.querySelectorAll('#budgetCases button').forEach((b,i)=>b.onclick=()=>{
  for (let k=2;k<=5;k++) el('budget'+k).selectedIndex=i===2?el('budget'+k).length-1:i;
  budget();
});
function render() {
  if (!el('settings').checkValidity()) return;
  if (['start','ref','count','initial','book','threshold','wisdom','spirit','defender','sense','bone'].some(k => !Number.isSafeInteger(num(k) + 50))) return;
  attributes();
  budget();
  skills();
  practice();
  meditation();
  showBreakthrough();
}
for (const b of document.querySelectorAll('#bookCounts button')) b.onclick = () => {
  el('count').value = b.textContent;
  render();
};
el('settings').oninput = e => { if (!e.target.closest('#talent,#biography')) render(); };
el('settings').onreset = () => queueMicrotask(() => { render(); resetTalent(); biography(); });
el('settings').onsubmit = e => e.preventDefault();
render();
resetTalent();
biography();
