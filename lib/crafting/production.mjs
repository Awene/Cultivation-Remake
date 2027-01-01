// 纯数值试算。调用方提供已核实可用的辅助、实际熟练度和有序素材，不修改存档。
import { 大境界, 品质系数, 预算, 兑换 } from '../balance/prices.mjs';
import { 拟名 } from './names.mjs';
import { 技艺成长 } from '../growth/proficiency.mjs';
import { 技艺换算 } from '../growth/scales.mjs';
import { 物品定义, 工具技艺, 生产词条池, 生产词条预算, 生产词条表 } from '../combat/items.mjs';
import { 匹配生产特长 } from '../combat/companions.mjs';

const 品质表 = Object.keys(品质系数);
const 五行 = ['木','火','土','金','水'];
const 难度 = [1,2,3,5,7];
const 整分 = x => Math.floor(x + 1e-9);
const 限制 = (x,min,max) => Math.min(max,Math.max(min,x));
// 低一境减半、低两境取四分之一，差三境起无效。
export const 辅助折算=(目标L,来源L)=>[1,0.5,0.25][Math.max(0,目标L-来源L)]??0;
const 上限 = {工具:1.25,火焰:1,功法:0.75,阵法:0.75,灵兽:0.75,傀儡:0.75,设施:0.75};

// 驯兽器具按同品质心法的单项预算折算，直接从实物导出，不另存数值。
export function 器具喂养加成(x){
  if(x?.类型!=='工具'||x.子类!=='器具'||x.生产特长!=='驯兽') return 0;
  const b=预算({境界:x.大境界,品质:x.品质,额外百分比:x.灵炉加成});
  return 兑换(b,'P53',b.总额/2).数值;
}

function 品阶(x) {
  const L = 大境界.indexOf(x.大境界 ?? x.修炼进度?.大境界);
  const Q = 品质表.indexOf(x.品质);
  if (L < 0 || Q < 0) throw Error('辅助或素材缺少有效境界、品质');
  return {L,Q};
}

export function 生成生产工具(字段) {
  if (字段.类型 !== undefined && 字段.类型 !== '工具') throw Error('仅支持生产工具');
  品阶(字段);
  const {条数} = 生产词条预算(字段.品质);
  const 指定 = 字段.生产词条;
  const 词条 = 指定===undefined ? [] : Array.isArray(指定) ? [...指定] : [指定];
  // 缺少词条时按用途补齐，避免同一请求反复生成时变化。
  const 偏好 = 字段.子类==='火焰' ? ['调和','提纯'] : ['精工','固本'];
  if (!词条.length) 词条.push(...偏好.slice(0,条数));
  if (条数===2 && 词条.length===1) {
    if (!生产词条池.includes(词条[0])) throw Error('无效生产词条');
    词条.push(生产词条表[词条[0]][3]);
  }
  const def={...字段,类型:'工具',生产词条:词条};
  if (def.名称===undefined || def.描述===undefined) {
    const {子类:形式,生产特长:技艺,品质,大境界:境界}=def;
    if (!['器具','火焰'].includes(形式)||!工具技艺.includes(技艺)) throw Error('请指定工具种类和技艺');
    const 文案=拟名({形式,技艺,品质,五行:形式==='火焰'?'火':'混沌',词条:词条[0],种子:[形式,技艺,品质,境界,词条]});
    def.名称??=文案.名称;
    def.描述??=文案.描述;
  }
  return 物品定义({成品:def},'成品');
}

// 器具、火焰与伙伴读取实际品阶。其他来源传入当前有效强度比例 0～1。
export function 生产辅助(目标L,技艺,辅助={}) {
  const 明细 = {}, 词条强度 = {}, 工具预算 = {};
  for (const [来源,满分] of Object.entries(上限)) {
    const x = 辅助[来源];
    let 比例 = 0;
    if (x != null) {
      if (['工具','火焰','灵兽','傀儡'].includes(来源)) {
        if (来源==='工具' || 来源==='火焰') {
          if (x.类型!=='工具' || x.子类!==(来源==='工具'?'器具':'火焰')) throw Error('生产工具槽位不匹配');
          物品定义({辅助:x},'辅助');
        } else if (x.类型==='工具') throw Error('生产工具不能充当伙伴');
        const {L,Q} = 品阶(x);
        if (匹配生产特长(x,技艺)) {
          const 效率 = 辅助折算(目标L,L);
          比例 = (Q+1)/5 * 效率;
          if (x.类型==='工具') {
            const 方案 = 生产词条预算(x.品质,x.灵炉加成);
            const 词条 = [...x.生产词条];
            const 有效点 = 方案.每条 * 效率;
            工具预算[来源] = {...方案,词条,效率,有效点};
            if (有效点>0) for (const k of 词条)
              词条强度[k] = Math.max(词条强度[k] ?? 0,有效点/15);
          } else if (比例>0 && 生产词条池.includes(x.生产词条)) {
            // 伙伴保留单项特长，不占用工具预算。
            词条强度[x.生产词条] = Math.max(词条强度[x.生产词条] ?? 0,效率);
          }
        }
      } else {
        if (!Number.isFinite(x) || x<0 || x>1) throw Error(来源+'强度应在0～1之间');
        比例 = x;
      }
    }
    明细[来源] = 满分 * 比例;
  }
  const 效果 = Object.fromEntries(生产词条池.map(k=>[k,生产词条表[k][0]*(词条强度[k]??0)]));
  // 只放大原有的辅助分，不能放大词条自身。七种来源共用六分上限。
  const 基础分 = Object.values(明细).reduce((a,b)=>a+b,0);
  const 增益 = {工具:效果.御器,火焰:效果.驭火,灵兽:效果.协作,傀儡:效果.协作};
  const 增量 = Object.entries(增益).reduce((s,[k,v])=>s+明细[k]*v,0);
  const 比率 = 增量 ? 限制((6-基础分)/增量,0,1) : 0;
  for (const [k,v] of Object.entries(增益)) 明细[k] *= 1+v*比率;
  return {明细,工具预算,词条强度,效果,生效:Object.keys(词条强度),合计:Math.min(6,基础分+增量)};
}

function 素材数据(x,i) {
  const v = 五行.map(k=>x.五行精华?.[k]);
  const 总量 = v.reduce((a,b)=>a+b,0);
  if (!总量 || v.some(n=>!Number.isSafeInteger(n)||n<0)) throw Error('素材五行精华无效');
  return {...品阶(x),权重:0.6**i,比例:v.map(n=>n/总量)};
}

// 每种元素按前一味对它的生克修正。末味绕回主材时用末味的弱权重。
export function 成品精华(材料,总量) {
  const 分量=五行.map((行,k)=>({
    行,值:材料.reduce((sum,m,i)=>{
      const 前=材料[(i+材料.length-1)%材料.length];
      const 修正=材料.length===1?0:前.比例.reduce((s,p,j)=>s+p*([1,1.5,0.5,0.5,1.2][(k-j+5)%5]-1),0);
      return sum+m.比例[k]*(m.权重+修正*Math.min(m.权重,前.权重));
    },0)
  }));
  const 和=分量.reduce((s,m)=>s+m.值,0);
  for(const m of 分量) m.值=m.值*总量/和;
  const 精华=Object.fromEntries(分量.map(m=>[m.行,Math.floor(m.值)]));
  const 差=总量-Object.values(精华).reduce((a,b)=>a+b,0);
  for(const m of 分量.sort((a,b)=>b.值%1-a.值%1).slice(0,差)) 精华[m.行]++;
  return 精华;
}

function 环形共鸣(材料) {
  if (材料.length===1) return 1;
  let 总和=0, 总权=0;
  for (const [i,a] of 材料.entries()) {
    const b = 材料[(i+1)%材料.length];
    const 权 = Math.min(a.权重,b.权重);
    总权 += 权;
    // 按相生顺序排列，同、顺生、顺克、逆克、逆生。
    a.比例.forEach((p,j)=>b.比例.forEach((q,k)=>{
      总和 += 权*p*q*[1,1.5,0.5,0.5,1.2][(k-j+5)%5];
    }));
  }
  return 总和/总权;
}

export function 分析生产({人物L,熟练度,技艺,辅助,素材}) {
  if (!Number.isFinite(人物L)||人物L<0||人物L>=大境界.length) throw Error('人物境界无效');
  if (!Array.isArray(素材)||素材.length<1||素材.length>5||
      素材.some(x=>!x.物品ID)||new Set(素材.map(x=>x.物品ID)).size!==素材.length)
    throw Error('应投入一至五种不同素材，每种一份');
  const 材料 = 素材.map(素材数据);
  const {L,Q} = 材料[0];
  const 助力 = 生产辅助(L,技艺,辅助);
  const 能力 = 技艺换算(人物L,熟练度).判定分 + 助力.合计;
  const 共鸣 = 环形共鸣(材料);
  const {化杂,相生,镇冲}=助力.效果;
  const 杂质难度 = (材料.length-1)*0.5*(1-化杂);
  // 只调整判定分，材料预算仍使用未经放大的原始共鸣。
  const 共鸣加分 = 8*(共鸣-1)*(共鸣>=1?1+相生:1-镇冲);
  const 基础难度 = 5*L + 杂质难度 - 共鸣加分;
  return {人物L,熟练度,材料,L,Q,助力,能力,共鸣,基础难度,杂质难度,共鸣加分};
}

// 配方已锁定成品，以成品品质计算复刻门槛，沿用成品预算。
export function 配方判定({能力,基础难度,助力,材料,记录},品质) {
  const Q = 品质表.indexOf(品质);
  if (Q<0) throw Error('配方品质无效');
  if (Q>材料[0].Q) throw Error('配方产物品质超过主材上限');
  const 表现 = 整分(能力-基础难度-难度[Q]+3+助力.效果.熟制);
  // 首件已有研发判定时不以复刻门槛覆盖。记录只供当次回执，不参与判定。
  if(记录)记录.门槛??=基础难度+难度[Q]-3-助力.效果.熟制;
  return {表现,可复刻:表现>=0};
}

export function 研发判定(分析,炉炼=false) {
  const 强度 = 名称=>分析.助力.效果[名称];
  const {材料,L,Q,能力,共鸣,基础难度} = 分析;
  if(L>材料[0].L||Q>材料[0].Q) throw Error('成品境界与品质不能超过主材');
  const 余量 = 能力-基础难度-难度[Q]+强度('精研');
  if(分析.记录)分析.记录.门槛??=基础难度+难度[Q]-强度('精研');
  // 灵炉只将失败抬到最低成功档。原分仍决定工艺，降品与固本照常，升品在成品阶段另算。
  const 原表现 = 整分(余量);
  // 历史调用的第二个参数是数值波动，只有经过持有核对的布尔真能启用灵炉。
  const 表现 = 炉炼===true?Math.max(原表现,0):原表现;
  if (表现<0) return {成功:false,表现};
  const 浮动 = 表现===0?-2:表现<3?-1:0;
  // 固本按当前降品区间的宽度折算，满强度最多挽回一品，不改变成败。
  const 挽回 = 浮动===-2 ? 整分(余量+强度('固本'))>=1
    : 浮动===-1 && 整分(余量+2*强度('固本'))>=3;
  const 成品Q = 分析.锁定品质 ? Q : 限制(Q+浮动+Number(挽回),0,Q);
  const 品质 = 品质表[成品Q];
  // 分开计算工艺和材料上限。共鸣影响难度，不能再作为工艺得分重复相加。
  const 工艺档 = 限制(整分(余量+强度('精工'))-5,-5,5);
  const 齐备度 = 材料.reduce((s,m)=>s+m.权重*Math.min(1,(m.Q+1)/(成品Q+1))*0.5**Math.max(0,L-m.L),0)
    / 材料.reduce((s,m)=>s+m.权重,0);
  // 调和与提纯只能抵扣各自已有的损失，不能创造额外共鸣。
  const 生克 = 8*(共鸣-1), 缺损 = 4*(1-齐备度);
  const 调和 = 限制(-生克,0,强度('调和'));
  const 提纯 = Math.min(强度('提纯'),缺损);
  const 材料档 = 限制(整分(1+生克+调和-缺损+提纯),-5,共鸣>=1.5-1e-9 && 齐备度>=1-1e-9?5:4);
  const 额外百分比 = 10*Math.min(工艺档,材料档);
  const 境界 = 大境界[L];
  return {成功:true,表现,...(炉炼===true&&{原表现}),境界,品质,工艺档,材料档,额外百分比,
    效果预算:预算({境界,品质,额外百分比}).总额,复刻:配方判定(分析,品质)};
}

// 先排炉次，不提前发放任何技艺。数量含研发首件。
export function 工序计划(分析,{数量,基础炉量,每炉分钟,配方品质},炉炼=false) {
  for (const [k,v] of Object.entries({数量,基础炉量,每炉分钟})) {
    if (!Number.isSafeInteger(v) || v<1) throw Error(k+'无效');
  }
  const {增产}=分析.助力.效果;
  const 研发=配方品质===undefined ? 研发判定(分析,炉炼) : null;
  const 复刻=研发 ? 研发.复刻 : 配方判定(分析,配方品质);
  if(炉炼===true) Object.assign(复刻,{原表现:复刻.表现,表现:Math.max(复刻.表现,0),可复刻:true});
  const 首件=Number(研发?.成功===true);
  const 单炉容量=复刻?.可复刻 ? 整分(基础炉量*(1+增产)) : 0;
  const 复刻数量=单炉容量 ? 数量-首件 : 0;
  const 复刻炉数=复刻数量 ? Math.ceil(复刻数量/单炉容量) : 0;
  const 总炉数=Number(!!研发)+复刻炉数;
  const 单炉分钟=每炉分钟;
  const 成品数=首件+复刻数量;
  const 总分钟=总炉数*单炉分钟;
  if (![单炉容量,总分钟].every(Number.isSafeInteger)) throw Error('生产计划数值越界');
  return {研发,复刻,单炉容量,复刻炉数,总炉数,单炉分钟,总分钟,成品数};
}

// 成品逐件递减。首件实践和首次研发取同一开炉前的永久值，余量连续结转。
export function 生产成长(分析,{成品数,首次研发=false,余量=0,来源L=分析.L}){
  if(!Number.isSafeInteger(成品数)||成品数<0||成品数>1_000_000) throw Error('成品数无效');
  const {人物L,熟练度:原值,助力:{效果:{熟练,传承}}}=分析;
  if(来源L>分析.L) throw Error('技艺来源不能超过主材境界');
  const 首创=成品数>0&&首次研发;
  let 新值=原值,研发所得=0,首件效率;
  for(let i=0;i<成品数;i++){
    const 前值=新值;
    const g=技艺成长({途径:'生产实践',人物L,来源L,原值:前值,余量,倍率:1+熟练});
    if(i===0) 首件效率=g.效率;
    新值=g.新值;
    余量=g.余量;
    if(i===0&&首创){
      const r=技艺成长({途径:'首次研发',人物L,来源L,原值:前值,余量,倍率:1+传承});
      研发所得=r.实得;
      新值+=研发所得;
      if(!Number.isSafeInteger(新值)) throw Error('技艺数值越界');
      余量=r.余量;
    }
    分析.记录?.逐件?.push(新值-前值);
  }
  const 实得=新值-原值;
  return {原值,新值,实得,余量,来源L,首件效率,计件:成品数,实践所得:实得-研发所得,研发所得,首次研发:首创};
}

// 离线试算假设本次工序全部完成。正式工具按中断时已交付的件数调用生产成长。
export function 生产计划(分析,参数){
  const plan=工序计划(分析,参数);
  const 成长=生产成长(分析,{成品数:plan.成品数,首次研发:!!plan.研发?.成功&&参数.首次研发===true,余量:参数.余量});
  return {...plan,成长,技艺收益:成长.实得};
}

export function 生产成长说明(g){
  const 分项='生产实践 +'+g.实践所得+(g.首次研发?'，首次研发 +'+g.研发所得:'');
  const 小数=g.余量>0?'，余量 '+(g.余量<.0001?g.余量.toExponential(2):Math.floor(g.余量*1e6)/1e6):'';
  const 保留=g.首件效率*100;
  const 来源=大境界[g.来源L]+'成品，首件递减后保留 '+(保留<.01?'<0.01':Number(保留.toFixed(2)))+'%';
  return 来源+'。'+分项+'。熟练度 '+g.原值+' → '+g.新值+小数;
}
