// 离线校准。按实际修炼标尺扣除时间，不替正式存档判定突破或授艺。
import { 境界历程, 根基修速, 灵气供需 } from './cultivation.mjs';
import { 技艺基数, 技艺参考 } from './scales.mjs';
import { 自练后, 工作量, 专精占比 as 默认占比 } from './training.mjs';
export { 自练后 };
import { 技艺成长 } from './proficiency.mjs';
import { 整册时辰 } from './study.mjs';
import { 层级 } from '../combat/rules.mjs';

export const 分配方式={
  主次分明:[.55,.30,...Array(10).fill(.015)],
  两门并重:[.45,.45,...Array(10).fill(.01)],
  四门均分:[...Array(4).fill(.25),...Array(8).fill(0)],
  十二门均分:Array(12).fill(1/12)
};

const 专精=技艺参考.专精;

export function 寿元试算({灵根='三灵根',打坐=.4,技艺=.1,分配='主次分明',新书=2,
  专精占比=默认占比,环境='供需相等',终境='化神',气感=10,悟性=10}={}){
  if(![打坐,技艺,专精占比].every(Number.isFinite)||打坐<=0||技艺<0||打坐+技艺>1||
    专精占比<=0||!Object.hasOwn(分配方式,分配)||!Number.isSafeInteger(新书)||新书<0||新书>100||
    !['供需相等','凡界'].includes(环境)||!境界历程.slice(1).some(s=>s.大境界===终境)) throw RangeError('寿元试算参数无效');
  const 权重=分配方式[分配],速率=根基修速({品阶:灵根},{气感,根骨:10}).倍率;
  const T=Array(12).fill(0),阶段=[];
  let 年龄=16;
  for(const s of 境界历程.slice(1)){
    const {大境界,小境界,寿命,需求,标准年数}=s;
    const L=层级(大境界,小境界),K=技艺基数(L),来源L=Math.floor(L);
    const 灵气=灵气供需(需求,'凡界',环境==='供需相等'?{灵气浓度:需求}:{}).倍率;
    const 需时=标准年数/(速率*灵气*打坐);
    const 历年=Math.min(需时,寿命-年龄),寿尽=年龄+需时>=寿命;
    const 研习年=历年*技艺,专精年=标准年数*专精占比;
    // 入境时给主、副两门交替安排独立凡品书，先付清读书时间，再自练。
    const 每册年=整册时辰(来源L,'凡')/(12*365);
    const 册数=小境界==='前期'?Math.min(新书,Math.floor(研习年/每册年)):0;
    const 读书年=册数*每册年,自练年=研习年-读书年;
    const 门数年=[0,0,0,0];
    const 门数=()=>T.filter(t=>t+1e-7>=专精*K).length;
    for(let i=0;i<册数;i++){
      门数年[Math.min(3,门数())]+=每册年/技艺;
      const k=i%2;
      T[k]+=技艺成长({途径:'典籍参悟',品质:'凡',悟性,人物L:L,来源L,原值:Math.floor(T[k])}).实得;
    }
    // 统计专精达标时长，而非只看最有利的期末快照。
    const 节点=[0];
    for(let i=0;i<T.length;i++){
      if(T[i]+1e-7>=专精*K) 节点.push(0);
      else if(权重[i]>0){
        const 缺=Math.max(0,工作量(专精)-工作量(T[i]/K));
        节点.push(缺/工作量(专精)*专精年/权重[i]);
      }
    }
    // 按达到专精的时间排序，折算为该期内零、一、二、三门以上的年数。
    节点.sort((a,b)=>a-b);
    for(let i=0;i<节点.length;i++){
      const 间隔=Math.min(自练年,节点[i+1]??自练年)-Math.min(自练年,节点[i]);
      门数年[Math.min(3,i)]+=技艺>0?间隔/技艺:0;
    }
    if(!技艺) 门数年[0]=历年;
    for(let i=0;i<T.length;i++) T[i]=自练后(T[i],K,自练年*权重[i],专精年);
    年龄+=历年;
    阶段.push({大境界,小境界,年龄,寿命,寿尽,历年,打坐年:历年*打坐,自练年,读书年,其他年:历年*(1-打坐-技艺),
      专精年,首日:自练后(0,K,1/365,专精年),K,熟练度:[...T],专精数:门数(),门数年});
    if(寿尽||大境界===终境&&小境界==='后期') break;
  }
  const 合计=k=>阶段.reduce((n,s)=>n+s[k],0);
  const 历年=合计('历年'),占比=[0,1,2,3].map(i=>阶段.reduce((n,s)=>n+s.门数年[i],0)/历年);
  return {阶段,年龄,历年,占比,打坐年:合计('打坐年'),自练年:合计('自练年'),读书年:合计('读书年'),其他年:合计('其他年')};
}
