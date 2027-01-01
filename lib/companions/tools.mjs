import { 大境界 } from '../balance/prices.mjs';
import { 层级, 人物气血上限 } from '../combat/rules.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 取样 } from '../crafting/names.mjs';
import { 推进时间 } from '../growth/clock.mjs';
import { 参悟试算 } from '../growth/curves.mjs';
import { 技艺换算, 境界分 } from '../growth/scales.mjs';
import { 研读参数, 整册时辰 } from '../growth/study.mjs';
import { 取素材, 扣素材 } from '../inventory/materials.mjs';
import { 生成伙伴, 登记伙伴, 进化伙伴 } from './generate.mjs';
import { 品质表 } from './skills.mjs';
import { 喂养 } from './growth.mjs';

const 自有=(o,k)=>Object.hasOwn(o??{},k)?o[k]:undefined;
const 层=x=>层级(x.修炼进度.大境界,x.修炼进度.小境界);
const 进度文=r=>r.大境界+(r.小境界==='凡人'?'':r.小境界)+' '+Number(r.修炼进度.toFixed(4))+'%';

export function 灵兽清单(save,h){
  const 随行=Object.entries(h.灵兽??{}).map(([名称,u])=>({
    名称,种族:u.种族,数量:u.数量,品质:u.品质,五行:u.成长?.五行,寿元:u.寿元,修炼进度:u.修炼进度,
    技能:u.技能?.map((id,i)=>({槽位:i+1,名称:save.功法库?.[id]?.名称??id}))
  }));
  const 野外=Object.entries(save.野生灵兽??{}).flatMap(([名称,u])=>
    !save.在途&&u.所在地点&&u.所在地点===save.地点?.节点?
      [{名称,id:'unit:'+名称,种族:u.种族,数量:u.数量,品质:u.品质,大境界:u.修炼进度.大境界,小境界:u.修炼进度.小境界}]:[]);
  const 傀儡=Object.entries(h.傀儡??{}).map(([名称,u])=>({
    名称,数量:u.数量,原型:u.成长?.原型??u.原型,品质:u.品质,大境界:u.大境界
  }));
  return {随行,傀儡,野外};
}

export function 灵兽操作(save,who,name,a){
  const p=save.人物[who],h=p.持有;
  if(p.寿元.年龄>=p.寿元.寿命||p.资源池.气血损失>=人物气血上限(p)) throw Error('已故人物无法驯兽');
  const 即时=生产=>({save,elapsedSeconds:0,变化:{},生产:{即时:true,...生产}});
  if(name==='encounter_beast'){
    const 所在地点=save.地点?.节点;
    if(!所在地点||save.在途) throw Error('须在已抵达的地点登记妖兽');
    if(自有(h.灵兽,a.beast)||自有(save.野生灵兽,a.beast)||自有(save.人物,a.beast)) throw Error('已有同名人物或灵兽，勿重复生成');
    if((a.realm==='凡人')===!!a.stage) throw Error('请填妖兽阶段，凡人省略阶段');
    const L=层级(a.realm,a.stage),Q=品质表.indexOf(a.quality);
    const 随机=取样([所在地点,a.beast,a.species,L,Q]);
    const r=生成伙伴({类别:'灵兽',原型:a.species,名称:a.beast,L,Q},{存档:save,随机});
    登记伙伴(save,r,{所在地点});
    return 即时({摘要:'在此地遇到'+a.realm+(a.stage??'')+a.quality+'品「'+a.beast+'」，尚未收服。',名称:a.beast});
  }
  if(name==='set_companion'){
    if(a.kind==='收回'){
      if(a.beast) throw Error('收回时不填名称');
      delete p.出战配置;
      return 即时({摘要:'已收回出战伙伴'});
    }
    if(!a.beast||!自有(h[a.kind],a.beast)) throw Error('请指定持有的出战伙伴');
    p.出战配置={类别:a.kind,名称:a.beast};
    return 即时({摘要:'已指定'+a.kind+'「'+a.beast+'」出战',出战配置:p.出战配置});
  }
  const u=自有(h.灵兽,a.beast);
  if(!u||u.寿元.年龄>=u.寿元.寿命||u.数量!==1||u.资源池.气血损失>=人物气血上限(u))
    throw Error('请指定持有的存活灵兽个体');
  if(name==='feed_beast'){
    const n=a.quantity??1,x=取素材(save,h,a.materialId,n);
    const r=喂养(save,who,a.beast,x,n);
    扣素材(h,a.materialId,r.消耗);
    return 即时({摘要:a.beast+'吞食「'+x.名称+'」×'+r.消耗+'，'+(r.突破.length?'突破至':'当前')+进度文(r.进度),
      ...r,材料:[a.materialId],名称:a.beast});
  }
  if(name!=='teach_beast'||!!a.artId===!!a.bookId) throw Error('请选择已掌握的功法或持有的功法典籍之一');
  let id=a.artId,b;
  if(a.bookId){
    if(!(自有(h.物品,a.bookId)>0)) throw Error('未持有该典籍');
    b=物品定义(save.物品库,a.bookId);
    if(b.类型!=='典籍'||!b.内容?.功法ID) throw Error('请选择功法典籍');
    id=b.内容.功法ID;
  }else if(!h.功法?.includes(id)) throw Error('主人尚未掌握该功法');
  const art=自有(save.功法库,id);
  if(!art||b&&(art.大境界!==b.大境界||art.品质!==b.品质)) throw Error('功法缺失或品阶不符');
  const L=大境界.indexOf(art.大境界);
  if(L<0||L>层(u)) throw Error('灵兽不能学习越阶功法');
  if(!u.技能?.[a.slot-1]) throw Error('请选择已有技能槽位');
  const 分=技艺换算(层(p),p.技艺.生产类.驯兽).判定分;
  const 判定=参悟试算(u.属性.悟性,分,境界分(L)+研读参数[art.品质][0]);
  if(!判定.达标) throw Error('灵兽参悟还差 '+判定.还差+' 分，原技能保留');
  const 时辰=整册时辰(L,art.品质);
  const out=推进时间(save,who,时辰*7200);
  const after=out.save.人物[who].持有.灵兽[a.beast];
  if(out.reason||!after){
    out.生产={摘要:after?'传授中断，原技能保留':'传授期间灵兽寿尽'};
    return out;
  }
  const 旧技=out.save.功法库[after.技能[a.slot-1]].名称;
  const {单位}=进化伙伴({主人:who,目标:a.beast,技能改造:[{槽位:a.slot,功法ID:id}]},
    {存档:out.save,目标类别:'灵兽',随机:取样([a.beast,a.slot,id])});
  out.生产={摘要:a.beast+'第'+a.slot+'槽以「'+art.名称+'」替换「'+旧技+'」，用时'+时辰+'时辰',
    判定,槽位:a.slot,功法ID:单位.技能[a.slot-1]};
  return out;
}
