// 初见只读取本轮 character 面板的公开快照。正文和试读工具不进入面板。
const examples = {
  shop: {
    place:'南渡 · 旧药庐',
    before:'街上还落着细雨。你在门前抖落一身水汽，柜台后有人拨开珠帘，抬眼看向你。算盘珠子响了两声，又停了。',
    after:'“客官要寻哪一味药？”',
    panel:{type:'character', grade:'普通人物', data:{
      称呼:'药铺掌柜', 外貌:'眼尾一颗浅痣，乌发挽成低髻。', 着装:'黛青窄袖长裙，袖口沾着少许墨迹。'
    }}
  },
  ferry: {
    place:'南渡 · 江心',
    before:'半程水路，船上统共只有两个客人。船家将篙一撑，坐在船头的渡船客回头看了你一眼。',
    after:'“再往前走，怕是赶不上开城门了。”',
    panel:{type:'character', grade:'普通人物', data:{称呼:'渡船客', 着装:'斗笠压得很低，蓑衣下露出半截缠着布条的剑鞘。'}}
  },
  boy: {
    place:'南渡 · 旧药庐',
    before:'你问谁肯领你去找药。院里静了片刻，一名少年把捣药的石杵搁在臼沿，朝你举起了手。',
    after:'“我叫林小满。您若不嫌我脚程慢，我认识一条进山的小路。”',
    panel:{type:'character', grade:'重要人物', data:{
      称呼:'林小满', 外貌:'眉尾一道浅疤，笑起来时，左脸颊陷下去一个小窝。',
      着装:'袖口用细麻绳扎得齐整，旧布鞋上沾着新泥。',
      可见身份:'旧药庐的学徒。', 身世片段:'据他自己说，七年前南渡发大水，是掌柜从一只翻了的木盆下把他捞了起来。此后他就住在药庐后院，跟着掌柜认药。',
      眼前所求:'掌柜病了，他想趁封山前采回一味药。'
    }}
  },
  guest: {
    place:'南渡 · 雨夜',
    before:'半掩的门外传来三声轻叩。隔着一扇纸门，你只听见一个苍老的声音。',
    after:'“劳驾，替我向掌柜捎句话。”',
    panel:{type:'character', grade:'普通人物', data:{称呼:'门外的老者'}}
  }
};
const layouts = {card:'甲 · 名帖', slip:'乙 · 竖签', note:'丙 · 行间'};
const $ = selector => document.querySelector(selector);
const tabs = [...document.querySelectorAll('[data-layout]')];
const cases = [...document.querySelectorAll('[data-case]')];
const root = document.documentElement;
const hash = new URLSearchParams(location.hash.slice(1));
const folded = new Set((hash.get('folded') || '').split(',').filter(id => Object.hasOwn(layouts,id)));
let layout = tabs.some(t => t.dataset.layout === hash.get('style')) ? hash.get('style') : 'card';
let scene = Object.hasOwn(examples,hash.get('scene')) ? hash.get('scene') : 'shop';
let dark = hash.has('theme') ? hash.get('theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;

function node(tag, cls, content) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (content != null) el.textContent = content;
  return el;
}
function ornament(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class',id);
  const use = document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#'+id);
  svg.append(use);
  return svg;
}

function panel(style, {grade, data}) {
  const fields = Object.entries(data).filter(([key,value]) =>
    key !== '称呼' && typeof value === 'string' && value.trim());
  const sheet = node(fields.length ? 'details' : 'div', 'sheet ' + style);
  const head = node(fields.length ? 'summary' : 'div', 'head');
  const title = node('span','title');
  const name = node('span','name',data.称呼);
  title.append(node('span','seal','初见'), name);
  const side = node('span','side',grade);
  if (fields.length) {
    sheet.dataset.sheet = style;
    sheet.open = !folded.has(style);
    side.append(ornament('up'));
  }
  head.append(title,side);
  sheet.append(head);
  if (!fields.length) return sheet;
  // 竖签只排短称呼，避免长称谓把正文撑到屏外。
  if (style === 'slip' && [...data.称呼].length <= 5) {
    sheet.classList.add('vertical');
    sheet.style.setProperty('--length', [...data.称呼].length);
  }
  if (style === 'card') head.prepend(ornament('bamboo'));
  const list = node('dl','fields');
  for (const [key,text] of fields) {
    const pair = node('div', ['外貌','着装'].includes(key) ? 'look' : '');
    pair.append(node('dt','',key),node('dd','',text));
    list.append(pair);
  }
  sheet.append(list);
  return sheet;
}

function sample(style, p) {
  const article = node('article','sample');
  article.setAttribute('aria-label',layouts[style]);
  if (layout === 'all') {
    const title = node('h3');
    const link = node('button','',layouts[style]);
    link.type = 'button';
    link.dataset.solo = style;
    title.append(link);
    article.append(title);
  }
  article.append(panel(style,p));
  return article;
}

function saveView() {
  const theme = root.dataset.theme;
  const params = new URLSearchParams({style:layout, scene: scene === "draft" ? "shop" : scene, theme});
  if (folded.size) params.set('folded', [...folded].join(','));
  history.replaceState(null, '', '#'+params);
}

function remember() {
  saveView();
  const view = layouts[layout] || '三式同览';
  document.title = '人物初见 · ' + view + ' · ' + examples[scene].panel.data.称呼;
  $('.sr').textContent = view + '，' + examples[scene].panel.data.称呼 + (dark ? '，夜间' : '，日间');
}

function setTheme() {
  root.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = dark ? '#1d2535' : '#f9fafc';
  $('#theme use').setAttribute('href', dark ? '#sun' : '#moon');
  $('#theme span').textContent = dark ? '日间' : '夜间';
}

function render() {
  const p = examples[scene];
  tabs.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.layout === layout));
  cases.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.case === scene));
  $('#place span').textContent = p.place;
  $('.before').textContent = p.before;
  $('.after').textContent = p.after;
  $('.story').classList.toggle('compare', layout === 'all');
  const styles = layout === 'all' ? Object.keys(layouts) : [layout];
  $('#sheets').replaceChildren(...styles.map(s => sample(s, p.panel)));
  remember();
}

tabs.forEach((btn, i) => {
  btn.addEventListener('click', () => { layout = btn.dataset.layout; render(); });
  btn.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = tabs[(i + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length];
    next.focus();
    next.click();
  });
});
$('#sheets').addEventListener('click', event => {
  const link = event.target.closest('[data-solo]');
  if (!link) return;
  const tab = tabs.find(t => t.dataset.layout === link.dataset.solo);
  tab.click();
  tab.focus();
});
$('#sheets').addEventListener('toggle', event => {
  const sheet = event.target;
  if (!sheet.matches('details[data-sheet]') || sheet.open === !folded.has(sheet.dataset.sheet)) return;
  if (sheet.open) folded.delete(sheet.dataset.sheet);
  else folded.add(sheet.dataset.sheet);
  saveView();
}, true);
cases.forEach(btn => btn.addEventListener('click', () => {
  scene = btn.dataset.case;
  folded.clear();
  render();
}));
const form = $('#draft');
$('#edit').addEventListener('click', () => {
  const {称呼,外貌,着装} = examples[scene].panel.data;
  form.elements.label.value = 称呼;
  form.elements.appearance.value = 外貌 || '';
  form.elements.clothing.value = 着装 || '';
  $('dialog').showModal();
});
form.addEventListener('submit', event => {
  if (event.submitter?.value === 'cancel') return;
  const field = key => form.elements[key].value.trim();
  examples.draft = {
    place:'试填 · 初见', before:'来人向你拱手一礼。', after:'“幸会。”',
    panel:{type:'character', grade:'普通人物', data:{
      称呼:field('label') || '初见之人', 外貌:field('appearance'), 着装:field('clothing')
    }}
  };
  scene = 'draft';
  folded.clear();
  render();
});
$('#theme').addEventListener('click', () => { dark = !dark; setTheme(); remember(); });
$('.skip').addEventListener('click', event => { event.preventDefault(); $('#reading').focus(); });
setTheme();
render();
