import { assertRelics } from '../lib/character/relics.mjs'
// stat_data 的共用读写。宿主先核对候选、阶段、版本依赖和整包校验，再交给这里。
// 不运行 openPresence、剧情、人物查档或任何结算。所有返回值均与原档脱离。
import { 雪谷样本 } from '../lib/character/valley.mjs'
import { initPrivateProfile } from '../lib/npc/registry.mjs'
import { 时间戳 } from '../lib/growth/clock.mjs'
import { 是轮间丹 } from '../lib/growth/breakthrough.mjs'
import { 是突破丹药 } from '../lib/combat/consumables.mjs'

const record=x=>!!x && typeof x==='object' && !Array.isArray(x)
const nonempty=x=>typeof x==='string' && !!x.trim()
const valleyNames=['沈青舟','韩映雪','厉无常']

function invalid(message,code='INVALID_SAVE') {
  throw Object.assign(Error(message),{code})
}

export function checkSaveSchema(schema) {
  if (schema!==undefined && schema!==1)
    invalid('未知存档格式，请保留原件。','UNSUPPORTED_SCHEMA')
}

function checkPerson(p,name) {
  const h=p?.持有
  if (!record(p?.寿元) || !record(p.修炼进度) || !record(p.资源池) ||
      !record(h?.物品) || !record(h.装备) || !Array.isArray(h.功法) || !Number.isFinite(h.灵石))
    invalid(name+'缺少可恢复的人物数据。')
}

// 无格式号只接纳可识别的两类开发档。新快照在解包后无需借用当前安装的定义库。
export function classifyStat(stat,saveSchema) {
  checkSaveSchema(saveSchema)
  if (!record(stat?.人物) || !record(stat.物品库) || !record(stat.功法库) || !nonempty(stat.地点?.节点))
    invalid('存档缺少人物、地点或定义库。')
  try { 时间戳(stat.时间) } catch { invalid('无效的修仙历时间。') }
  const custom=Object.hasOwn(stat,'玩家名')
  if (custom) {
    if (!nonempty(stat.玩家名) || !Object.hasOwn(stat.人物,stat.玩家名) ||
        !record(stat.开局) || !nonempty(stat.开局.故事) || typeof stat.开局.雪谷同行!=='boolean')
      invalid('自定义开局缺少玩家档案或开局标记。')
  } else if (Object.hasOwn(stat,'开局') || !Object.hasOwn(stat.人物,'沈青舟')) {
    invalid('无法识别固定雪谷档。')
  }
  const valley=!custom || stat.开局.雪谷同行
  if(Object.hasOwn(stat,'人物表模式') && (!valley || stat.人物表模式!=='本局'))invalid('人物表模式无效。')
  if(valley)for(const [name,id] of [['韩映雪','npc_fj_04_002'],['厉无常','npc_enemy_li']]){
    if(!Object.hasOwn(stat.人物,name)&&stat.人物表模式==='本局'){
      if(Object.values(stat.人物).some(p=>p?.人物ID===id))invalid('雪谷人物身份错位。')
    }else if(stat.人物[name]?.人物ID!==id)invalid('雪谷开局的固定人物缺失。')
  }
  const hero=stat.玩家名??'沈青舟'
  const ids=new Set()
  for (const [name,p] of Object.entries(stat.人物)) {
    checkPerson(p,name)
    if ((saveSchema===1 || custom) && (!nonempty(p.姓名) || !nonempty(p.种族)))
      invalid(name+'缺少完整人物定义。')
    if (name===hero) continue
    if (!nonempty(p.人物ID) || !record(p.npc信息) || ids.has(p.人物ID))
      invalid('人物身份缺失或重复，请检查人物表。')
    ids.add(p.人物ID)
  }
  if (stat.presentNpcIds!==undefined && (!Array.isArray(stat.presentNpcIds) || stat.presentNpcIds.some(id=>!ids.has(id))))
    invalid('在场记录无法对应已建档人物。')
  return saveSchema===1?'full':custom?'legacy-custom':'legacy-valley'
}

export function checkReferences(save) {
  assertRelics(save)
  if (!Object.values(save.物品库).every(record) || !Object.values(save.功法库).every(record))
    invalid('存档包含损坏的物品或功法定义。')
  function item(id,name) {
    if (!nonempty(id) || !Object.hasOwn(save.物品库,id) || !record(save.物品库[id]))
      invalid(name+'的物品库缺少 '+id)
  }
  function art(id,name) {
    if (!nonempty(id) || !Object.hasOwn(save.功法库,id) || !record(save.功法库[id]))
      invalid(name+'的功法库缺少 '+id)
  }
  for (const [name,p] of Object.entries(save.人物)) {
    for (const id of Object.keys(p.持有.物品)) item(id,name)
    for (const x of Object.values(p.持有.装备)) item(x?.物品ID,name)
    if (p.离体本源) item(p.离体本源.装备?.物品ID,name)
    for (const id of p.持有.功法) art(id,name)
    for (const id of Object.values(p.运转功法??{})) if (id!=null) art(id,name)
  }
  for (const id of 典籍与灵兽功法引用(save)) art(id,'典籍、传承或伙伴')
}

// 只对旧精简档补回当时省略的定义。旧档的持有表是完整事实，不能与初始库存逐项合并。
function restoreValley(stat,staticData) {
  if (!staticData?.hanPreset || !staticData.hanLore) invalid('固定雪谷旧档缺少韩映雪预设或人物书。')
  const seed=createValleyState(staticData)
  const save=structuredClone(stat)
  save.功法库={...seed.功法库,...save.功法库}
  save.物品库={...seed.物品库,...save.物品库}
  for (const name of valleyNames) {
    if(!Object.hasOwn(save.人物,name))continue
    const old=save.人物[name]
    // 只有旧写入器必定裁掉的字段才取种子。曾经可写而缺省的配置、档案等保持缺省。
    const preset=Object.fromEntries(Object.entries(seed.人物[name]).filter(([k])=>(!人物存档字段.includes(k)||k==='种族')))
    const p=save.人物[name]={...preset,...old}
    if (!Object.hasOwn(old,'境界')) p.境界={大境界:p.修炼进度.大境界,小境界:p.修炼进度.小境界}
  }
  return save
}

export function decodeStat(stat,staticData,saveSchema,{deferReferences=false}={}) {
  const kind=classifyStat(stat,saveSchema)
  const save=kind==='legacy-valley'?restoreValley(stat,staticData):structuredClone(stat)
  // 旧雪谷开发档可延后补齐物品引用。主角能力与装备无关，先校验以免误用旧版规则。
  if (deferReferences) assertRelics(save)
  else checkReferences(save)
  return save
}

// 固定敌手没有普通世界书条目。缺席时只提供可查询的原始登场模板，绝不自动写回名册。
export function encounterCatalog(save,data,enemyLore){
  const catalog=data.npcCatalog??[]
  if(save.人物表模式!=='本局')return catalog
  const extra=[]
  // 韩映雪沿用本局人物书目录。被本局世界书明确停用时，不再用固定模板兜底。
  if(!save.人物.厉无常&&!catalog.some(e=>e.id==='npc_enemy_li'))
    extra.push({...enemyLore,id:'npc_enemy_li',name:'厉无常',mode:'preset',preset:雪谷样本(data.hanPreset).enemySample})
  return [...catalog,...extra]
}

export function fixedOwners(save) {
  if (!save.玩家名) return new Set(valleyNames)
  return new Set([save.玩家名,...(save.开局.雪谷同行?['韩映雪','厉无常']:[])])
}

export function summarizeOutfitAndWeapon(saveObj, name) {
  const p = saveObj.人物[name]
  const bar = p?.战斗配装?.装备栏 || {}
  const parts = []
  for (const slot of ['上装', '下装', '足部', '武器一']) {
    const id = bar[slot]
    const inst = id && p.持有?.装备?.[id]
    const def = inst && saveObj.物品库?.[inst.物品ID]
    if (def) parts.push(`${slot}:${def.名称}`)
  }
  return parts.join('、')
}

// 仅供正文作可见细节参考。精确名称摘要仍用旧函数，避免破坏旧档着装依据。
export function visibleGear(save,name) {
  const p=save.人物[name], slots=p?.战斗配装?.装备栏
  if(!slots || p.npc信息?.着装依据===summarizeOutfitAndWeapon(save,name)) return ''
  const lines=[]
  for(const pos of ['外套','上装','足部','下装','武器一','武器二','头部']){
    const ref=p.持有?.装备?.[slots[pos]]?.物品ID
    const item=ref&&save.物品库?.[ref]
    if(!item?.名称) continue
    const detail=String(item.描述??'').split(/[。！？\n]/)[0].slice(0,45)
    lines.push([pos,item.名称,detail].filter(Boolean).join('·'))
  }
  return lines.join('，')
}

export function createValleyState({hanPreset,hanLore},npcOnly=false) {
  const {shenSample,enemySample,han} = 雪谷样本(hanPreset)

  const initialSave = {
    时间: { 年: 7217, 月: 12, 日: 6, 时辰: '申时', 秒: 6600 },
    地点: { 世界: '凡界', 地域: '04 · 辰州', 节点: 'loc_fj_04_001', 节点名: '天玄剑宗', 具体地点: '剑麓外山雪谷' },
    人物: {
      ...(!npcOnly && {沈青舟: structuredClone(shenSample.人物)}),
      韩映雪: {
        ...han,
        人物ID: 'npc_fj_04_002',
        npc信息: {
          性格: '短促直白、护短不纵容',
          外貌: hanLore.layers.public.appearance,
          着装: '',
          道侣: false,
          好感度: 52,
          关系: '飞雪剑脉脉主（压阵观战）'
        }
      },
      厉无常: {
        ...structuredClone(enemySample.人物),
        人物ID: 'npc_enemy_li',
        npc信息: {
          性格: '',
          外貌: '',
          着装: '',
          道侣: false,
          好感度: -80,
          关系: '千形宗伏击执事'
        }
      }
    },
    功法库: {
      ...!npcOnly && structuredClone(shenSample.功法库),
      ...structuredClone(hanPreset.功法库),
      ...structuredClone(enemySample.功法库)
    },
    物品库: {
      ...!npcOnly && structuredClone(shenSample.物品库),
      ...structuredClone(hanPreset.物品库),
      ...structuredClone(enemySample.物品库)
    }
  }
  for (const [id, ov] of Object.entries(hanPreset.签名覆写.物品)) Object.assign(initialSave.物品库[id], ov)
  for (const [id, ov] of Object.entries(hanPreset.签名覆写.功法)) Object.assign(initialSave.功法库[id], ov)
  initPrivateProfile(initialSave.人物.韩映雪,hanLore)
  initialSave.人物.韩映雪.npc信息.着装 = summarizeOutfitAndWeapon(initialSave, '韩映雪')
  initialSave.人物.厉无常.npc信息.着装 = summarizeOutfitAndWeapon(initialSave, '厉无常')
  for (const p of Object.values(initialSave.人物)) p.待分配??=0
  return initialSave
}

function 典籍与灵兽功法引用(save) {
  const ids=new Set(Object.values(save.物品库??{}).filter(b=>b.类型==='典籍'&&b.内容?.功法ID).map(b=>b.内容.功法ID))
  const people=Object.values(save.人物??{})
  for(const p of people) for(const id of p.传承技能??[]) ids.add(id)
  for(const table of [save.野生灵兽,...people.flatMap(p=>[p.持有?.灵兽,p.持有?.傀儡])])
    for(const u of Object.values(table??{})) for(const id of u.技能??[]) ids.add(id)
  return ids
}

// 以下筛选规则仅服务仍在运行的开发期旧写入器。S2 主路径始终完整写出。
const 人物存档字段=['人物ID','停用功法','本局校录','种族','身世','身份','外貌','性格','着装','私密档案','寿元','先天属性','属性','待分配','突破记录','灵根','体质','技艺','技艺余量',
  '研读进度','修炼进度','资源池','持有','战斗配装','运转功法','出战配置','npc信息','生平','本源ID','离体本源']

// 新人物的功法和装备没有固定切片种子，跨楼必须连同定义一起保留。
function npcDefinitions(save,fixedNames) {
  const owners = new Set()
  for (const [name,p] of Object.entries(save.人物 ?? {})) {
    if (!fixedNames.has(name) && p.人物ID && p.npc信息) {
      owners.add(p.人物ID)
      owners.add(name)
    }
  }
  return id => owners.has(id.split('/')[0])
}

function buildCompactStatData(fullSave) {
  const fixedNames=fixedOwners(fullSave)
  const 引用功法=典籍与灵兽功法引用(fullSave)
  const isNpcDefinition = npcDefinitions(fullSave,fixedNames)
  const 人物 = {}
  for (const [name,p] of Object.entries(fullSave.人物)) {
    if (!fixedNames.has(name)) { 人物[name]=structuredClone(p); continue }
    人物[name] = Object.fromEntries(人物存档字段.filter(k=>p[k]!==undefined).map(k=>[k,p[k]]))
  }
  const 保留物品=new Set(Object.values(fullSave.配方库??{}).flatMap(r=>[r.产物ID,...r.材料]))
  for(const q of Object.values(fullSave.历练??{})){
    for(const x of [...(q.交物??[]),...(q.奖品??[])]) 保留物品.add(x.物品ID)
  }
  for (const p of Object.values(人物)) {
    if (p.离体本源) 保留物品.add(p.离体本源.装备.物品ID)
    for (const x of Object.values(p.持有?.装备??{}))
      if (['饰品','内衣','袜装'].includes(fullSave.物品库?.[x.物品ID]?.类型)) 保留物品.add(x.物品ID)
    for (const id of Object.keys(p.持有?.物品??{}))
      if (fullSave.物品库?.[id]?.类型==='消耗品') 保留物品.add(id)
  }
  return {
    ...(Object.keys(fullSave.野生灵兽??{}).length&&{野生灵兽:fullSave.野生灵兽}),
    ...(fullSave.天地灵宝&&{天地灵宝:fullSave.天地灵宝}),
    ...(fullSave.历练&&{历练:fullSave.历练}),
    ...(fullSave.传闻&&{传闻:fullSave.传闻}),
    ...(fullSave.联络&&{联络:fullSave.联络}),
    ...(fullSave.委托结案&&{委托结案:fullSave.委托结案}),
    ...(Object.keys(fullSave.保留展示??{}).length&&{保留展示:fullSave.保留展示}),
    ...(Object.keys(fullSave.展示已取??{}).length&&{展示已取:fullSave.展示已取}),
    ...(fullSave.装备序号!=null && {装备序号:fullSave.装备序号}),
    ...(fullSave.配方库 && {配方库:fullSave.配方库}),
    时间: fullSave.时间, 地点: fullSave.地点, 天气: fullSave.天气,
    功法库: Object.fromEntries(Object.entries(fullSave.功法库 ?? {}).filter(([id,def])=>isNpcDefinition(id)||引用功法.has(id)||def.价值!=null || id.startsWith('制造/机巧/') || ['心法','阵法','辅助'].includes(def.类型) && Object.values(人物).some(p=>p.持有?.功法?.includes(id)))),
    物品库: Object.fromEntries(Object.entries(fullSave.物品库 ?? {}).filter(([id,def])=>isNpcDefinition(id)||def.价值!=null||def.制造加成!=null||保留物品.has(id)||id.startsWith('物品/')||id.startsWith('制造/')||['工具','素材'].includes(def.类型)||def.类型==='典籍'||是突破丹药(def) || 是轮间丹(def))),
    ...(fullSave.人物表模式&&{人物表模式:fullSave.人物表模式}),
    presentNpcIds: fullSave.presentNpcIds,
    战况: fullSave.战况, 在途: fullSave.在途, 人物
  }
}

export function encodeStat(save,saveSchema) {
  const kind=classifyStat(save,saveSchema)
  checkReferences(save)
  const stat=structuredClone(kind==='legacy-valley'?buildCompactStatData(save):save)
  if(stat.人物表模式&&stat.人物.韩映雪&&stat.人物.厉无常)delete stat.人物表模式
  return stat
}
