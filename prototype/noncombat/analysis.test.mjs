import test from 'node:test';
import assert from 'node:assert/strict';
import { 对照,参考档,试填 } from './preview/analysis.mjs';
import { 判定 } from './check.mjs';

const 人=(大境界='筑基',小境界='前期')=>({
  修炼进度:{大境界,小境界},属性:{悟性:10,神魂:10,机敏:10},技艺:{战斗类:{},生产类:{}}
});
const 阵={scene:'破解阵法'},幻={scene:'幻术迷惑'};
const 目标={修炼进度:人().修炼进度,难度:'寻常'};

test('筑基前期破阵四档门槛与练至专精次数，专精后仍可成长',()=>{
  assert.deepEqual(参考档(2),{未学:0,基础:500,兼修:1500,专精:4000,大师:8000});
  const a=人();
  assert.deepEqual(对照(阵,a,目标).map(x=>[x.胜出,x.大胜,x.次数]),[
    [0,1082,595],[0,3472,444],[498,9477,null],[2006,24560,null]
  ]);
  for(const n of [1995,2000,2006,4000]){
    const x=对照(阵,试填(a,'阵法',n),目标)[2];
    assert.equal(x.次数===0,n===4000);
    assert.ok(x.实得>0);
  }
  assert.deepEqual(a,人());
});

test('动态双方独立试填，分别核对门槛及前一点，纯属性隐藏对照',()=>{
  const a=人(),d=人();
  assert.deepEqual(对照({scene:'隐匿'},a,d),[]);
  assert.deepEqual(对照(幻,a,d).map(x=>x.胜出),[0,130]);
  d.属性.神魂=17;
  for(const x of 对照(幻,a,d)){
    const 守=x.方==='防守方';
    const run=n=>守?判定(幻,a,试填(d,x.技艺,n)):判定(幻,试填(a,x.技艺,n),d);
    for(const [n,合格] of [[x.胜出,r=>r.胜者===x.方],[x.大胜,r=>r.结果===(守?'大失败':'大成功')]]){
      assert.ok(合格(run(n)));
      if(n>0) assert.ok(!合格(run(n-1)));
    }
  }
});

test('生产技艺按正确分组代入，跨大成功门槛的分段计数与逐次判定相符',()=>{
  const q={scene:'鉴定丹药'};
  for(const 境 of ['凡人','炼气','筑基','金丹']){
    const a=试填(人(境,'中期'),'炼丹',1);
    assert.equal(a.技艺.生产类.炼丹,1);
    const d={修炼进度:a.修炼进度,难度:'简单'};
    for(const x of 对照(q,a,d)){
      let n=1,count=0,余量=0;
      while(n<x.专精){
        const r=判定(q,{...试填(a,'炼丹',n),技艺余量:{炼丹:余量}},{...d,难度:x.难度});
        if(!r.成长){count=null;break;}
        assert.ok(r.成长.本次>0 && count<1000);
        余量=r.成长.余量;
        n=r.成长.新值;
        count++;
      }
      assert.equal(x.次数,count);
    }
  }
});
