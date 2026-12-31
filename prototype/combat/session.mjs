import { 状态 } from './rules.mjs';
import { 本轮实践 } from './experience.mjs';
import { resolveRound, 轮次种子 } from './round.mjs';
import { 回写遭遇单位, 交付俘获单位 } from './companions.mjs';
import { 附器中 } from '../character/spirits.mjs';
import { isInvisible, prepareRelicTransfer } from '../inventory/relics.mjs';
import { 兽尸, 存素材 } from '../inventory/materials.mjs';

// 是否继续观战由叙事端决定，玩家离场不影响其他人的战斗。
export function 读取战斗状态(存档, 玩家名) {
  const 参战 = 存档.战况?.参战;
  return {
    战斗进行中: Object.hasOwn(存档, '战况'),
    玩家参战中: !!参战 && Object.hasOwn(参战, 玩家名) && !参战[玩家名].离场
      && !Object.hasOwn(存档.战况.人物 ?? {}, 玩家名) && !附器中(存档.人物?.[玩家名]),
  };
}

// 存档只保留未结束的战况。常驻人物、功法库和物品库由存档提供。
export function 结算战斗(存档, 指令 = {}, { 开战, ...options } = {}) {
  const active = Object.hasOwn(存档, '战况');
  if (active && 开战) throw new Error('战斗正在进行，请续接当前战况');
  if (!active && !开战) throw new Error('战斗外需提供开战信息');
  const save = structuredClone(存档);
  const state = active ? save.战况 : structuredClone(开战);
  // 单轮样例也可作为开战输入。物品库只在存档根部保存一份，供后续各轮复用。
  if (state.物品库) {
    save.物品库 ??= state.物品库;
    delete state.物品库;
  }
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
  if(!active && Object.hasOwn(state,'技艺实践')) throw Error('开战不能预填技艺实践');
  const 常驻参战者 = new Set(people);
  const 实践 = 本轮实践(常驻参战者);
  const result = resolveRound(state, 指令, {
    ...options, 物品库: save.物品库, 保留名: new Set(Object.keys(save.人物)),
    核验隐身离场: name => {
      if (!常驻参战者.has(name) || !isInvisible(save, name)) return false;
      if (!active || name !== options.隐身离场 || options.战斗事件 || Object.keys(指令).length)
        throw Error('隐身中不能参战，请先显形或完成隐身脱战');
      return true;
    },
    核验灵宝转交: (from, to, id, actors) => {
      if (!save.天地灵宝) return;
      // 本轮可能连续转交。用最新背包核验，仅把常驻人物映射进存档，临时单位不能承接授权。
      const 人物 = { ...save.人物 };
      for (const name of people) 人物[name] = actors[name];
      return prepareRelicTransfer({ ...save, 人物 }, actors[from], actors[to], id);
    },
    常驻参战者, 记录实践: 实践.使用, 玩家名: people.includes(options.玩家名) ? options.玩家名 : undefined,
  });
  const { 战况 } = result;
  const 收获 = 实践.汇总(战况);
  if (收获?.length) result.技艺成长 = 收获;
  for (const name of people) {
    const { 装备栏, 格挡策略 } = 战况.参战[name];
    const p = 战况.人物[name];
    p.战斗配装 = { 装备栏: structuredClone(装备栏), ...(格挡策略 !== undefined && { 格挡策略 }) };
    save.人物[name] = p;
    delete 战况.人物[name];
  }
  delete 战况.功法库;
  if (战况.结束) {
    回写遭遇单位(save, result);
    交付俘获单位(save, result);
    delete save.战况;
    const { 结束原因, 胜方, 求饶方, 机关, 原因, 俘虏 } = 战况;
    result.结局 = { 结束原因, 胜方, ...(求饶方 && { 求饶方 }), ...(机关 && { 机关 }),
      ...(原因 && { 原因 }), ...(俘虏 && { 俘虏 }) };
    // 轮后离场和俘虏名单保留给搜刮与剧情。只清本战俘获的常驻人物，单位已由易主流程处理。
    for (const { 名称, 俘获者 } of 俘虏 ?? []) {
      if (!常驻参战者.has(名称)) continue;
      const pool = save.人物[名称].资源池;
      pool.常规状态 = pool.常规状态.filter(x => x.名称 !== '被拘禁' || x.来源 !== 俘获者);
    }
    const 胜者=people.filter(n=>胜方!=null&&战况.参战[n].阵营===胜方&&!战况.参战[n].离场);
    for(const {名称,主人,单位,数量} of result.待收尸??[]){
      const 接收人=主人??(胜者.includes(options.玩家名)?options.玩家名:胜者[0]);
      const 素材=兽尸(名称,单位);
      const h=save.人物[接收人]?.持有;
      const 物品ID=h&&存素材(save,h,素材,数量);
      (result.结局.遗骸??=[]).push({名称:素材.名称,数量,...(h?{接收人,物品ID}:{素材})});
    }
    delete result.待收尸;
  } else {
    delete 战况.结束;
    save.战况 = 战况;
  }
  delete result.战况;
  return { 存档: save, ...result };
}

// 在开关已写入的候选上即时结算。观战或已经离场不重结，队友尚在交战时保留战况。
export function 隐身脱战(save, who) {
  const slot = save.战况?.参战?.[who];
  if (!slot || slot.离场 || Object.hasOwn(save.战况.人物 ?? {}, who)) return;
  if (!isInvisible(save, who)) throw Error('仅已获准且已开启隐身的人物可以隐身脱战');
  const { 存档, ...step } = 结算战斗(save, {}, { 玩家名: save.玩家名 ?? '沈青舟', 隐身离场: who });
  if (!存档.战况) delete save.战况;
  Object.assign(save, 存档);
  const { 结局, 技艺成长 } = step;
  return { 逐轮: [step], 耗时秒: 0, 停止原因: 结局 ? '战斗结束' : '玩家离场',
    ...(结局 && { 结局 }), ...(技艺成长 && { 技艺成长 }) };
}

// 每个批次只返回一份最终存档。固定指令可直接重用，条件策略由本地程序逐轮求值。
export function 连续战斗(存档, 策略, { 轮数, 开战, 玩家名, 玩家声明以伤换伤, 种子 = 1, 战斗事件, 自动战斗 = /** @type {boolean|'改令'} */ ('改令'), 自动用物, 记录决策, 单轮执行 = false, 轮末寿尽, 推进时钟 } = {}) {
  if (!Number.isSafeInteger(轮数) || 轮数 < 1 || 轮数 > 20) throw new Error('连续战斗每次需指定 1～20 轮');
  if (!Number.isInteger(种子)) throw new Error('种子必须为整数');
  const 逐轮 = [];
  // 固定动作可重复，准备只提交一次。动态策略可在任一轮提出新的调整。
  const 后续指令 = typeof 策略 === 'function' ? null : Object.fromEntries(
    Object.entries(策略 ?? {}).map(([id, plan]) => {
      if (!plan?.准备) return [id, plan];
      const { 准备, ...其余 } = plan;
      return [id, 其余];
    }),
  );
  let current = 存档, 耗时秒 = 0, 停止原因 = '达到轮数';
  for (let i = 0; i < 轮数; i++) {
    const step = typeof 策略 === 'function'
      ? 策略({ 轮次: i + 1, 存档: current, 上轮: 逐轮.at(-1) })
      : { 指令: i ? 后续指令 : 策略 };
    if (!step || step.暂停原因) {
      停止原因 = step?.暂停原因 ?? '等待决策';
      break;
    }
    const 指令 = step.指令 ?? {};
    const 轮初 = current.战况 ?? 开战;
    // 单轮执行仍允许补齐未指定的动作，危险预停只用于连续托管。
    const 托管检查 = !(单轮执行 && 轮数===1) && 自动战斗 === true && 玩家名 && Object.hasOwn(current.人物 ?? {},玩家名)
      && Object.hasOwn(轮初?.参战 ?? {},玩家名) && !轮初.参战[玩家名].离场
      && !Object.hasOwn(轮初.人物 ?? {},玩家名) ? {} : undefined;
    if (i && Object.values(指令).some(x => x?.主要?.类型 === '以伤换伤')) {
      停止原因 = '等待玩家声明以伤换伤';
      break;
    }
    const { 存档: next, ...r } = 结算战斗(current, 指令, {
      开战: i ? undefined : 开战, 玩家名, 玩家声明以伤换伤: i === 0 && 玩家声明以伤换伤, 自动战斗, 自动用物, 托管检查, 记录决策, 轮末寿尽,
      种子: 轮次种子(current.战况?.已过轮数 ?? 开战?.已过轮数 ?? 0, 种子),
      战斗事件: i === 0 && 战斗事件 ? 战斗事件 : step.战斗事件,
    });
    // 连续托管先试算后提交。返回相同的笼统危险提示，单轮入口仍按原种子真实结算。
    if (托管检查) {
      if (['死亡','寿尽','被俘获'].includes(r.轮后[玩家名]?.离场)) { 停止原因 = '玩家遇险'; break; }
      if (托管检查.同伴遇险) { 停止原因 = '同伴遇险'; break; }
      if (托管检查.明显劣势) { 停止原因 = '明显劣势'; break; }
    }
    // 时钟同样在试算副本内推进，预停废弃整轮，观战受伤或寿尽也不能继续托管。
    const 玩家死亡=推进时钟?.(next,r.耗时秒,轮初);
    // 轮初已离场的主角只随场外时钟结算。战报也应显示本秒毒伤、恢复和到期后的结果。
    const viewer = r.轮后[玩家名];
    if (推进时钟 && r.耗时秒 && viewer?.离场 && 轮初.参战[玩家名]?.离场
        && !Object.hasOwn(轮初.人物 ?? {}, 玩家名)) {
      const person = next.人物[玩家名];
      viewer.气血 = Math.max(0, viewer.气血上限 - person.资源池.气血损失);
      viewer.灵气 = Math.max(0, viewer.灵气上限 - person.资源池.灵气损失);
      viewer.寿命 = person.寿元.寿命;
      viewer.状态 = 状态(person).map(x => x.显示名 ?? x.名称);
    }
    if (玩家死亡 && !单轮执行) { 停止原因='玩家遇险'; break; }
    current = next;
    逐轮.push(r);
    耗时秒 += r.耗时秒;
    const p = Object.hasOwn(next.战况?.参战 ?? {}, 玩家名) && !Object.hasOwn(next.战况.人物, 玩家名)
      ? r.轮后[玩家名] : undefined;
    if (玩家死亡) 停止原因 = '玩家遇险';
    else if (r.结局) 停止原因 = '战斗结束';
    else if (r.交涉 || !r.耗时秒) 停止原因 = '停战交涉';
    else if (托管检查?.傀儡损坏) 停止原因 = '傀儡损坏';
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
  const { 结局, 交涉, 技艺成长 } = 逐轮.at(-1) ?? {};
  return { 存档: current, 逐轮, 耗时秒, 停止原因, ...(技艺成长 && { 技艺成长 }), ...(结局 && { 结局 }), ...(交涉 && { 交涉 }) };
}
