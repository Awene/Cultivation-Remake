import { readFileSync, writeFileSync } from 'node:fs';
import { 价目, 预算, 报价, 兑换 } from './prices.mjs';

const folder = new URL('../../doc/变量/', import.meta.url);
const base = 预算({ 境界: '炼气', 品质: '凡' });
const source = readFileSync(new URL('./prices.mjs', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const format = n => Number(n.toPrecision(6)).toString();
const intro = `# 战斗效果初始价格表

[预算公式与样品](./效果预算草案.md) · [离线试算](./效果预算试算.html) · [效果组件库](./效果组件库草案.md)

每行是一种初始兑换方式。按名称反查旧例可看[原有词条示例反查](#原有词条示例反查)。同一参数可以有固定值和比例两种计量。短编号对应组件库，后缀区分变体。P33 已并入 P32，P40 售价另议。实战不读取本表。

示例取炼气凡品，B = 10，按常规条件投入 10 点。单位价是首个整数点、首层或一项完整机制所需的预算，比例与递减显示达到 1% 或 1 个百分点的价格。比例列的两个数字依次为 M、K，其余为 k。阶梯和计次均为累进单价。具体价格以[试算程序](../../prototype/balance/prices.mjs)为准。

`;
function table(rows) {
  const head = '| 编号 | 参数 | 兑换 | 系数 | 单位价 | 投入 10 点的结果 | 适用范围 |\n|---|---|---|---|---:|---|---|\n';
  return head + rows.map(r => {
    const id = r.编号;
    const price = 报价(base, id, 1);
    const sample = id.startsWith('A04') ? '仅作代价' : 兑换(base, id, 10).文本;
    return '| ' + [id, r.名称, r.曲线, [r.系数].flat().join('、'), format(price), sample, r.注释 + (r.上限 ? '，上限 ' + r.上限 : '')].join(' | ') + ' |';
  }).join('\n');
}

// T 表是现有手写例子的反查索引。状态补全自演示场景，条件档由此处明确指定。
const examples = JSON.parse(readFileSync(new URL('../combat/effect-examples.json', import.meta.url), 'utf8'));
const states = JSON.parse(readFileSync(new URL('../combat/example.json', import.meta.url), 'utf8')).战况.状态库;
const labels = new Map([...readFileSync(new URL('效果组件库草案.md', folder), 'utf8')
  .matchAll(/^\| (T\d\d) \| (.+?) · /gm)].map(([, id, name]) => [id, name]));
const t = id => examples[id].触发效果[0];
const art = id => examples[id].特殊效果[0];
const val = (id, key) => examples[id].效果[key];
const abs = value => Math.abs(parseFloat(value));
const prices = {
  T01: [['P01', val('T01', '伤害')]], T02: [['A03火', states.灼烧.层数]],
  T03: [['A08穿', art('T03').数值]], T04: [['A07清', 1]],
  T05: [['A02吸', t('T05').吸血]], T06: [['P01', t('T06').数值, { 限制: '苛刻' }]],
  T07: [['P08', t('T07').数值, { 限制: '受限' }]], T08: [['P26', t('T08').数值, { 限制: '受限' }]],
  T09: [['P18', art('T09').数值, { 限制: '受限' }]], T10: [['P27率', art('T10').数值, { 限制: '受限' }]],
  T11: [['P04', val('T11', '减免')]], T12: [['A07单', 1, { 限制: '受限' }]],
  T13: [['P16', val('T13', '格挡判定')]], T14: [['A05蓄', t('T14').获得蓄力, { 限制: '受限' }]],
  T15: [['P07', t('T15').施加状态.数值, { 限制: '受限', 强弱层数: t('T15').施加状态.层数 }]],
  T16: [['P18防', val('T16', '暴击倍率')]], T17: [['A13', 1]], T18: [['A12', t('T18').反伤]],
  T19: [['A14', t('T19').获得护盾, { 限制: '受限' }]], T20: [['A05晕', 1, { 限制: '苛刻' }]],
  T21: [['A05蓄', 1]], T22: [['A02血', val('T22', '恢复气血')], ['A02春', abs(states.回春.效果.每秒气血) * states.回春.层数]],
  T23: [['A03毒', examples.T23.状态库.中毒.层数]], T24: [['A06倍', 1]],
  T25: [['P01', art('T25').数值, { 限制: '受限' }]], T26: [['A02蓄', t('T26').每层回灵]],
  T27: [['A09免', 1]], T28: [['A03火', states.灼烧.层数], ['A08爆', examples.T28.特殊效果[1].引爆.每层伤害]],
  T29: [['A05化', 1]], T30: [['P34防', t('T30').数值]],
  T31: [['A04血', examples.T31.消耗.split(':')[1]]], T32: [['P07', val('T32', '遁速')]],
  T33: [['P13', val('T33', '阵法')]], T34: [], T35: [['P31', val('T35', '聚气回复量')]],
  T36: [['P21', t('T36').数值, { 限制: '受限' }]],
  T37: [['P07', t('T37').施加状态.数值, { 限制: '受限', 强弱层数: t('T37').施加状态.层数 }]],
  T38: [['A02灵', t('T38').恢复灵气, { 限制: '受限' }]],
  T39: [['A02修', val('T39', '修复结构')]], T40: [['P19', t('T40').数值, { 限制: '受限' }]],
};
const searchIndex = {};
const exampleTable = Object.entries(examples).map(([id]) => {
  if (!prices[id] || !labels.has(id)) throw new Error('样例缺少价格映射或名称 ' + id);
  let total = 0;
  const keys = prices[id].map(([key, amount, opt = {}]) => {
    (searchIndex[key] ??= []).push(id + ' ' + labels.get(id));
    total += 报价(base, key, abs(amount), opt);
    return key + ' × ' + abs(amount) + (opt.限制 ? ' ' + opt.限制 : '')
      + (opt.强弱层数 ? ' ' + opt.强弱层数 + '层' : '');
  });
  const text = id === 'T34' ? '另议' : (['T31', 'T32'].includes(id) ? '代价原价 ' : '') + format(total);
  return '| ' + [id, labels.get(id), keys.join(' + ') || '售价', text].join(' | ') + ' |';
}).join('\n');
const md = intro + '## 战斗数值\n\n' + table(价目.filter(r => r.编号.startsWith('P')))
  + '\n\n## 状态和机制\n\n' + table(价目.filter(r => r.编号.startsWith('A')))
  + '\n\nA01 修正、强化和弱化使用上表对应参数。A04 额外消耗只作负面代价。A08 返回的实际消耗层数由下游效果引用。A05、A06 等只为实际执行的操作计价。\n'
  + '\n## 原有词条示例反查\n\n按炼气境界、原示例数值反推。× 后是要购买的强度，百分数写绝对值。回春按演示状态的 2 点 × 3 次合计，灼烧按演示单次 1 层。T25 取增伤上限。T31、T32 列出折半返还前的原价。T34 属于非战斗效果。超过 30 点的试例可能需要额外预算，或调整生成数值。此表不改写原示例。\n\n'
  + '| 示例 | 名称 | 价格项与目标强度 | 预算点数 |\n|---|---|---|---:|\n' + exampleTable + '\n';
function setup(searchIndex) {
  const get = id => document.getElementById(id);
  const num = id => get(id).valueAsNumber;
  const fmt = x => Number(x.toPrecision(7)).toLocaleString('zh-CN', { maximumFractionDigits: 7 });
  const prices = 价目.filter(x => !x.编号.startsWith('A04'));
  function fill(id, options, initial) {
    const sel = get(id);
    for (const x of options) {
      if (typeof x === 'string') sel.add(new Option(x, x));
      else sel.add(new Option(x.编号 + ' · ' + x.名称 + '  ' + x.单位, x.编号));
    }
    sel.value = initial;
  }
  fill('tier', 大境界, '炼气');
  fill('quality', Object.keys(品质系数), '天');
  fill('first', prices, 'P01');
  fill('second', prices, 'P19');
  fill('third', prices, 'P08');
  const names = ['降伤', '降速', '降命中', '降闪避', '易伤', '增加动作消耗', '额外耗血', '额外耗灵'];
  fill('debt', 可作代价.map((编号, i) => ({
    编号, 名称: names[i], 单位: ['P08', 'P09', 'A04血', 'A04灵'].includes(编号) ? '点' : '%',
  })), 'P07');
  for (const key of ['a', 'b', 'c']) fill(key + 'limit', Object.keys(限制系数), '常规');
  const numOptions = key => {
    const layers = get(key + 'layers');
    return { 限制: get(key + 'limit').value,
      ...(!layers.disabled && layers.value ? { 强弱层数: Number(layers.value) } : {}) };
  };
  const config = () => ({ 境界: get('tier').value, 品质: get('quality').value, 额外百分比: num('extra') });
  const show = (id, str) => get(id).textContent = str;
  function update() {
    const b = 预算(config());
    get('alayers').disabled = !get('first').value.startsWith('P');
    get('blayers').disabled = !get('second').value.startsWith('P');
    get('clayers').disabled = !get('third').value.startsWith('P');
    const mode = get('mode');
    mode.querySelector('[value=split]').disabled = b.词条上限 < 2;
    if (mode.value === 'split' && b.词条上限 < 2) mode.value = 'single';
    const debt = mode.value === 'debt';
    const count = mode.value === 'single' ? 1 : 词条容量(b, debt).正面;
    const split = count >= 2, three = count === 3;
    get('bBlock').hidden = get('splitBox').hidden = !split;
    get('cBlock').hidden = get('thirdBox').hidden = !three;
    get('dBlock').hidden = !debt;
    show('base', fmt(b.总额));
    show('details', 'B = ' + fmt(b.B) + '　·　品质 ×' + b.C + '　·　' + count + ' 条正面' + (debt ? ' + 1 条负面' : ''));
    const a = split ? num('share') : 100;
    const d = three ? (100 - a) * num('share2') / 100 : 100 - a;
    show('shareText', (three ? [a, d, 100 - a - d] : [a,d]).map(x => fmt(x) + '%').join(' / '));
    show('share2Text', num('share2') + '%');
    show('usageText', num('usage') + '%');
    const bar = get('bar');
    bar.replaceChildren();
    get('report').replaceChildren();
    show('note', '');
    try {
      const extra = debt ? { 编号: get('debt').value, 代价值: num('penalty') } : null;
      const cap = b.总额 + (debt ? 代价返还(b, extra.编号, extra.代价值).返还 : 0);
      const allocated = cap * num('usage') / 100;
      const weights = [a, d, 100 - a - d];
      const rows = ['first', 'second', 'third'].slice(0, count).map((id, i) => ({
        编号: get(id).value, 投入: allocated * weights[i] / 100, ...numOptions('abc'[i]),
      }));
      if (debt) rows.push(extra);
      const bill = 分配(config(), rows);
      function line(title, detail, size, accent) {
        const box = document.createElement('div');
        const label = document.createElement('strong');
        const info = document.createElement('span');
        box.className = accent;
        label.textContent = title;
        info.textContent = detail;
        box.append(label, info);
        get('report').append(box);
        if (size > 0 && bill.可用预算) {
          const block = document.createElement('i');
          block.style.width = (100 * size / bill.可用预算) + '%';
          block.className = accent;
          bar.append(block);
        }
      }
      bill.正面.forEach((x, i) => line(x.文本, '分配 ' + fmt(x.投入) + '　实价 ' + fmt(x.实价), x.实价, i ? 'gold' : 'green'));
      if (debt) line(bill.代价.文本, '返还 ' + fmt(bill.代价.返还), 0, 'red');
      show('note', '可用 ' + fmt(bill.可用预算) + '　已用 ' + fmt(bill.已用) + '　剩余 ' + fmt(bill.剩余));
    } catch (e) { show('note', e.message); }
    const sel = get('first').value;
    const row = prices.find(r => r.编号 === sel);
    const desc = row.名称 + ' · ' + row.曲线 + ' ' + [row.系数].flat().join(' / ') + ' · ' + row.注释;
    show('formula', desc);
    show('unit', row.单位 === '+点' ? '百分点' : row.单位.replace(/^[+-]/,''));
    try {
      const cost = 报价(b, sel, num('wanted'), numOptions('a'));
      show('quote', '最低需要 ' + fmt(cost) + ' 点');
    } catch (e) { show('quote', e.message); }
  }
  function tableUI() {
    const text = get('filter').value.trim().toLowerCase();
    const section = get('group').value;
    const list = 价目.filter(r => r.编号.startsWith(section) &&
      [r.编号, r.名称, r.注释, r.曲线, ...(searchIndex[r.编号] ?? [])].join(' ').toLowerCase().includes(text));
    const body = get('rows');
    body.replaceChildren();
    show('found', list.length + ' 项');
    try {
      const b = 预算(config());
      for (const r of list) {
        const tr = body.insertRow();
        const choose = document.createElement('button');
        choose.textContent = r.编号 + ' · ' + r.名称;
        choose.disabled = r.编号.startsWith('A04');
        choose.addEventListener('click', () => {
          get('first').value = r.编号;
          update();
          get('first').focus({ preventScroll: true });
          get('work').scrollIntoView({ block: 'start' });
        });
        tr.insertCell().append(choose);
        tr.insertCell().textContent = r.曲线 + ' ' + [r.系数].flat().join(' / ');
        tr.insertCell().textContent = choose.disabled ? '仅作代价' : 兑换(b, r.编号, b.总额).文本;
        const info = tr.insertCell();
        info.textContent = r.注释;
        if (searchIndex[r.编号]) {
          const more = document.createElement('small');
          more.style.display = 'block';
          more.textContent = searchIndex[r.编号].join(' · ');
          info.append(more);
        }
      }
    } catch (e) { show('found', e.message); }
  }
  const refresh = () => {
    try { update(); } catch (e) {
      for (const key of ['base','details','report','bar','quote']) get(key).replaceChildren();
      show('note', e.message);
    }
  };
  document.addEventListener('input', e => {
    if (!['filter', 'group'].includes(e.target.id)) refresh();
    if (['filter', 'group', 'tier', 'quality', 'extra'].includes(e.target.id)) tableUI();
  });
  get('reset').onclick = () => location.reload();
  refresh();
  tableUI();
}
function controls(key, id, label) {
  return `<div id="${key}Block" class="item"><label>${label}<select id="${id}"></select></label>
    <label>限制<select id="${key}limit"></select></label>
    <label>强弱层数<select id="${key}layers"><option value="">常驻</option>
      <option value="1">1</option><option value="2">2</option><option value="3">3</option>
      <option value="4">4</option><option value="5">5 以上</option></select></label></div>`;
}

const html = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>战斗效果预算试算 · 本格修仙</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f5ef;color:#243c36;font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif}
main{max-width:1130px;padding:30px 22px 64px;margin:auto}header,.flex{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
h1,h2{font-family:"Songti SC","SimSun",serif;margin:0;font-weight:700}h1{font-size:clamp(26px,4vw,37px)}h2{font-size:22px}
small,label,p,.hint{color:#526761;font-size:13px}p{margin:7px 0 14px}header small{color:#926323;letter-spacing:.15em}a,button{color:#146354}a{text-underline-offset:4px}
button,input,select{border:1px solid #cdd7ce;background:white;color:#203f38;border-radius:7px;padding:8px;font:inherit;min-width:0}
button{cursor:pointer;color:#155948}button:hover:not(:disabled){background:#edf5ef}button:disabled{cursor:default;color:#6b716e}
input,select{width:100%;display:block;margin-top:4px;height:40px;font-size:14px}input[type=range]{accent-color:#186859;margin:0;padding:0;height:32px}
label{min-width:0}section,aside{background:#fffefa;border:1px solid #dedfd6;border-radius:13px;padding:20px;min-width:0}#work{display:grid;grid-template-columns:1.45fr 1fr;gap:16px;margin:20px 0;align-items:start}
.row,.item,.pair,.query{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
.pair{grid-template-columns:1fr 1fr}.item{grid-template-columns:minmax(0,1fr) 80px 82px;padding:12px 0;border-top:1px solid #e2e6df}
.row{margin-bottom:14px}.query{grid-template-columns:minmax(0,1fr) 135px}.query input{margin:0}#dBlock{padding-top:12px;border-top:1px solid #e2e6df}
#splitBox{margin-top:6px}#splitBox b,#thirdBox b,#usageText{float:right;color:#186859}
aside{background:#173e35;color:white}aside small,aside .hint,aside label,aside p{color:#c3d7cb}#base{font-size:34px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}
#bar{margin:16px 0;display:flex;background:#45645a;height:8px;overflow:hidden;border-radius:5px}#report>div{margin-bottom:10px}
#report strong{display:block;font-size:17px}#report span{font-size:13px;color:#d1dfd8}
.green{color:#a8f4d5}.gold{color:#ffdb99}.red{color:#ffb49d}i.green,i.gold{background:currentColor}
#note{margin:14px 0;border-block:1px solid #ffffff36;padding:10px 0;font-size:14px}
#quote{color:#ffdc9f;font-size:14px}#wanted{width:100px;margin:0}#formula{margin:2px 0 10px}
.scroll{overflow-x:auto;margin-top:15px}table{border-collapse:collapse;width:100%;text-align:left;font-size:14px;min-width:720px}
th,td{padding:9px;border-bottom:1px solid #e7e8e2}th{background:#e9eee8;font-weight:600}td button{border:0;background:transparent;color:#166e59;padding:3px;text-align:left}
[hidden]{display:none!important}input:focus,select:focus,button:focus-visible{outline:2px solid #bf8934;outline-offset:2px}
@media(max-width:980px){main{padding:18px 12px}#work{grid-template-columns:1fr}section,aside{padding:14px}.item{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.item label:first-child{grid-column:1/-1}.row,.pair,.query{gap:8px}.query{grid-template-columns:minmax(0,1fr) 96px}.flex{gap:7px}header{align-items:flex-start}}
</style>
<main>
<header><div><small>本格修仙　/　开发试算</small><h1>战斗效果预算</h1></div>
<div class="flex"><a href="效果预算草案.md">设计说明</a><a href="效果组件库查阅.html">组件库</a><button id="reset">重置</button></div></header>
<div id="work">
<section><h2>分配词条</h2><p>凡、黄、玄基础一条，地、天基础两条。加入负面时额外增加一条正面和一条负面。</p>
<div class="row"><label>装备境界<select id="tier"></select></label><label>品质<select id="quality"></select></label>
<label>额外预算 %<input id="extra" type="number" min="-100" value="0"></label></div>
<div class="pair"><label>分配方式<select id="mode"><option value="split">双词条</option><option value="single">单词条</option><option value="debt">负面装备（加一正一负）</option></select></label>
<label>使用比例 <b id="usageText"></b><input type="range" min="0" max="100" value="100" id="usage"></label></div>
<label id="splitBox" style="display:block">正面分配比例<b id="shareText"></b><input type="range" min="0" max="100" value="50" id="share"></label>
<label id="thirdBox" hidden>剩余预算分给第二条 <b id="share2Text"></b><input type="range" min="0" max="100" value="50" id="share2"></label>
${controls('a','first','第一条')}${controls('b','second','第二条')}${controls('c','third','第三条')}
<div class="pair" id="dBlock" hidden><label>代价项目<select id="debt"></select></label><label>负面强度（填绝对值）<input type="number" id="penalty" value="15" min="0" step="any"></label></div>
<p>只有短期强化和弱化需要选层数。常规触发不额外折价。代价按原价折半返还，最多增加基础总预算的 25%。</p>
</section>
<aside aria-live="polite"><small>基础预算</small><div id="base"></div><div class="hint" id="details"></div>
<div id="bar"></div><div id="report"></div><div id="note"></div>
<strong>反查第一条的价格</strong><p id="formula"></p><div class="flex"><label for="wanted">目标绝对值 <span id="unit"></span></label><input type="number" id="wanted" min="0" step="any" value="10"><span id="quote"></span></div>
</aside></div>
<section><div class="flex"><h2>初始价格表</h2><small id="found"></small></div>
<p>点击名称填入第一条。表内按所选境界、品质和额外预算全额试算，采用常规限制。</p>
<div class="query"><input aria-label="筛选词条" type="search" id="filter" placeholder="可搜饮血刀、T28、P01、曲线或用途"><select aria-label="分类" id="group"><option value="">全部</option><option value="P">数值</option><option value="A">机制</option></select></div>
<div class="scroll"><table><thead><tr><th>参数</th><th>曲线与系数</th><th>单条全额</th><th>适用范围</th></tr></thead><tbody id="rows"></tbody></table></div>
</section>
</main><script type="module">
${source.trimEnd()}
${setup.toString().replaceAll('\r\n', '\n')}
setup(${JSON.stringify(searchIndex).replaceAll('<', '\\u003c')});
</script>
</html>
`;

for (const [name, text] of [['效果初始价格表.md', md], ['效果预算试算.html', html]]) {
  const file = new URL(name, folder);
  if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== text) throw new Error(name + ' 与当前价格不一致，请重新生成');
  } else writeFileSync(file, text);
}
