// 沿用装备和功法的短名、别名、报价及联动信息。只替换阵法的触发时机和受益方。
import { 生产辅助项 } from '../effects/practice.mjs';
import { 模板 } from '../effects/catalog.mjs';

const 光环项 = ['P01','P04','P05','P07','P08','P09','P16','P19','P25','P29','P41'];
const 弱化 = { P01:'削弱伤害', P07:'减速', P08:'削弱命中', P09:'削弱闪避' };
const 友方 = ['A02血','A02灵','A14','A05蓄','A07普','A07强'];

function 词条(t, 触发, 目标, make, describe, extra = {}) {
  return { ...t, ...extra, 触发, 生成(n) {
    const data = make(n);
    return { 效果: { 触发, 目标, ...data }, 描述: describe(n, data) };
  } };
}
function aura(t, 弱 = false) {
  const extra = 弱 ? { 名称: 弱化[t.编号], 别名: t.编号 === 'P07' ? ['削弱遁速'] : [], 倾向:'控制' }
    : t.编号 === 'P01' ? { 别名:[] } : t.编号 === 'P07' ? { 别名:['加速'] } : {};
  const target = 弱 ? '敌方' : '友方';
  return 词条(t, '阵法光环', target, n => {
    const item = {};
    t.写入(item,n);
    const [[修正,值]] = Object.entries(item.效果);
    return { 修正, 数值: 弱 ? 值.replace('+','-') : 值 };
  }, (_, e) => {
    const up = e.数值.startsWith('+');
    const suffix = ['控制抵抗','灵防'].includes(e.修正) ? ' 个百分点' : '';
    const label = e.修正 === '受伤倍率' ? '受到的伤害' : e.修正;
    return '光环使阵中' + target + label + (up ? '提高 ' : '降低 ') + e.数值.slice(1) + suffix + '。';
  }, extra);
}
export function 构造阵法词池(辅助) {
  const items = 生产辅助项.map(名称=>词条({编号:'P54',名称,倾向:'辅助',专用:true},
    '阵法自身','本阵',n=>({修正:名称,数值:'+'+n+'%'}),n=>'布阵时'+名称+'强度为 '+n+'%。'));
  items.push(词条({编号:'P44',名称:'聚灵',倾向:'辅助',别名:['聚灵阵','灵气浓度','打坐','修炼速度'],专用:true},
    '阵法自身','本阵', n=>({聚灵:n}), n=>'在此阵中打坐时，灵气浓度提高 '+n+'%。'));
  for (const t of 模板) {
    if (光环项.includes(t.编号) && t.触发 === '常驻') {
      items.push(aura(t));
      if (弱化[t.编号]) items.push(aura(t,true));
    }
    // 嘲讽依赖一个能被人物动作直接选中的施加者。
    if (t.触发 === '命中后' && t.名称 !== '嘲讽')
      items.push(词条(t,'阵法轮初','敌方', n=>({ 施加状态:t.名称, 层数:n }),
        n=>'每轮开始，向范围内每名敌人施加 '+n+' 层'+t.名称+'。'));
    if (t.编号 === 'A08爆') items.push(词条(t,'阵法轮初','敌方', n=>({ 引爆灼烧:n }),
      n=>'每轮施加状态后，引爆范围内达到阈值的灼烧，每消耗一层造成 '+n+' 点火系伤害。'));
    if (t.编号 === 'A12') items.push(词条(t,'阵法自身','本阵', n=>({ 反伤:n }),
      n=>'阵法受击时，将实际损失灵气的 '+n+'% 反震给攻击者。'));
    if (t.编号 === 'P37') items.push(词条(t,'阵法自身','本阵', n=>({ 坚韧度:n }),
      n=>'本阵坚韧度提高 '+n+' 点。'));
  }
  for (const t of 辅助.filter(x=>友方.includes(x.编号))) {
    items.push(词条(t,'阵法轮初','友方', n=>{
      const {触发,...data}=t.生成(n).效果;
      return data;
    }, n=>'每轮开始，'+t.生成(n).描述.replace('目标','范围内的友方')));
  }
  items.push(词条({编号:'A11',名称:'伤害',倾向:'进攻',别名:['攻击','追加伤害','落雷']},
    '阵法轮初','敌方', n=>({伤害:n}), n=>'每轮开始，对范围内每名敌人造成 '+n+' 点本阵五行伤害。'));
  items.push(词条({编号:'A02灵',名称:'削减灵气',倾向:'控制',别名:['削灵','扣灵气']},
    '阵法轮初','敌方', n=>({削减灵气:n}), n=>'每轮开始，扣除范围内每名敌人 '+n+' 点灵气。'));
  return items;
}
