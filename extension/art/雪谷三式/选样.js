// 静态美术样例。仅在当前页面联动，不接入 TT、聊天或存档。
const one = (s, root = document) => root.querySelector(s);
const all = (s, root = document) => [...root.querySelectorAll(s)];
const themes = [
  ['A', '松雪墨卷', ['#fffaf1','#cec5b4','#363834','#ad4232']],
  ['B', '玉阙流光', ['#f7fffe','#b5e2dc','#197670','#c4a369']],
  ['C', '金笺鹤影', ['#fff7eb','#efd3b4','#ad4739','#b88d4a']]
];
const body = document.body;
const pressed = (button, on) => button.setAttribute('aria-pressed', String(on));
for (const [letter, name, palette] of themes) {
  const card = one('#sample').content.firstElementChild.cloneNode(true);
  card.className = letter;
  one('h2', card).textContent = name;
  one('.letter', card).textContent = letter;
  one('.swatch', card).innerHTML = palette.map(color => '<i style="background:'+ color +'"></i>').join('');
  const motif = {A:'cloud',B:'jade',C:'petal'}[letter];
  for (const slot of all('.flourish, .enter i', card)) {
    slot.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#'+ motif +'"/></svg>';
  }
  one('main').append(card);
  const pick = document.createElement('button');
  pick.textContent = letter + ' ' + name;
  pressed(pick, letter === body.dataset.style);
  pick.onclick = () => {
    body.dataset.style = letter;
    all('.compact button').forEach(b => pressed(b, b === pick));
  };
  one('.compact').append(pick);
}

function view(id) {
  body.dataset.view = id;
  all('nav button').forEach(b => pressed(b, b.dataset.view === id));
  all('details').forEach(d => d.open = id === 'story');
  window.scrollTo(0, 0);
}
function statusPage(index) {
  all('article').forEach(card => {
    all('.tabs button', card).forEach((b,i) => pressed(b, i === index));
    all('.page', card).forEach((p,i) => p.hidden = i !== index);
  });
}
function field(selector, value) {
  const isName = selector === 'input';
  all(selector).forEach(f => { if (f.value !== value) f.value = value; });
  all(isName ? '.name' : '.root').forEach(el => el.textContent = value.trim() || '沈青舟');
}
for (const selector of ['input','select']) {
  all(selector).forEach(f => f.oninput = () => field(selector, f.value));
}
all('details').forEach(d => d.ontoggle = () => {
  all('details').forEach(other => {if(other.open !== d.open) other.open = d.open;});
});
all('nav button').forEach(b => b.onclick = () => view(b.dataset.view));
all('.enter').forEach(b => b.onclick = () => {view('story'); one('nav [data-view="story"]').focus({preventScroll:true});});
all('.tabs button').forEach(b => b.onclick = () => statusPage(all('button', b.parentElement).indexOf(b)));
one('#dark').onclick = RemakeTheme.toggle;
RemakeTheme.subscribe(on => {
  body.classList.toggle('dark',on);
  pressed(one('#dark'), on);
  one('#dark use').setAttribute('href', on ? '#sun' : '#moon');
  one('#dark span').textContent = on ? '浅色底' : '深色底';
});
one('#reset').onclick = () => {
  field('input','沈青舟');
  field('select','水木双灵根');
  statusPage(0);
  view('all');
};
