// 仅供 prepare_character.create 首次抽样。不上升为种族寿限、永久性别或穿戴禁令。
const 年段={少年:[16,19],青年:[20,34],中年:[35,59],老年:[60,80]}
export const 形象参数={
  type:'object',additionalProperties:false,
  description:'只填此人已知线索。年貌指看上去，非寿龄。特殊装束写清缘由，反串也可写入生平。',
  properties:{
    年貌:{type:'string',enum:[...Object.keys(年段),'童颜','鹤发童颜']},
    衣着表达:{type:'string',enum:['男款','女款','通用']},
    ...Object.fromEntries(['身份职业','场景','地域风俗','特殊缘由'].map(k=>[k,{type:'string',minLength:1,maxLength:80}]))
  }
}
export function 初见线索(args,prior) {
  const h=args.形象===undefined?{}:args.形象
  if(!h||typeof h!=='object'||Array.isArray(h)) throw Error('形象须为登场线索对象')
  for(const [k,v] of Object.entries(h)){
    const spec=形象参数.properties[k]
    if(!Object.hasOwn(形象参数.properties,k)||typeof v!=='string'||!v.trim()||v.length>80||/[<>\r\n]/.test(v)||spec.enum&&!spec.enum.includes(v))
      throw Error('无效的人物形象线索 '+k)
  }
  const past=Array.isArray(args.生平)?args.生平:[]
  const person=[prior?.appearance,prior?.identity,args.姓名,...past,h.身份职业,h.特殊缘由].join(' ')
  const 年貌=h.年貌??person.match(/鹤发童颜|童颜|少年|青年|中年|老年/)?.[0]??
    (/老[翁妪者叟丈汉妇人爷头婆更仆医]|高龄|年迈|年逾花甲/.test(person)?'老年':undefined)
  const 化形=!!args.L||!!(args.种族&&args.种族!=='人族')||/易容|驻颜|返老|变身|化形|催老|衰老/.test(person)
  if(!化形&&年貌?.includes('童颜')) throw Error('凡人童颜请补充特殊缘由或按实际年龄段描述')
  const 反串=past.includes('男扮女装')?'女款':past.includes('女扮男装')?'男款':undefined
  if(反串 && h.衣着表达 && 反串!==h.衣着表达) throw Error('乔装和衣着表达矛盾')
  const 明示=反串??h.衣着表达
  const 衣款=明示??(/老[翁叟丈汉头更]|男子|男修|老爷子/.test(person)?'男款':
    /老[妇妪]|姑娘|女子|女修|婆婆/.test(person)?'女款':undefined)
  return {年貌,化形,凡龄:!化形?年段[年貌]:undefined,衣款,
    特例:!!(反串||h.特殊缘由||/舞姬|戏服|异装|常年披甲|盛装/.test(person)),
    情景:[person,h.场景,h.地域风俗].join(' ')}
}
export function 初见年貌({年龄,寿命},hint) {
  if(hint.年貌?.includes('童颜')) return 16
  if(!hint.化形) return 年龄
  const band=年段[hint.年貌]
  if(band) return Math.max(band[0],Math.min(band[1],年龄))
  if(/返老还童|驻颜/.test(hint.情景)) return Math.min(年龄,22)
  // 无明示时按人生进度估计。只做描写参考，不反推精确生辰。
  return Math.min(年龄,Math.round(18+62*Math.max(0,年龄-18)/Math.max(1,寿命-18)))
}
export function 初见衣款(h,p) {
  const s=h.情景
  const cold=/雪|严寒|寒冬|冰原|极北/.test(s)
  const work=/更夫|打更|值夜|巡夜|樵夫|农[夫妇]|脚夫|渔民|矿工|猎户|赶路|跋涉/.test(s)
  const antique=/古制|古风|汉服|道门|宗门|古礼/.test(s)
  const elder=p.寿元.外观年龄>=60
  if(h.特例||!(cold||work||elder||antique)) return {适用:h.衣款}
  const active=cold||work
  return {适用:h.衣款,必选:cold?['足部','外套']:['足部'],
    限选:{
      上装:active?['短衫','劲装']:['道袍','短衫','锦袍','广袖衫'],
      下装:active?['长裤','束腿裤']:['长裤','束腿裤','长裙'],
      足部:cold?['长靴','短靴','雪靴']:['布鞋','长靴','短靴','云履'],
      袜装:['短袜','绒袜'],饰品:['玉佩'],内衣:['里衣','内衫'],
      头部:['斗笠','头巾','发带','发冠'],外套:cold?['大氅','斗篷','狐裘']:['斗篷','短褂','鹤氅','蓑衣']
    },避款:/西裤|翻领|银跟|朝靴|骑装|夹克|针织|绯缎|金线|紫貂/}
}
