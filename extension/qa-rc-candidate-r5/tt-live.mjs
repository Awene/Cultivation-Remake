// Windows only. Run after explicit TT handover. New F: portable profile per invocation.
// Copies only application defaults and the verified TT pack. No player profile or credentials.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {join,dirname,basename,resolve,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {exercise as realTurn} from '../qa-rc-candidate-r4/tt-webview.mjs'

const [,,dir,mode]=process.argv
assert.ok(process.platform==='win32'&&dir&&['stream','intent','claims','siblings','pay','life','joint'].includes(mode))
const base=realpathSync(dir)
assert.ok(base.startsWith('F:\\Cultivation-Remake-ReleaseQA\\candidate-r5-'))
const pack=join(base,'packs/tt'),digest=b=>createHash('sha256').update(b).digest('hex')
const pinned=JSON.parse(readFileSync(new URL('./packages.json',import.meta.url)))
const manifest=readFileSync(join(base,'tt.sha256'),'utf8')
assert.equal(digest(manifest),pinned.packages.tt.sha256)
const files=manifest.trim().split('\n').map(line=>{
 const [sha256,path]=line.split('  ')
 assert.equal(digest(readFileSync(join(pack,path))),sha256,path)
 return {path,sha256}
})
assert.equal(files.length,pinned.packages.tt.files)
const out=(step,data={})=>console.log(JSON.stringify({mode,step,...data}))
const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>
  /^(SystemRoot|windir|Path|PATHEXT|TEMP|TMP|ComSpec|USERNAME|USERPROFILE|LOCALAPPDATA|APPDATA|PROGRAMFILES(\(X86\))?|ProgramData|SystemDrive|PROCESSOR_ARCHITECTURE|HOMEDRIVE|HOMEPATH)$/i.test(name)))
const sh=(cmd,more={})=>execFileSync('pwsh.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',
  "$ErrorActionPreference='Stop';"+cmd],{windowsHide:true,encoding:'utf8',env:{...env,...more},timeout:60000}).trim()
const idle=()=>assert.equal(sh("if(Get-Process tauritavern -ErrorAction SilentlyContinue){'busy'}"),'','TT 已占用')
idle()
const root=mkdtempSync(join(base,'r5-'+mode+'-'))
const install='D:/application/TauriTavern',exe=join(root,'tauritavern.exe')
const profile=join(root,'data/default-user'),chats=join(profile,'chats')
const plugins=join(profile,'extensions'),runner=join(plugins,'zz-remake-d-r4')
const temp=join(root,'temp')
mkdirSync(temp)
Object.assign(env,{TEMP:temp,TMP:temp})
const mod=p=>import(pathToFileURL(join(pack,'cultivation-remake',p+'.mjs')))
const {assertParent,stateHash,checkLineage}=await mod('src/snapshot')
const list=()=>!existsSync(chats)?[]:readdirSync(chats,{recursive:true}).filter(x=>x.endsWith('.jsonl')).map(x=>join(chats,x))
const loadRows=buf=>buf.toString().trim().split(/\r?\n/).filter(Boolean).map(x=>JSON.parse(x)).filter(x=>'mes' in x)
const selected=r=>r.variables?.[r.swipe_id??0]
const unpack=v=>v.stat_data??JSON.parse(gunzipSync(Buffer.from(v.remake_gzip,'base64')).toString())
const life=mode==='life'
import {exercise as combined} from './joint-webview.mjs'
import {check,combo,perspective,verifyCalls} from './checks.mjs'
const joint=mode==='joint'
const {readMemoryBranch}=await mod('lib/memory/branch')
const {时间戳}=await mod('lib/growth/clock')
const elapsed=(a,b)=>时间戳(b.时间)-时间戳(a.时间)
const exercise=joint?combined:life?(await import(pathToFileURL(join(base,'audit/extension/qa-persistence-r1/tt-actions.mjs')))).exercise:realTurn
const source=mode==='siblings'||life?'stream':mode
const bytes=readFileSync(join(base,'native-inputs',source+'.json'))
const hashes=JSON.parse(readFileSync(join(base,'native-inputs','index.json')))
assert.equal(digest(bytes),hashes[source])
const all=JSON.parse(bytes)
const cases=life?[]:mode==='siblings'?all.filter(x=>!['idle','leak','introduce'].includes(x.fault)):all
const known=new Map(cases.map(x=>[x.name,x]))
const fileKey=name=>'D4-'+mode+'-'+name
let folder
const file=name=>join(folder,fileKey(name)+'.jsonl')
const saved=new Map(),staged=new Map()
function inspect(step,info,pass){
  if(life){
    if(step==='done'){
      const copies=list().map(p=>readFileSync(p)).filter(b=>loadRows(b).length===9)
      assert.equal(copies.length,1)
      const rows=loadRows(copies[0]),[a,b]=rows[6].variables
      checkLineage(rows,9)
      assert.equal(rows[6].swipe_id,1)
      assertParent(a.remake_meta,selected(rows[4]).remake_meta)
      assertParent(b.remake_meta,selected(rows[4]).remake_meta)
      assertParent(selected(rows[8]).remake_meta,b.remake_meta)
      assert.equal(a.remake_meta.panels.reincarnation.data.死因,'寿尽')
      assert.ok(!b.remake_meta.panels.reincarnation)
      for(const x of [a,b,selected(rows[8])]){
        const state=unpack(x)
        assert.equal(stateHash({...x,stat_data:state}),x.remake_meta.statHash)
        assert.equal(state.天地灵宝.受蛊人,'npc_fj_04_002')
      }
      info.digest=digest(copies[0])
      if(pass===1)saved.set('life',info.digest)
      else assert.equal(saved.get('life'),info.digest)
    }
    return
  }
  if(step==='welcome'){
    const current=list().filter(x=>loadRows(readFileSync(x)).length===1)
    assert.equal(current.length,1)
    folder=realpathSync(dirname(current[0]))
    assert.ok(folder.startsWith(realpathSync(root)+sep))
    const greeting=readFileSync(current[0])
    for(const {name} of cases){
      assert.match(name,/^[a-z0-9-]+$/)
      writeFileSync(file(name),greeting,{flag:'wx'})
    }
    return
  }
  if(joint&&step==='trace'){
    const item=known.get(info.name)
    assert.ok(item)
    verifyCalls(item,info.receipts,info.calls)
    assert.equal(info.prose,item.name==='pay-missing'?0:1)
    return
  }
  if(!['staged','before-reload','case','readback'].includes(step))return
  const item=known.get(info.name)
  assert.ok(item)
  const bytes=readFileSync(file(item.name)),rows=loadRows(bytes),sha=digest(bytes)
  if(step!=='before-reload')assert.equal(info.rows,rows.length)
  if(step==='staged')staged.set(item.name,sha)
  for(let i=2;i<item.rows.length;i+=2){
    const original=selected(item.rows[i]),v=selected(rows[i])
    assert.equal(rows[i].mes,item.rows[i].mes)
    assert.equal(v.remake_meta.bindingHash,original.remake_meta.bindingHash)
    assert.equal(v.remake_expired,original.remake_expired)
    if(!original.remake_expired)assert.deepEqual(unpack(v),unpack(original))
  }
  if(step==='staged')return
  if(joint){
    info.disk=check(item,rows,{readMemoryBranch,elapsed,stateHash,checkLineage})
    assert.equal(info.committed,info.disk.committed)
    assert.equal(info.pending,info.disk.pending)
    assert.deepEqual(info.knowledge,readMemoryBranch(rows).archive.events.map(e=>e.knownBy))
    if(pass===2&&combo(item.name)){
      info.next=perspective(info.recall)
      delete info.recall
    }
    info.digest=sha
    if(pass===1)saved.set(item.name,sha)
    else assert.equal(saved.get(item.name),sha)
    return
  }
  const extra=rows.slice(item.rows.length),tail=extra.at(-1),v=tail&&selected(tail)
  info.disk={
    extra:extra.length,
    name:extra.some(x=>!x.is_user&&[x.mes,...(x.swipes??[])].some(y=>y.replace(/<[^>]*>/g,'').includes('厉无常'))),
    memory:!!v?.remake_meta?.memoryDelta,
    remembered:!!(item.claim&&JSON.stringify(v?.remake_meta?.memoryDelta??{}).includes(item.claim)),
    committed:!!v?.remake_meta,
    pending:!!v?.remake_pending,
    priorSame:staged.get(item.name)===sha
  }
  if(step==='before-reload')return
  if(mode==='siblings'){
    info.slots=(tail?.swipes??[]).map((text,i)=>{
      const slot=tail?.variables?.[i]
      if(slot?.remake_meta){
        assertParent(slot.remake_meta,selected(item.rows.at(-1)).remake_meta)
        assert.equal(slot.remake_meta.swipe,i)
        assert.equal(stateHash({...slot,stat_data:unpack(slot)}),slot.remake_meta.statHash)
      }
      return {name:text.includes('厉无常'),settled:!!slot?.remake_meta,
        memory:!!slot?.remake_meta?.memoryDelta,committedEvent:!!JSON.stringify(slot?.remake_meta?.memoryDelta??{}).includes(item.claim)}
    })
  }
  assert.equal(info.committed,info.disk.committed)
  assert.equal(info.remembered,info.disk.remembered)
  if(info.committed){
    assert.equal(rows.length,item.rows.length+2)
    assert.equal(rows.at(-2).mes,item.input??item.order)
    assertParent(v.remake_meta,selected(item.rows.at(-1)).remake_meta)
    checkLineage(rows,rows.length)
    const stat=unpack(v)
    assert.equal(stateHash({...v,stat_data:stat}),v.remake_meta.statHash)
    assert.equal(v.remake_meta.verdict,'OK')
    assert.equal(stat.天地灵宝?.受蛊人??null,info.recipient)
    assert.ok(tail.mes.includes(item.text??info.story))
    if(item.amounts){
      const balances=s=>['沈青舟','韩映雪','厉无常'].map(n=>s.人物[n].持有.灵石)
      info.disk.before=balances(unpack(selected(item.rows.at(-1))))
      info.disk.after=balances(stat)
      assert.deepEqual(info.disk.after,info.surface.balances)
      info.disk.delta=info.disk.after.map((n,i)=>n-info.disk.before[i])
      info.disk.panels=Object.values(v.remake_meta.panels).filter(p=>p.payment).map(p=>({id:p.payment.id,amount:p.payment.amount,display:p.data.变化}))
      assert.deepEqual(info.disk.panels,info.surface.panels)
    }
    info.disk.disclosed=stat.人物.厉无常.npc信息.姓名已公开??null
  }
  info.diskMatch=true
  info.sourceDigest=sha
  if(pass===1)saved.set(item.name,sha)
  if(pass===2)info.sameDisk=saved.get(item.name)===sha
}
async function run(pass){
  idle()
  const path='/'+randomUUID(),job=Promise.withResolvers()
  let last
  const server=createServer(async(req,res)=>{
    if(req.url!==path){res.writeHead(404).end();return}
    res.setHeader('Access-Control-Allow-Origin','*')
    res.setHeader('Access-Control-Allow-Private-Network','true')
    if(req.method!=='POST'){res.end();return}
    try{
      let body=''
      for await(const chunk of req){body+=chunk;assert.ok(body.length<16000)}
      const {step,...info}=JSON.parse(body)
      last=step
      inspect(step,info,pass)
      out(step,{pass,...info})
      res.end('{}')
      if(step==='done')job.resolve()
      if(step==='failed')job.reject(Error(info.reason))
    }catch(e){res.writeHead(500).end();job.reject(e)}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+path
  const args=[url,life?'reroll':mode,pass].map(x=>JSON.stringify(x)).join(',')
  writeFileSync(join(runner,'index.js'),"import * as st from '/script.js';\n"+exercise.toString()+
    '\nlet once=false;function go(){if(!once){once=true;exercise(st,'+args+')}}'+
    '\nst.eventSource.once(st.event_types.APP_READY,()=>setTimeout(go,600));'+
    '\nsetTimeout(()=>{if(window.__CULTIVATION_REMAKE_PLAN_D__)go()},8000)')
  const timer=setTimeout(()=>job.reject(Error('TT timeout '+last)),420000)
  let pid
  try{
    idle()
    pid=sh("($p=Start-Process -FilePath $env:QA_EXE -WorkingDirectory $env:QA_DIR -WindowStyle Hidden -PassThru).Id",
      {QA_EXE:exe,QA_DIR:root,WEBVIEW2_USER_DATA_FOLDER:join(root,'webview'),
       WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--disable-background-timer-throttling --disable-renderer-backgrounding'})
    assert.match(pid,/^\d+$/)
    await job.promise
    await sleep(3000)
  }finally{
    clearTimeout(timer);server.close();server.closeAllConnections()
    if(/^\d+$/.test(pid??'')){
      sh('$p=Get-Process -Id ([int]$env:QA_ID) -ErrorAction SilentlyContinue; if($p -and $p.Path -eq $env:QA_EXE){$null=$p.CloseMainWindow();if(-not $p.WaitForExit(6000) -and $p.Path -eq $env:QA_EXE){Stop-Process -InputObject $p;$null=$p.WaitForExit(4000)}};exit 0',
        {QA_ID:pid,QA_EXE:exe})
    }
    await sleep(1800)
    idle()
    out('closed',{pass})
  }
}
sh("foreach($n in @('tauritavern.exe','default','frontend-templates')){Copy-Item -LiteralPath (Join-Path $env:QA_INSTALL $n) -Destination $env:QA_DIR -Recurse}",{QA_INSTALL:install,QA_DIR:root})
writeFileSync(join(root,'portable.flag'),'')
const settings=join(root,'default/content/settings.json')
writeFileSync(settings,JSON.stringify({...JSON.parse(readFileSync(settings)),firstRun:false}))
mkdirSync(runner,{recursive:true})
sh('Copy-Item -LiteralPath $env:QA_PACK -Destination $env:QA_PLUGINS -Recurse',{QA_PACK:join(pack,'cultivation-remake'),QA_PLUGINS:plugins})
for(const name of [exe,profile,runner])assert.ok(realpathSync(name).startsWith(realpathSync(root)+sep))
const resources=files.filter(x=>x.path.startsWith('cultivation-remake/'))
assert.equal(resources.length,849)
for(const {path,sha256} of resources)assert.equal(digest(readFileSync(join(plugins,path))),sha256,path)
writeFileSync(join(runner,'manifest.json'),JSON.stringify({display_name:'D R4',loading_order:2000,js:'index.js',
  requires:[],optional:[],author:'QA',version:'1'}))
const input=life?readFileSync(join(base,'tt-reroll.json')):JSON.stringify(cases)
writeFileSync(join(runner,life?'reroll.json':'cases.json'),input)
out('portable',{checked:resources.length,cases:cases.length,inputDigest:digest(input)})
await run(1)
await run(2)
