import test from 'node:test';
import assert from 'node:assert/strict';
import { 寿元试算, 自练后, 分配方式 } from './lifetime.mjs';

const 近似=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' 与 '+b+' 不相等');

test('连续自练从零到专精满足给定耗时，分次不改变收益，后半段增长更慢',()=>{
  for(const K of [1000,10000,1e6]){
    const 半=自练后(0,K,.48,.96);
    assert.ok(半>K*.2);
    近似(自练后(半,K,.48,.96),.4*K);
    近似(自练后(0,K,.96,.96),.4*K);
  }
});
test('从入道到寿尽的每一年只支出一次，未进入的境界不能提前增寿',()=>{
  for(const 分配 of Object.keys(分配方式)) for(const 技艺 of [0,.05,.1,.2]){
    const r=寿元试算({分配,技艺});
    近似(r.占比.reduce((a,b)=>a+b),1);
    近似(r.年龄,16+r.打坐年+r.其他年+r.自练年+r.读书年);
    assert.equal(r.年龄,760);
    assert.equal(r.阶段.at(-1).大境界,'元婴');
    assert.equal(r.阶段.at(-1).寿尽,true);
    if(!技艺) 近似(r.占比[0],1);
    for(const s of r.阶段){
      近似(s.门数年.reduce((a,b)=>a+b),s.历年);
      assert.ok(s.年龄<=s.寿命);
    }
  }
});
test('书本占用习艺时间，转境保留熟练度，平均分配不会凭空出现专精',()=>{
  const r=寿元试算(),空=寿元试算({新书:0});
  近似(r.读书年*365,2);
  近似(空.自练年,r.自练年+r.读书年);
  assert.ok(r.占比[0]<空.占比[0]);
  for(const [i,s] of r.阶段.entries()) if(i) assert.ok(s.熟练度.every((v,k)=>v>=r.阶段[i-1].熟练度[k]));
  近似(寿元试算({分配:'十二门均分',新书:0}).占比[0],1);
  assert.ok(寿元试算({环境:'凡界'}).阶段.length<r.阶段.length);
  for(const q of [{技艺:-1},{打坐:0},{打坐:.9,技艺:.2},{新书:-1},{专精占比:0}]) assert.throws(()=>寿元试算(q),RangeError);
});
