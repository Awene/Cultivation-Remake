// Compare raw TAP, browser signals and preserved failure labels. Does not start TT.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [,,run,file]=process.argv
const read=key=>readFileSync(join(run,'logs',key),'utf8').replaceAll('\r','')
const log=k=>read(k+'.log')
const out={},counts={}
function check(group,name,n,missing=0){
 const src=log(name)
 const number=k=>Number(src.match(new RegExp('^# '+k+' (\\d+)','m'))?.[1])
 for(const key of ['todo','skipped','cancelled'])assert.equal(number(key),0,name)
 assert.equal(number('tests'),n,name)
 assert.equal(number('pass'),n-missing,name)
 assert.equal(number('fail'),missing,name)
 const g=counts[group]??={passed:0,total:0}
 g.total+=n;g.passed+=number('pass')
}
check('suite','all',2148)
check('pack','combined2',262)
check('A','A',629)
check('B','B',719)
const rows=JSON.parse(read('A3.json'))
assert.equal(rows.length,209)
const miss=rows.filter(x=>!x.match)
assert.deepEqual(miss.map(x=>x.id).sort(),['K6','K8','K9'])
assert.ok(miss.every(x=>x.actual==='中断'&&x.expect==='拒绝'))
const disclosure=log('disclosure')
for(const id of ['K6','K8','K9']){
 const group=disclosure.split('\n'+id+' {')[1].split('}')[0]
 assert.match(group,/committed: false/)
 assert.match(group,/pending: true/)
 assert.match(group,/newListener: false/)
}
assert.match(disclosure,/合法收件人 .*committed: true, newListener: true/)
assert.match(disclosure,/正确拒绝台词 .*committed: true, newListener: false/)
counts.A3={passed:206,total:209}
out.disclosure={original:miss.map(({id,expect,actual})=>({id,expect,actual})),details:disclosure}
check('D-source','related',158)
const old={continuity:6,journey:5,chronicle:1,upgrade:1,faults:27,branches:100,formats:27,'history-risk':10,reroll:4}
const pins={points:12,claims:18,intent:21}
const groups={old,new:{...pins,branches:65,recovery:44},extra:{expressions:30,memory:43,points:21,stream:31},repin:{original:12,...pins}}
const modes=['tt','regular','full']
out.modification={}
for(const mode of modes){
 for(const [g,suites] of Object.entries(groups)){
    for(const [name,total] of Object.entries(suites)){
      if(g==='repin'&&name==='original')check('D-original',mode+'-repin-'+name,total)
      else check('D-'+g,[mode,...(g==='old'?[]:[g]),name].join('-'),total)
    }
 }
 const older=log(mode+'-d20').split('\n').filter(x=>x.startsWith('{')).map(x=>JSON.parse(x))
 assert.equal(older.length,6)
 assert(older.every(d=>d.writes===0&&d.issues.some(e=>e.includes('缺少原版'))))
 const direct=log(mode+'-original')
 assert.deepEqual(direct.split('\n').filter(s=>s.startsWith('not ok ')).map(s=>s.replace(/^not ok \d+ - /,'')),['positive-gu','positive-ring'])
 assert.equal((direct.match(/code: 'RELEASE_MISSING'/g)??[]).length,2)
 out.originalVersion??={}
 out.originalVersion[mode]={unavailable:older.map(x=>x.name),missingRelease:['positive-gu','positive-ring'],reason:'RELEASE_MISSING'}
 const sample=log(mode+'-extra-expressions').split('\n').find(x=>x.startsWith('{"name":"modify"'))
 const {expected,proposal,target,toolSuccess,recipient,committed,prose,writes}=JSON.parse(sample)
 assert.deepEqual([expected,proposal,target,toolSuccess,recipient,committed,prose,writes],['厉无常','韩映雪','厉无常',false,null,false,0,0])
 out.modification[mode]={expected,proposal,target,toolSuccess,recipient,committed,prose,writes}
}
check('D-host','repin-d3',31)
check('D-follow','follow',8,1)
check('D-backup','life-fixture',1)
out.follow=log('follow').split('\n').filter(x=>x.startsWith('not ok '))
assert.match(out.follow[0],/modify/)
for(const m of modes){
 for(const [i,n] of [13,19,5,13,9,8,4,4,1].entries()){
   const passed=log('Cstatus').split('\n').includes(m+' '+i+' 0')
   let s=log('C-'+m+'-'+i)
   if(!passed){
     assert.equal(i,8)
     assert.match(s,/TimeoutError/)
     assert.ok(log('onboarding-retry').split('\n').includes(m+' 8 0'))
     out.retries??={}
     out.retries[m]=s.split('\n').find(x=>x.includes('Timeout '))
     s=log('C-'+m+'-8-retry')
   }
   if(i===8)assert.match(s,/原生控件导卡.*通过/)
   else assert.equal((s.match(/^PASS /gm)??[]).length,n,m+' '+i)
   const group=['C','C','C','C','C','C','C-interleaved','C-atlas','C-onboarding'][i]
   const g=counts[group]??={passed:0,total:0}
   g.passed+=n;g.total+=n
 }
}
out.counts=counts
out.paidModelCalls=0
if(file)writeFileSync(file,JSON.stringify(out,null,2)+'\n',{flag:'wx'})
console.log(counts)
