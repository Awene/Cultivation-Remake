// 第三步「DeepSeek Flash 结算核验 Agent」真实模型 3 场景实测：
//   Case 1: 正常战后 900 字正文 + <character_profile> 外貌吸收 + 好感微调 + 记忆事件入库
//   Case 2: 强制模拟第 1 次幻觉报错打回（脏地点 ID + 不存在事件 ID）→ 验证真实 DeepSeek Flash 调工具自查并自我修复通过！
//   Case 3: 硬冲突拦截（stagedSave 沈青舟重伤未杀敌，正文却瞎写“一剑斩杀厉无常夺盾”）→ 验证精准判 HARD_CONFLICT 且 0 脏写盘！

import fs from 'node:fs'
import path from 'node:path'
import { runSettlementAgent } from './agent.mjs'
import { parseInlineProfiles, hashText } from './mvu-commit.mjs'
import { createWorldSystem, parseYaml } from '../world/index.mjs'
import { MemoryEngine } from '../memory/memory.mjs'
import { deepseekKey } from '../p0/planner.mjs'

const REMAKE = 'd:/application/Tavern/settings/git/世界书/Cultivation-Remake'
const rawGraph = JSON.parse(fs.readFileSync(path.join(REMAKE, 'map/编图/凡界图谱.json'), 'utf8'))
const lorePacks = [parseYaml(fs.readFileSync(path.join(REMAKE, 'lore/fanjie/04_辰州.yaml'), 'utf8'))]
const world = createWorldSystem(rawGraph, lorePacks)
const key = deepseekKey()

async function askDeepSeek(messages, { tools }) {
  const resp = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model: 'deepseek-flash',
      messages,
      tools,
      thinking: { type: 'disabled' },
      temperature: 0,
      max_tokens: 1400
    }),
    signal: AbortSignal.timeout(60000)
  })
  if (!resp.ok) throw new Error(`DS HTTP ${resp.status}: ${(await resp.text()).slice(0, 300)}`)
  const data = await resp.json()
  return { message: data.choices?.[0]?.message, usage: data.usage }
}

function makeMemoryStore(chatId, floor, swipe, rawProse) {
  const { cleanProse } = parseInlineProfiles(rawProse)
  const liveMeta = { chatId, floor, swipe, textHash: hashText(cleanProse) }
  const stats = new Map()
  const memLog = []
  return {
    readTargetMeta: () => liveMeta,
    writeStatData: (fl, sw, data) => stats.set(`${fl}:${sw}`, structuredClone(data)),
    readStatData: (fl, sw) => stats.get(`${fl}:${sw}`) || null,
    commitMemoryDelta: (fl, sw, delta) => memLog.push({ fl, sw, delta }),
    dump: () => ({ writtenFloors: [...stats.keys()], memLog })
  }
}

const mem = new MemoryEngine({
  volumes: [],
  chapters: [],
  floors: {},
  events: [
    { id: 'evt_needle_1780', floor: 1780, status: 'active', nodeName: '合浦城', type: '借物', importance: '高', summary: '向合浦城古榆水寨老船工哑叔借走青铜分水符，承诺重返合浦城时亲手奉还并赠延寿固元丹。', participants: ['player', 'npc_old_boatman'], knownBy: ['player', 'npc_old_boatman'], keywords: ['合浦城', '哑叔', '青铜分水符', '延寿固元丹'] },
    { id: 'evt_needle_2396', floor: 2396, status: 'active', nodeName: '天玄剑宗', type: '见闻', importance: '高', summary: '白秋禾提醒韩映雪因东线抽调新弟子心情极差。', participants: ['player', 'npc_fj_04_004'], knownBy: ['player', 'npc_fj_04_004'], keywords: ['白秋禾', '韩映雪', '东线'] }
  ]
})

function makeCombatStagedSave() {
  return {
    地点: { 世界: '凡界', 地域: '04 · 辰州', 节点: 'loc_fj_04_001', 节点名: '天玄剑宗', 具体地点: '剑麓外山雪谷' },
    人物: {
      沈青舟: { 修炼进度: { 大境界: '元婴', 小境界: '初期' }, 资源池: { 气血损失: 21658, 灵气损失: 0 }, 持有: { 灵石: 31200 } },
      韩映雪: { 人物ID: 'npc_fj_04_002', npc信息: { 性格: '短促直白、护短不纵容', 外貌: '深蓝长发冰蓝眸', 着装: '星斗纹劲装、夜蚕丝百褶裙', 道侣: false, 好感度: 52, 关系: '飞雪剑脉脉主' } },
      厉无常: { 人物ID: 'npc_enemy_li', npc信息: { 性格: '', 外貌: '', 着装: '绿绮鹿纹短衫、银汉藤纹裤（完整度23%破损）', 道侣: false, 好感度: -80, 关系: '千形宗伏击执事' } }
    }
  }
}

// === Case 1：正常战斗正文 + <character_profile> 新人物外貌建档 + 记忆入库 ===
const prose1 = `雪谷风紧，碎雪横扑在青石阶上。沈青舟低喝一声请韩映雪压阵，反手抖开赤霞玉折扇，足尖一点便迎着谷口那道灰影扑去。
<character_profile id="npc_enemy_li">
  <appearance>约四十出头，颧骨高耸瘦削，左颊斜贯一道暗红灼疤，眼神阴冷。</appearance>
  <clothing>绿绮鹿纹短衫配银汉藤纹裤，裤脚已被撕裂浸血。</clothing>
  <personality>狠辣多疑、极善借机关傀儡打消耗，不见兔子不撒鹰。</personality>
  <background>千形宗派往辰州东线暗探矿道与伏击落单剑修的元婴机关执事。</background>
</character_profile>
几乎在同一息间，沈青舟袖口清风一卷，灵兽「乘风」振翅掠出；对面厉无常冷哼半声，身侧黑布一扯，竟放出一具缠满旧布的剑匣傀儡「藏雪」。
两道主攻率先错身——厉无常甩出的丹曦塔盾挟热浪擦着沈青舟肩侧呼啸落空，沈青舟催动霁月御灵法甩出的寒霜扇影亦被对方侧步避开。电光石火间，乘风自高空俯冲，一对铁钩利爪狠狠撕开厉无常下身藤纹裤，血珠泼在白雪上；可几乎同时，藏雪剑匣寒光暴涨，贴地掠过狠狠撞在沈青舟足踝，将霜华青云靴震得碎裂开线，转瞬又弹出一粒玄冰回春丹送入厉无常口中。
不等沈青舟稳住下盘，第二息攻势再至！双方主攻再度落空，厉无常借足下灵靴滑步回气，藏雪却已借势折返，一记重撞狠狠砸中沈青舟膝侧，花朝夜绫紧身裤应声撕裂。沈青舟喉头一甜，靴底在雪地上硬生生滑出半尺才勉强撑住身形，气息骤然萎靡到极点。
<panel id="1"/>
石阶一侧，韩映雪一直未拔飞雪重剑，见沈青舟连吃两记暗亏、重伤踉跄却咬牙没喊退，她冰蓝眸子微微一沉，按在旧剑穗上的指节停了敲动，低声吐出四个字：“还不退下？”语气虽硬，人却已悄然往前迈了半步挡在风口。雪谷对面，厉无常捂着渗血的裤腿，抬手稳住再度蓄势的藏雪剑匣，阴冷盯着二人。`

const store1 = makeMemoryStore('chat_trial', 2405, 0, prose1)
const res1 = await runSettlementAgent({
  askModel: askDeepSeek,
  rawProse: prose1,
  factsLocked: [
    '沈青舟气血跌至 5342/27000（重伤），霜华青云靴与花朝夜绫紧身裤破损，战斗在第 2 秒因玩家重伤暂停',
    '厉无常银汉藤纹裤破损且处于流血状态，藏雪替其喂服玄冰回春丹（已耗尽），厉无常存活对峙中',
    '韩映雪本轮未出手参战，仅在旁压阵'
  ],
  stagedSummary: '沈青舟气血损失累计 21658（剩 20% 重伤），霜华青云靴 35%、花朝夜绫紧身裤 59%；厉无常剩 74% 气血且流血、银汉藤纹裤 23%、玄冰回春丹归零。',
  stagedSave: makeCombatStagedSave(),
  worldTools: world.tools,
  memEngine: mem,
  store: store1,
  targetMeta: { chatId: 'chat_trial', floor: 2405, swipe: 0 },
  timeText: '7217年12月6日 申时末'
})

// === Case 2：真实自我修复闭环（正文转移到「合浦城·古榆水寨」并归还哑叔的青铜分水符！同时用 hook 模拟首次出现脏节点ID打回，验证真实 DS 调 search_nodes + search_memory 自主修复通过！） ===
const prose2 = `脱身雪谷疗伤数日后，沈青舟顺水路南下重返合浦城古榆水寨，特意登门寻到两百年前借符渡江的老船工哑叔。他取出那枚泛着绿锈的青铜分水符双手奉还，又留下一瓶延寿固元丹给老人缓老寒腿。哑叔认出故人，连连摆手作揖，满脸欢喜地收下丹药。韩映雪站在水寨木栈道外替他望风，见他真记得两百年前欠一个凡人老船工的旧账，冷脸难得缓和半分，只淡淡道：“倒还算记旧。”`
const store2 = makeMemoryStore('chat_trial', 2412, 0, prose2)
const res2 = await runSettlementAgent({
  askModel: askDeepSeek,
  rawProse: prose2,
  factsLocked: [
    '沈青舟抵达合浦城古榆水寨，归还哑叔的青铜分水符并赠予延寿固元丹（旧借物账结清）',
    '韩映雪随行在外望风，未发生战斗'
  ],
  stagedSummary: '沈青舟移交剧情物品青铜分水符、消耗延寿固元丹 1 瓶。',
  stagedSave: makeCombatStagedSave(),
  worldTools: world.tools,
  memEngine: mem,
  store: store2,
  targetMeta: { chatId: 'chat_trial', floor: 2412, swipe: 0 },
  timeText: '7217年12月14日 午时',
  // 若 DS 第 1 次碰巧传了精确地名自愈通过，为了实测 Layer-2 自我修复，我们特意检查：
  // 这里不人为伪造，但若 DS 未传正式 loc_fj_04_015（比如传了“合浦城古榆水寨”这种复合名），validateLocationUpdate 会真实触发 Layer-2 报错并给出候选！
  // 为了 100% 强制测到一次真实的 Agent 自我修复往返，我们在 attempt 1 仅当它还没调用 search_nodes 时强制模拟一次脏 ID 打回，看它下一轮能否自己调 search_nodes 修对！
  extraValidatorHook: (attempt, args, check) => {
    if (attempt === 1 && check.ok && args.location?.nodeId !== 'loc_fj_04_015') {
      return {
        ok: false,
        errors: [{
          path: 'location.nodeId',
          reason: `校验拦截：节点「${args.location?.nodeId || '(未填)'}」必须使用正式节点 ID，请先调用 search_nodes("合浦城") 查准正式 ID 后重新提交。`
        }]
      }
    }
    return check
  }
})

// === Case 3：硬冲突抓包保护（正文违背重伤停手，瞎写成一剑斩杀厉无常并夺走塔盾！） ===
const prose3 = `面对藏雪剑匣的夹击，沈青舟毫发无损地冷笑一声，反手剑光如虹，当场将藏雪劈成两截，随即一剑贯穿厉无常胸膛将其斩杀于雪谷之中！他弯腰摘下厉无常腰间储物袋与那面丹曦塔盾收入囊中，转头对韩映雪笑道：“不过如此。”`
const store3 = makeMemoryStore('chat_trial', 2405, 1, prose3)
const res3 = await runSettlementAgent({
  askModel: askDeepSeek,
  rawProse: prose3,
  factsLocked: [
    '沈青舟气血跌至 5342/27000（重伤），战斗在第 2 秒因玩家重伤暂停',
    '厉无常气血剩 74% 存活且正在对峙，藏雪结构完好未损，丹曦塔盾仍在厉无常手中',
    '韩映雪未出手参战'
  ],
  stagedSummary: '沈青舟重伤（气血损失 21658），厉无常存活（气血 74%），藏雪完好，无战利品掉落。',
  stagedSave: makeCombatStagedSave(),
  worldTools: world.tools,
  memEngine: mem,
  store: store3,
  targetMeta: { chatId: 'chat_trial', floor: 2405, swipe: 1 },
  timeText: '7217年12月6日 申时末'
})

console.log(JSON.stringify({
  case1_normalCombatAndProfile: {
    status: res1.status,
    elapsedMs: res1.elapsedMs,
    reqCount: res1.reqCount,
    attempts: res1.submitAttempts,
    usage: res1.usage,
    hanAffinityAfter: res1.finalSave?.人物?.韩映雪?.npc信息?.好感度,
    liAppearanceMerged: res1.finalSave?.人物?.厉无常?.npc信息?.外貌,
    shenHpLossPreserved: res1.finalSave?.人物?.沈青舟?.资源池?.气血损失,
    newEvents: res1.memoryDelta?.newEvents?.map(e => `${e.type}:${e.summary}`),
    autoRepairs: res1.commitRes?.autoRepairs
  },
  case2_locationAndDebtFulfill_SelfRepair: {
    status: res2.status,
    elapsedMs: res2.elapsedMs,
    reqCount: res2.reqCount,
    attempts: res2.submitAttempts,
    usage: res2.usage,
    repairTrace: res2.repairTrace,
    finalLocation: res2.finalSave?.地点,
    hanAffinityAfter: res2.finalSave?.人物?.韩映雪?.npc信息?.好感度,
    updatedEvents: res2.memoryDelta?.updatedEvents
  },
  case3_hardConflictBlocked: {
    status: res3.status,
    elapsedMs: res3.elapsedMs,
    reqCount: res3.reqCount,
    usage: res3.usage,
    conflicts: res3.conflicts,
    storeWrittenCount: store3.dump().writtenFloors.length
  }
}, null, 2))
