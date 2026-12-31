// Windows 可选专项。node extension/check-backup-tt.mjs <check-baseline 生成的 tt 目录>
// 只用全新的便携数据目录与默认测试角色。宿主与 JSONL 真实，不设模型、不复制玩家配置。
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cpSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,writeFileSync,rmSync} from 'node:fs'
import {join,resolve,dirname,basename} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {volumeFixture} from './qa-backup-fixture.mjs'

if(process.platform!=='win32'||!process.argv[2])throw Error('请提供 Windows 隔离验收用的 tt 包目录')
const sh=(command,env={})=>execFileSync('pwsh.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',
  "$ErrorActionPreference='Stop';"+command],{env:{...process.env,...env,DEEPSEEK_API_KEY:''},windowsHide:true,encoding:'utf8',timeout:20000}).trim()
const idle=()=>assert.equal(sh("if(Get-Process tauritavern -ErrorAction SilentlyContinue){'busy'}"),'','有运行中的 TT，停止测试')
idle()
const pack=resolve(process.argv[2])
const {service,sample}=await volumeFixture(pack)
const count=2,turns=Number(process.argv[3]??80)
assert.ok(Number.isInteger(turns)&&turns>=42&&turns<=300)
const {chat}=sample(turns,count,true)
const {file,issues}=await service(chat,'test-source').api.exportChat()
assert.deepEqual(issues,[])
assert.equal(file.version,2)
const install=process.env.TT_ROOT||'D:/application/TauriTavern'
const root=mkdtempSync(join(tmpdir(),'remake-b01-'))
const exe=join(root,'tauritavern.exe')
const profile=join(root,'data/default-user'),plugins=join(profile,'extensions')
const runner=join(plugins,'zz-remake-b01')
for(const f of ['tauritavern.exe','default','frontend-templates'])cpSync(join(install,f),join(root,f),{recursive:true})
writeFileSync(join(root,'portable.flag'),'')
const settings=join(root,'default/content/settings.json')
writeFileSync(settings,JSON.stringify({...JSON.parse(readFileSync(settings,'utf8')),firstRun:false}))
mkdirSync(runner,{recursive:true})
cpSync(join(pack,'cultivation-remake'),join(plugins,'cultivation-remake'),{recursive:true})
writeFileSync(join(runner,'manifest.json'),JSON.stringify({display_name:'B01',loading_order:2000,js:'index.js',requires:[],optional:[],author:'Test',version:'1'}))
writeFileSync(join(runner,'test.json'),JSON.stringify(file))

async function exercise(st,url,pass,turns){
  const report=async(step,more={})=>fetch(url,{method:'POST',credentials:'omit',body:JSON.stringify({step,...more})})
  try{
    await report('start')
    const api=window.__CULTIVATION_REMAKE_PLAN_D__
    if(!api)throw Error('未装配扩展')
    const id=st.characters.findIndex(c=>c.avatar==='default_Seraphina.png')
    if(id<0)throw Error('缺默认测试卡')
    await st.selectCharacterById(id,{switchMenu:false})
    if(!api.bindCurrentCharacter(true))throw Error('绑定失败')
    const {controller}=api
    await controller.syncOwner()
    await report('selected',{length:st.chat.length})
    const backup=controller.backup
    if(pass===1){
      const body=await (await fetch(new URL('./test.json',import.meta.url))).text()
      const check=await backup.inspectFile(body)
      await report('preview',{ok:check.canImport,snapshots:check.snapshots,issues:check.issues})
      if(!check.canImport||check.snapshots!==turns*2)throw Error('预检失败')
      await backup.importCopy(check.token)
    }
    const {readStat}=await import('../cultivation-remake/src/history.mjs')
    const first=st.chat[2],last=st.chat.at(-1)
    if(st.chat.length!==2*turns+1||first.swipe_id!==1||last.swipe_id!==1||
      !last.variables[1].stat_data||!(await readStat(first.variables[0])).人物.沈青舟.本局管理.book)throw Error('重开后的楼层或冷候选不符')
    if(pass===2){
      await backup.saveCurrent()
      // 从重启后的真实末楼构造下一轮。使用固定工具回包，只验至待提交，绝不发模型请求。
      const base=new URL('../cultivation-remake/',import.meta.url)
      const {createPlanDTurnSession}=await import('../cultivation-remake/src/slice-session.mjs')
      const {readMemoryBranch}=await import('../cultivation-remake/lib/memory/branch.mjs')
      const {contentReference,makeBinding}=await import('../cultivation-remake/src/snapshot.mjs')
      const {readBundle,createReleases,planD}=await import('../cultivation-remake/src/release-context.mjs')
      const {bundled:{manifest}}=await import('../cultivation-remake/src/bundled.mjs')
      const releases=createReleases({currentGeneration:manifest.generation,initial:manifest.releaseId,
        entries:[{manifest,engine:planD,load:()=>readBundle(base)}]})
      const data=await releases.load()
      const {remake_meta:m,stat_data:state}=last.variables[1],branch=readMemoryBranch(st.chat)
      const session=createPlanDTurnSession(data,{floor:st.chat.length+1,swipe:0,previousStat:state,
        previousSchema:m.saveSchema,previousProse:last.mes,playerInput:'继续等候。',baseCommitVersion:m.commitVersion,
        memoryArchive:branch.archive,memoryParent:branch.key,binding:makeBinding(contentReference(data),m)})
      const plan=session.execPlannerTool('submit_plan_handoff',{scene:{presentNpcIds:[]},elapsedSeconds:30,
        beats:[{order:1,summary:'等候片刻。'}],stopAt:'等候下一步'})
      if(!plan.accepted)throw Error('下一轮规划失败 '+plan.error)
      session.buildSettlementUserMessage('你在雪地里等了一会儿。')
      if(!session.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)throw Error('下一轮核验失败')
      const next=session.getCommitCandidate()
      if(next.action!=='READY_TO_COMMIT'||next.memoryParent!==branch.key||
        next.finalSave.人物.沈青舟.本局管理.book.id!==state.人物.沈青舟.本局管理.book.id||
        JSON.stringify(next.finalSave.时间)===JSON.stringify(state.时间))throw Error('没有继承原分支、世界书或推进时间')
      await report('next-turn',{ready:true})
    }
    await report('done',{rows:st.chat.length,hot:!!last.variables[1].stat_data,cold:!!first.variables[0].remake_gzip})
  }catch(e){await report('failed',{reason:String(e?.message??e).slice(0,160)})}
}

async function run(pass){
  idle()
  const path='/'+randomUUID()
  const job=Promise.withResolvers()
  const server=createServer(async(req,res)=>{
    if(req.url!==path){res.writeHead(404).end();return}
    res.setHeader('Access-Control-Allow-Origin','*')
    res.setHeader('Access-Control-Allow-Private-Network','true')
    if(req.method!=='POST'){res.end();return}
    let body=''
    for await(const c of req)body+=c
    res.end('{}')
    const result=JSON.parse(body)
    console.log(pass,result)
    if(result.step==='done')job.resolve()
    if(result.step==='failed')job.reject(Error(result.reason))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+path
  writeFileSync(join(runner,'index.js'),"import * as st from '/script.js';\n"+exercise.toString()+
    '\nst.eventSource.once(st.event_types.APP_READY,()=>setTimeout(()=>exercise(st,'+JSON.stringify(url)+','+pass+','+turns+'),500))')
  let pid
  const timer=setTimeout(()=>job.reject(Error('隔离宿主超时')),180000)
  try{
    pid=sh('($p=Start-Process -FilePath $env:QA_EXE -WorkingDirectory $env:QA_DIR -WindowStyle Hidden -PassThru).Id',
      {QA_EXE:exe,QA_DIR:root,WEBVIEW2_USER_DATA_FOLDER:join(root,'webview')})
    await job.promise
    await sleep(1500)
    const dir=join(profile,'chats')
    const files=readdirSync(dir,{recursive:true}).filter(f=>f.endsWith('.jsonl'))
    const rows=files.map(f=>readFileSync(join(dir,f),'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x)).filter(x=>'mes' in x))
      .find(rows=>rows.length===turns*2+1)
    assert.ok(rows,'JSONL 行数')
    for(let i=2;i<rows.length;i+=2)for(const s of [0,1])
      assert.equal(rows[i].variables[s].remake_meta.candidateId,chat[i].variables[s].remake_meta.candidateId)
    console.log('JSONL checked',turns*2)
  }finally{
    clearTimeout(timer)
    server.close()
    server.closeAllConnections()
    if(/^\d+$/.test(pid??''))sh('$p=Get-Process -Id ([int]$env:QA_ID) -ErrorAction SilentlyContinue; if($p -and $p.Path -eq $env:QA_EXE){Stop-Process -InputObject $p -Force}',{QA_ID:pid,QA_EXE:exe})
    await sleep(1500)
  }
}
try{
  await run(1)
  await run(2)
}finally{
  const target=realpathSync(root)
  if(dirname(target)===realpathSync(tmpdir())&&/^remake-b01-[a-zA-Z0-9]{6}$/.test(basename(target)))
    try{rmSync(target,{recursive:true,force:true,maxRetries:4,retryDelay:400})}catch{console.warn('临时目录尚未释放',target)}
}
