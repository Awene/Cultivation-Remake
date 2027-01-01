import { 大境界 } from '../balance/prices.mjs'
import { 取样 } from '../crafting/names.mjs'
import { 境界标尺, 每年秒数 } from '../growth/cultivation.mjs'
import { hashText } from '../settlement/mvu-commit.mjs'

// 每类至多留一名。时钟只创建独立编号，既不指向现有人物，也不修改与主角的关系。
const 来源={
  友人:['行脚客','途中与一名同行者互相照应，临别约定日后往来。'],
  弟子:['初学修士','一名求教者通过考察，正式行了拜师礼。'],
  仇敌:['拦路劫修','一名陌生劫修拦路不成，怀恨逃走。']
}

export function makeConnection(p,r,kind,key) {
  const list=p.npc信息.离场结识??[]
  if (!Object.hasOwn(来源,kind) || list.some(x=>x.关系===kind)) return
  const rank=大境界.indexOf(p.修炼进度.大境界)
  if (rank<1 && kind!=='友人') return
  if (kind==='弟子' && (rank<2 || p.寿元.年龄<25)) return
  const L=kind==='弟子'?1:rank
  const {寿命}=境界标尺({大境界:大境界[L],小境界:L?'前期':'凡人'})
  const id='npc_enc_'+hashText(key+'/'+kind)
  const age=18+Math.floor(取样([id,'年岁'])()*(kind==='弟子'?5:Math.floor(寿命/2)))
  const [身份,事由]=来源[kind]
  const contact={id,身份,关系:kind,事由,时间:{...r.结算至},L,年龄:age,寿命}
  list.push(contact)
  p.npc信息.离场结识=list
  return {类型:kind==='友人'?'交友':kind==='弟子'?'收徒':'新仇敌',事由,人物ID:id}
}

const 姓='江沈姚温柳程罗周冯褚苏阮谢燕钟杜林池梁孟戚卢裴齐许杨徐宋陆谈顾魏郑秦萧楚卫姜丁韩石叶方易唐夏赵陶辛'
const 复姓='公孙 司徒 司空 上官 夏侯 欧阳 诸葛 东方 南宫 慕容 闻人 令狐'.split(' ')
const 单名='砚衡珩岑泠琢晏珏霁筠朔棣弦槐照棠澄朴微芷桓朦笙翎策蘅珂遥璋澈宁洵辞靖荀稷钧绫岭沅'
const 双名='疏桐 见山 寄舟 寻真 枕流 落英 停云 正则 观澜 采薇 知非 守拙 松年 容与 沧溟 晚照 如晦 佩兰 疏影 清越 北辰 临川 清晏 听雪 任之 玄度 明夷 初晴 修竹 少游 忘机 栖迟 无咎 望舒 云岫 惊鸿'.split(' ')
const 名首='怀知行闻允清昭望靖若修明念和初长之远书静云景凌松予子承照庭以从映季怀宁嘉定慕砚向亦舒思元心'
const 名尾='风舟林霜川云鹤山溪言岳白月兰菱真昭庭安野青然远澜枫竹秋峤棠尘雨寒平晖荷渊河岚生淮镜枝舒仪尧'

// 正式提交的副本上才命名。预设姓名、称号、别名、已登场人的公开称呼以及同轮新档都要避开。
export function nameConnections(save,catalog,stamp) {
  const pending=[]
  const taken=new Set(Object.keys(save.人物))
  for (const p of Object.values(save.人物)) {
    taken.add(p.npc信息?.称呼)
    for (const row of p.npc信息?.离场结识??[]) {
      if (row.姓名) taken.add(row.姓名)
      else pending.push(row)
    }
  }
  if (!pending.length) return
  for (const e of catalog.values()) {
    for (const name of [e.name,e.title,...(e.aliases??[])]) taken.add(name)
  }
  // 整段补算与逐段推进时，先认识的人优先取名。同秒按固定编号打破平局。
  pending.sort((a,b)=>stamp(a.时间)-stamp(b.时间) || (a.id<b.id?-1:a.id>b.id?1:0))
  for (const row of pending) {
    const random=取样([row.id,'姓名'])
    const pick=chars=>chars[Math.floor(random()*chars.length)]
    for (let i=0;i<100;i++) {
      const 氏=pick(姓),首=pick(名首),尾=pick(名尾),式=random()
      const name=式<0.04?pick(复姓)+pick(双名):氏+(式<0.25?pick(单名):式<0.4?pick(双名):首+尾)
      if (taken.has(name)||new Set(name).size!==name.length) continue
      row.姓名=name
      taken.add(name)
      break
    }
    if (!row.姓名) throw Error('离场结识者姓名冲突，未写入重复人物')
  }
}

// 未正式登场的联系人不独立跑离场事件。只按最初记录推算寿元，防止百年后以初遇年龄登场。
export function contactLife(row,time,stamp) {
  const elapsed=Math.max(0,stamp(time)-stamp(row.时间))
  return {年龄:row.年龄+Math.floor(elapsed/每年秒数),寿命:row.寿命,年内已过秒:elapsed%每年秒数}
}

export function contactEntries(save,entries) {
  for (const p of Object.values(save.人物)) {
    for (const row of p.npc信息?.离场结识??[]) {
      if (!row.姓名 || entries.has(row.id)) continue
      entries.set(row.id,{id:row.id,name:row.姓名,mode:'blueprint',role:row.L?'散修':'行脚客',
        origin:{owner:p.人物ID,row,role:row.关系==='弟子'?'师父':row.关系},
        args:{姓名:row.姓名,L:row.L,生平:row.L?['散修出身']:[]}})
    }
  }
}
