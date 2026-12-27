// 领取与生产共用存档序号。交接不改实例编号，旧档首次分配时避开各持有者的历史编号。
export function 装备入库(save,h,物品ID,数量=1){
  const 表=h.装备??={};
  let n=save.装备序号;
  if(n===undefined){
    n=0;
    for(const p of Object.values(save.人物)){
      const 表=p.持有?.装备??{};
      for(const id of [...Object.keys(表),p.离体本源?.装备ID]){
        const m=/^(?:制造|入库)\/装备\/(\d+)$/.exec(id);
        if(m) n=Math.max(n,Number(m[1]));
      }
    }
  }
  if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(n+数量)) throw Error('装备序号无效');
  const ids=[];
  for(let i=0;i<数量;i++){
    const id='入库/装备/'+(++n);
    if(Object.values(save.人物).some(p=>Object.hasOwn(p.持有?.装备??{},id)||p.离体本源?.装备ID===id))
      throw Error('装备序号冲突');
    表[id]={物品ID,来源:'正式',完整度:100};
    ids.push(id);
  }
  save.装备序号=n;
  return ids;
}
