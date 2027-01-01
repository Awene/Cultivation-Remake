// 条件修正嵌入对应判定，事件联动在本次结果确定后排队。触发次数由结算器统一管理。
export const 修正时机 = {
  出招时: ['伤害', '穿透', '灵穿', '暴击门槛'],
  命中判定前: ['命中'], 确定覆盖前: ['攻击范围'], 扣完整度前: ['完整度损失'],
  伤害计算前: ['伤害', '暴击倍率', '穿透', '灵穿'], 俘获判定前: ['俘获判定'],
  周期结算时: ['周期效果量'], 环境伤害前: ['受伤倍率'],
};
// 生成器和战斗校验共用这张表。每次只选择一项操作，避免同一事件自行触发。
export const 自身联动 = {
  格挡成功后: ['获得蓄力', '恢复气血', '恢复灵气', '获得护盾'],
  闪避后: ['获得蓄力', '恢复气血', '恢复灵气', '获得护盾'],
  获得蓄力后: ['恢复气血', '恢复灵气', '获得护盾'],
  恢复气血后: ['获得蓄力', '恢复灵气', '获得护盾'],
};
const 动作表 = {
  ...自身联动,
  造成气血伤害后: ['吸血'], 获得蓄力后: [...自身联动.获得蓄力后, '追加伤害'],
  闪避后: [...自身联动.闪避后, '施加状态'],
  受到攻击伤害后: ['反伤'], 代受后: ['获得护盾'],
  本件损坏后: ['施加状态'], 施加状态前: ['追加层数'], 受到状态前: ['阻止'],
  施加状态后: ['引爆'], 消耗蓄力后: ['每层回灵'], 驱散后: ['每层蓄力'],
  放出后: ['施加状态'], 灵兽造成伤害后: ['恢复灵气'], 支付前: ['转耗'],
};
const 通用时机 = new Set(['战斗开始', '战斗结束', '入场', '同伴离场后', '队友离场后', '轮初', '轮末', '收回后',
  '挣脱成功后', '干扰成功后', '俘获成功后', '逃跑成功后', '阵法受击后', '阵法结成后', '阵法消散后',
  '环境伤害后', '保护拦截后', '本件受损后', '本件卸下后']);
const 通用动作 = ['恢复灵气', '恢复气血', '获得护盾', '获得蓄力', '施加状态', '驱散', '补充状态'];
const 条件项 = ['自身气血低于', '目标气血低于', '意图', '方式', '部位', '徒手', '暴击', '集群', '体型', '环境', '状态', '类别', '原因', '灵根'];
const 五行 = ['金', '木', '水', '火', '土', '混沌'];
export const 灵根词 = 五行.map(x => x + '灵根');
const 正整数 = n => Number.isSafeInteger(n) && n > 0;
const 文本 = v => typeof v === 'string' && !!v.trim();
const 比例 = v => 文本(v) && /^\d+(\.\d+)?%$/.test(v) && parseFloat(v) > 0 && Number.isFinite(parseFloat(v));
const 数值 = v => 文本(v) && /^[+-]\d+(\.\d+)?%?$/.test(v) && Number.isFinite(parseFloat(v));
const 对象 = v => !!v && typeof v === 'object' && !Array.isArray(v);
const 数量 = v => 正整数(v) || v === '全部';
const 伤害 = x => 文本(x?.名称) && 五行.includes(x.五行);
const 校验 = {
  吸血: 比例, 反伤: 比例, 追加伤害: x => 伤害(x) && 正整数(x.伤害),
  施加状态: x => 文本(x) || 对象(x) && ['强化', '弱化'].includes(x.类型) && 文本(x.参数) && 数值(x.数值),
  阻止: x => x === true, 追加层数: x => x === '本次' || 正整数(x),
  引爆: x => 伤害(x) && 正整数(x.每层伤害) && (正整数(x.阈值) || x.阈值 === '3S') && 数量(x.消耗),
  转耗: x => ['气血', '灵气'].includes(x?.从) && ['气血', '灵气'].includes(x.到) && x.从 !== x.到
    && 比例(x.比例) && parseFloat(x.比例) <= 100 && Number.isFinite(x.倍率) && x.倍率 > 0,
  驱散: x => ['弱', '强'].includes(x?.等级) && 文本(x.状态) && 数量(x.层数),
  补充状态: x => 文本(x?.状态) && 正整数(x.层数),
};

export function 校验触发效果(effects) {
  if (effects === undefined) return;
  if (!Array.isArray(effects)) throw new Error('装备触发效果应为数组');
  for (const e of effects) {
    if (!对象(e)) throw new Error('装备触发效果无效');
    const { 触发, 条件 = {}, ...action } = e;
    const invalid = () => { throw new Error('触发效果无效 ' + 触发); };
    if (!对象(条件) || Object.keys(条件).some(k => !条件项.includes(k))) invalid();
    for (const [k, v] of Object.entries(条件)) {
      if (k === '灵根' && !五行.includes(v)) invalid();
      if (k.endsWith('低于') ? !(v > 0 && v <= 100 && Number.isFinite(v))
        : ['徒手', '暴击', '集群'].includes(k) ? typeof v !== 'boolean' : !文本(v)) invalid();
    }
    if (Object.hasOwn(修正时机, 触发)) {
      if (!修正时机[触发].includes(action.修正) || !数值(action.数值)
        || Object.keys(action).some(k => !['修正', '数值', '按层数'].includes(k))
        || (action.修正 === '暴击门槛' && !/^[+-]\d+$/.test(action.数值))
        || ('按层数' in action && (触发 !== '伤害计算前' || !文本(action.按层数)))) invalid();
      continue;
    }
    const options = 通用时机.has(触发) ? 通用动作 : Object.hasOwn(动作表, 触发) ? 动作表[触发] : [];
    const [key] = Object.keys(action);
    if (!options.includes(key) || Object.keys(action).length !== 1 || !(校验[key] ?? 正整数)(action[key])) invalid();
    if (['施加状态前', '受到状态前', '施加状态后', '驱散后'].includes(触发) && !条件.状态) invalid();
  }
}

function 匹配(条件, ctx) {
  return !条件 || Object.entries(条件).every(([k, value]) => {
    if (k === '灵根') return ctx.自身读数?.灵根?.五行?.includes(value) === true;
    if (k === '自身气血低于' || k === '目标气血低于') {
      const v = k === '自身气血低于' ? ctx.自身读数 : ctx.目标读数;
      return v && v.气血 * 100 < value * v.气血上限;
    }
    return ctx[k] === value;
  });
}

// 每轮新建。试算只读候选，提交后才占次数。一次范围招式复用同一批判定。
export function 本轮触发器({ 读取来源, 选择目标, 执行, 记录 }) {
  const used = new Set(), queue = [];
  let active = false;
  function once(owner, source, index) {
    const key = JSON.stringify([owner, source, index]);
    if (used.has(key)) return false;
    used.add(key);
    return true;
  }

  function* 候选(n, name, ctx = {}) {
    for (const { 来源, 类别, 效果 } of 读取来源(n, ctx, name)) {
      for (const [i, e] of 效果.entries()) {
        if (e.触发 !== name || !匹配(e.条件, ctx)) continue;
        if (类别 === '功法' && name === '出招时' && !e.条件) continue;
        const key = JSON.stringify([n, [类别, 来源], i]);
        if (!used.has(key) || ctx.批次?.has(key)) yield { key, e, 来源, index: i };
      }
    }
  }

  function 提交(n, item, ctx) {
    const { key, e, 来源 } = item;
    if (ctx.批次?.has(key)) return true;
    if (used.has(key)) return false;
    used.add(key);
    ctx.批次?.add(key);
    记录(n, e, 来源, ctx);
    return true;
  }

  function emit(持有者, 时机, 上下文 = {}) {
    queue.push({ 持有者, 时机, 上下文: { ...上下文, 批次: undefined } });
    if (active) return;
    active = true;
    try {
      for (const { 持有者: n, 时机: name, 上下文: ctx } of queue) {
        for (const item of 候选(n, name, ctx)) {
          const { e, 来源 } = item;
          const target = e.追加伤害 ? 选择目标(n, ctx.目标) : ctx.目标;
          if (e.追加伤害 && !target) continue;
          if (!提交(n, item, ctx)) continue;
          执行(n, e, { ...ctx, 来源, 目标: target });
        }
      }
    } finally {
      queue.length = 0;
      active = false;
    }
  }
  return { once, emit, 候选, 提交 };
}
