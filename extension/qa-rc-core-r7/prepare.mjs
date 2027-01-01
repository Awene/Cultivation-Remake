// node extension/qa-rc-core-r7/prepare.mjs <已含 packs 的独立目录> <运行提交>
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
const [,,folder,commit]=process.argv
assert.ok(folder&&/^[0-9a-f]{40}$/.test(commit))
const root=resolve(folder)
const baseline='8bc2794958c1a7983da0ee02f8e5213830a42bca'
const A6='903f84f0e5416cedbdc1ed8de2038ba173dcb17e'
const B6='d33dfa9cadac3eff2a564833789b0202b4d950ba'
const git=(...args)=>execFileSync('git',args,{windowsHide:true,encoding:'utf8'}).trim()
git('merge-base','--is-ancestor',baseline,commit)
execFileSync(process.execPath,['extension/qa-rc-core-r6/prepare.mjs',root,commit],{windowsHide:true,stdio:'inherit'})
const proof=JSON.parse(readFileSync(join(root,'core-r6.json')))
assert.equal(proof.runtime,commit)
function extract(group,ref,target){
  const path=join(root,target),tar=join(path,group+'.tar'),dir='extension/qa-'+group
  git('-c','core.autocrlf=false','archive','--format=tar','--output='+tar,ref,'--',dir)
  execFileSync('tar',['-xf',tar,'-C',path],{windowsHide:true})
  for(const file of git('ls-tree','-r','--name-only',ref,'--',dir).split('\n'))
    assert.equal(git('hash-object','--no-filters',join(path,file)),git('rev-parse',ref+':'+file))
}
extract('story-r6',A6,'story')
extract('gameplay-r6',B6,'offline')
const changed=git('diff','--name-only',baseline,commit,'--','extension/cultivation-remake').split('\n')
writeFileSync(join(root,'core-r7.json'),JSON.stringify({...proof,changed,baseline,refs:{...proof.refs,A6,B6}},null,2)+'\n',{flag:'wx'})
