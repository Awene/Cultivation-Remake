import { resolveRound, 轮次种子 } from './round.mjs';

// 是否继续观战由叙事端决定，玩家离场不影响其他人的战斗。
export function 读取战斗状态(存档, 玩家名) {
  const 参战 = 存档.战况?.参战;
  return {
    战斗进行中: Object.hasOwn(存档, '战况'),
    玩家参战中: !!参战 && Object.hasOwn(参战, 玩家名) && !参战[玩家名].离场,
  };
}

// 存档只保留未结束的战况。常驻人物、共享功法按需装入，战后回执可独立交给叙事端。
export function 结算战斗(存档, 指令 = {}, { 开战, ...options } = {}) {
  const active = Object.hasOwn(存档, '战况');
  if (active && 开战) throw new Error('战斗正在进行，请续接当前战况');
  if (!active && !开战) throw new Error('战斗外需提供开战信息');
  const save = structuredClone(存档);
  const state = active ? save.战况 : structuredClone(开战);
  state.人物 ??= {};
  state.功法库 = save.功法库;
  const people = [];
  for (const [name, slot] of Object.entries(state.参战)) {
    if (Object.hasOwn(state.人物, name)) continue;
    if (!Object.hasOwn(save.人物, name)) throw new Error('未找到参战人物 ' + name);
    const p = save.人物[name];
    state.人物[name] = p;
    people.push(name);
    if (!active && p.战斗配装) state.参战[name] = { ...p.战斗配装, ...slot };
  }
  const { 战况, ...receipt } = resolveRound(state, 指令, options);
  for (const name of people) {
    const { 装备栏, 格挡策略 } = 战况.参战[name];
    const p = 战况.人物[name];
    p.战斗配装 = { 装备栏: structuredClone(装备栏), ...(格挡策略 !== undefined && { 格挡策略 }) };
    save.人物[name] = p;
    delete 战况.人物[name];
  }
  delete 战况.功法库;
  if (战况.结束) {
    delete save.战况;
    const { 结束原因, 胜方, 求饶方, 机关, 原因, 俘虏 } = 战况;
    receipt.结局 = { 结束原因, 胜方, ...(求饶方 && { 求饶方 }), ...(机关 && { 机关 }),
      ...(原因 && { 原因 }), ...(俘虏 && { 俘虏 }) };
  } else {
    delete 战况.结束;
    save.战况 = 战况;
  }
  return { 存档: save, ...receipt };
}

// 每个批次只返回一份最终存档。固定指令可直接重用，条件策略由本地程序逐轮求值。
export function 连续战斗(存档, 策略, { 轮数, 开战, 玩家名, 玩家声明以伤换伤, 种子 = 1, 战斗事件 } = {}) {
  if (!Number.isSafeInteger(轮数) || 轮数 < 1 || 轮数 > 20) throw new Error('连续战斗每次需指定 1～20 轮');
  if (!Number.isInteger(种子)) throw new Error('种子必须为整数');
  const 逐轮 = [];
  let current = 存档, 耗时秒 = 0, 停止原因 = '达到轮数';
  for (let i = 0; i < 轮数; i++) {
    const step = typeof 策略 === 'function'
      ? 策略({ 轮次: i + 1, 存档: current, 上轮: 逐轮.at(-1) })
      : { 指令: 策略 };
    if (!step || step.暂停原因) {
      停止原因 = step?.暂停原因 ?? '等待决策';
      break;
    }
    const 指令 = step.指令 ?? {};
    if (i && Object.values(指令).some(x => x?.主要?.类型 === '以伤换伤')) {
      停止原因 = '等待玩家声明以伤换伤';
      break;
    }
    const { 存档: next, ...r } = 结算战斗(current, 指令, {
      开战: i ? undefined : 开战, 玩家名, 玩家声明以伤换伤: i === 0 && 玩家声明以伤换伤,
      种子: 轮次种子(current.战况?.已过轮数 ?? 开战?.已过轮数 ?? 0, 种子),
      战斗事件: i === 0 && 战斗事件 ? 战斗事件 : step.战斗事件,
    });
    current = next;
    逐轮.push(r);
    耗时秒 += r.耗时秒;
    const p = r.轮后[玩家名];
    if (r.结局) 停止原因 = '战斗结束';
    else if (p && !r.轮前[玩家名]?.离场 && p.离场) 停止原因 = '玩家离场';
    else if (p && !p.离场 && p.气血 <= p.气血上限 * 0.3) 停止原因 = '玩家重伤';
    else if (r.战报.some(e => e.事件 === '以伤换伤')) 停止原因 = '以伤换伤已执行';
    else if (r.战报.some(e => e.事件 === '破甲' && e.卸下)) 停止原因 = '装备失效';
    else if (r.战报.some(e => ['求饶', '停战'].includes(e.事件))) 停止原因 = '停战交涉';
    else if (r.战报.some(e => e.事件 === '无效')) 停止原因 = '指令失效';
    else if (r.战报.some(e => e.事件 === '使用')) 停止原因 = '场景行动';
    else if (r.战报.some(e => e.事件 === '离场' && Object.hasOwn(next.战况.参战, e.目标)
      && !next.战况.参战[e.目标].集群)) 停止原因 = '有单位离场';
    else if (Object.keys(指令).some(name => next.战况.集群?.[name]?.在场数量 === 0
      || next.战况.集群?.[指令[name]?.主要?.目标]?.在场数量 === 0)) 停止原因 = '集群离场';
    else continue;
    break;
  }
  const 结局 = 逐轮.at(-1)?.结局;
  return { 存档: current, 逐轮, 耗时秒, 停止原因, ...(结局 && { 结局 }) };
}
