import {test} from 'node:test'
import assert from 'node:assert/strict'
import {层级, 基数, 连续修正, 命中, 傀儡参数} from './cultivation-remake/lib/combat/rules.mjs'
import {命中预估} from './cultivation-remake/lib/combat/preparation.mjs'
import {技艺换算} from './cultivation-remake/lib/growth/scales.mjs'
import {根基修速, 境界标尺, 每年秒数} from './cultivation-remake/lib/growth/cultivation.mjs'
import {突破参数, 对抗} from './cultivation-remake/lib/growth/breakthrough.mjs'
import {行程秒数} from './cultivation-remake/lib/growth/scene.mjs'
import {技艺成长} from './cultivation-remake/lib/growth/proficiency.mjs'
import {自练后} from './cultivation-remake/lib/growth/self-training.mjs'
import {判定, 实践收益} from './cultivation-remake/lib/noncombat/check.mjs'
import {估值} from './cultivation-remake/lib/economy/value.mjs'
import {喂养} from './cultivation-remake/lib/companions/growth.mjs'
import {参考报酬} from './cultivation-remake/lib/quests/rewards.mjs'
import {化形许可} from './cultivation-remake/lib/companions/transform.mjs'
import {槽数} from './cultivation-remake/lib/companions/skills.mjs'
import {timeBudget} from './cultivation-remake/lib/npc/time-budget.mjs'
import {gatherPeriod} from './cultivation-remake/lib/npc/livelihood.mjs'
import {cutawayLimit} from './cultivation-remake/lib/npc/cutaways.mjs'
import {resolveIncident} from './cultivation-remake/lib/npc/encounters.mjs'
import './cultivation-remake/ui/tutorial/fundamentals.js'
import './cultivation-remake/ui/tutorial/cultivation.js'
import './cultivation-remake/ui/tutorial/combat.js'
import './cultivation-remake/ui/tutorial/crafting.js'

const chapters = Object.values(globalThis.RemakeTutorialMath)
const pages = chapters.flat()
const 修炼进度 = {大境界:'筑基', 小境界:'前期'}

function example(title, ...parts) {
  const page = pages.find(p => p.title === title)
  assert(page, title)
  for (const part of parts) assert(page.example.includes(String(part)), title + ' 缺少 ' + part)
}

test('十卷均为完整对页，每条公式可由标题唯一查找，且附说明与算例', () => {
  assert.equal(chapters.length, 10)
  assert.equal(new Set(pages.map(p => p.title)).size, pages.length)
  for (const section of chapters) assert(section.length > 0 && section.length % 2 === 0)
  for (const p of pages) {
    assert(p.title.trim() && p.formula.trim() && p.example.trim())
    assert(p.steps.length >= 2 && p.steps.every(([key, text]) => key.trim() && text.trim()), p.title)
  }
})

test('卷一 · 取整、熟练度的两种用途和加成叠算', () => {
  const L = 层级('筑基', '中期')
  example('先看境界和层级', L, '取 ' + 基数(L))
  const skill = 技艺换算(2, 5000)
  example('熟练度如何换成分数', '判定分 ' + skill.判定分, '威力加值 ' + skill.威力加值)
  const sources = ['+20%','+10%','-5%','+8','+3','-2'].map(伤害 => ({效果:{伤害}}))
  example('同名加成能叠几层', '＝ ' + 连续修正(80, '伤害', sources))
})

test('卷二至四 · 三天打坐、冲关强度与差一分的门槛', () => {
  const years = 境界标尺({大境界:'炼气', 小境界:'前期'}).标准年数
  const speed = 根基修速({品阶:'三灵根'}, {气感:10, 根骨:10}).倍率
  const yearly = 100 / years * speed * 1 * .8 * 1.25
  example('算一次完整打坐', '＝' + Number(yearly.toFixed(8)) + ' 点', (yearly * 3 * 86400 / 每年秒数).toFixed(4))
  const base = {灵根:{品阶:'四灵根'}, 属性:{悟性:10}, 修炼进度:{丹毒:0, 天谴:0}}
  const gate = 突破参数(base, 83)
  assert.equal(对抗(gate).达标, false)
  assert.equal(对抗(gate, 2).达标, true)
  example('冲大境先看哪条线', '差 ' + 对抗(gate).还差 + ' 分', 对抗(gate, 2).强度 + ' ≥ 83')
  const 常规状态 = [2,4,-3].map(突破强度 => ({层数:1, 效果:{突破强度}}))
  const buffed = 突破参数({...base, 属性:{悟性:12}, 资源池:{常规状态}}, 83)
  example('冲关强度从哪来', '＝' + 对抗(buffed, 6).强度)
})

test('卷五六 · 同一对掷骰由普通命中变为精准落空，预估须含特殊骰面', () => {
  const 攻 = {L:2, 技艺:{炼体:0}}, 守 = {L:2, 遁速:0}
  const resolve = (难度, a = 12, b = 8) => 命中(攻, 守, '近身', 难度, a, b, null, null, () => .5)
  const plain = resolve(0), aimed = resolve(4)
  assert.equal(plain.结果, '命中')
  assert.equal(aimed.攻分, aimed.守分)
  assert.equal(aimed.结果, '未命中')
  example('一击如何命中', '得 ' + plain.攻分, '守方得 ' + aimed.守分 + '，平分落空')
  const counts = {命中:0, 暴击:0, 未命中:0}
  for (let i = 1; i <= 20; i++) for (let j = 1; j <= 20; j++) counts[resolve(0, i, j).结果]++
  const rate = 命中预估({攻, 守, 方式:'近身'}).命中
  assert.equal(rate, (counts.命中 + counts.暴击) / 400)
  example('托管怎样估计命中率', counts.命中 + ' 种', counts.暴击 + ' 种', rate * 100 + '%')
})

test('卷七 · 残本、自练、困难阵法和实践', () => {
  const gain = 完整度 => 技艺成长({人物L:2, 来源L:2, 途径:'典籍参悟', 品质:'玄', 悟性:10, 原值:2500, 完整度}).实得
  example('读书能长多少技艺', '全本得 ' + gain(100), '＝ ' + gain(70))
  example('自练的时间与回报', 自练后(0, 10000, .24, .96).toFixed(2))
  const result = 判定({scene:'破解阵法'}, {
    修炼进度, 属性:{悟性:13}, 技艺:{战斗类:{阵法:300}}, 辅助:{装备:[{场景:'破解阵法', 分值:1}]}
  }, {修炼进度, 难度:'困难'})
  example('战外判定怎么算', '总分 ' + result.主动方.合计, '超出 ' + result.差值, result.结果)
  example('实践如何涨熟练度', '＝ ' + 实践收益(2, 2, '困难', false, 5000).实得 + ' 点')
})

test('卷八至十 · 装备估价、喂养、傀儡、路程与委托', () => {
  const sword = 估值({类型:'武器', 大境界:'筑基', 品质:'玄', 制造加成:10}, {完整度:50})
  example('残剑与丹药如何估价', sword.单价.toLocaleString('en-US') + ' 灵石')
  const 鹿 = {数量:1, 成长:{五行:'木'}, 修炼进度:{...修炼进度, 修炼进度:0}, 寿元:{年龄:1,寿命:100}}
  const 甲 = {修炼进度, 持有:{物品:{}, 灵兽:{鹿}}, 技艺:{生产类:{驯兽:4000}},
    战斗配装:{装备栏:{}}, 资源池:{常规状态:[]}, 运转功法:{}}
  const feed = 喂养({人物:{甲}}, '甲', '鹿', {五行精华:{金:0, 木:60, 水:40, 火:0, 土:0}}, 1)
  example('一份素材涨多少修为', '＝ ' + feed.每份)
  const p = 傀儡参数({大境界:'筑基', 品质:'玄', 体型:'中型', 五行精华:{木:20, 水:30}, 灵气容量:130})
  example('傀儡能扛几下', '＝ ' + p.结构上限, '各 ' + p.属性值, '＝ ' + p.技艺)
  const legs = [{lengthG:130 / 2500}, {lengthG:39 / 2500, isOverland:true}]
  const route = {ok:true, straight:{}, commercial:{reachable:true, legs}}
  example('越野与转场如何计时', 行程秒数(route, '筑基', '陆海通行') + ' 秒')
  example('委托值多少灵石', '取 ' + 参考报酬({realm:'筑基', stage:'中期', difficulty:'危险'}).参考总额)
})

test('卷九、卷十 · 化形门槛、离场工时、遭遇下限和近况人数', () => {
  const permit = (大境界, 小境界) => 化形许可({品质:'玄', 修炼进度:{大境界, 小境界}})
  assert.equal(permit('金丹','后期').允许, false)
  assert.equal(permit('元婴','前期').允许, true)
  example('灵兽何时能化形', permit('金丹','后期').最低境界 + '前期')
  example('进化能多学几招', '由 ' + 槽数(2) + ' 个增至 ' + 槽数(3) + ' 个')
  const day = 86400
  const budget = timeBudget({
    遭遇:{受阻:{此前秒:0,开始秒:day}, 累计:{耽搁秒:2 * day}},
    安排:{初始休养秒:5 * day, 万分比:{修炼:4000, 技艺研习:1000, 其他事务:5000}},
    优先事务:{活动:'养伤',时长秒:8 * day}
  }, 100 * day)
  example('离场的人如何安排时间', budget.修炼 / day + ' 日和 ' + budget.技艺研习 / day + ' 日')
  example('采集多久才有一份材料', '按下限算 ' + gatherPeriod(2, '筑基') / day + ' 日')
  const person = {资源池:{气血损失:67}}
  const record = {遭遇:{累计:{气血:25}, 上限:{气血:30}}}
  const loss = resolveIncident({}, person, record, {气血上限:100}, '负伤')
  example('离场遭遇的概率和损失', '只扣 ' + loss.气血 + ' 点')
  assert.equal(cutawayLimit(30 * day - 1), 2)
  example('特别关注多久能见到近况', '最多写 ' + cutawayLimit(30 * day) + ' 人')
})
