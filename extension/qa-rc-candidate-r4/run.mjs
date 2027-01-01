// Windows only. Run with a fresh copy of the frozen TT package. No production profile or connection.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cpSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync,realpathSync,existsSync} from 'node:fs'
import {join,resolve,dirname,basename} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID, createHash} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {exercise} from './exercise.mjs'

const [, , folder, mode='start', existing] = process.argv
assert(['start','verify','atlas','timed','resume','post','race','manual','duplicate','fixed','twins'].includes(mode))
assert.ok(process.platform==='win32' && folder)
const allow=Object.fromEntries(Object.entries(process.env).filter(([name])=>
  /^(SystemRoot|windir|Path|PATHEXT|TEMP|TMP|ComSpec|USERNAME|USERPROFILE|LOCALAPPDATA|APPDATA|PROGRAMFILES(\(X86\))?|ProgramData|SystemDrive|PROCESSOR_ARCHITECTURE|HOMEDRIVE|HOMEPATH)$/i.test(name)))
const sh=(command,env={})=>execFileSync('pwsh.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',
  "$ErrorActionPreference='Stop';"+command],{env:{...allow,...env},windowsHide:true,encoding:'utf8',timeout:240000}).trim()
const idle=()=>assert.equal(sh("if(Get-Process tauritavern -ErrorAction SilentlyContinue){'busy'}"),'','有运行中的 TT，停止测试')
idle()
const pack=realpathSync(resolve(folder,'cultivation-remake'))
const install='D:/application/TauriTavern'
const root=realpathSync(existing || mkdtempSync(join(tmpdir(),'remake-c-')))
assert.equal(dirname(root),realpathSync(tmpdir()))
assert.equal(dirname(root),realpathSync(new URL('./',import.meta.url)))
assert.match(basename(root),/^remake-c-\w{6}$/)
const own=join(root,'.qa-c')
const exe=join(root,'tauritavern.exe'),profile=join(root,'data/default-user'),plugins=join(profile,'extensions')
const runner=join(plugins,'zz-remake-c')
if(!existing){
  sh("foreach($file in @('tauritavern.exe','default','frontend-templates')){Copy-Item -LiteralPath (Join-Path $env:QA_INSTALL $file) -Destination $env:QA_DIR -Recurse}",{QA_INSTALL:install,QA_DIR:root})
  writeFileSync(join(root,'portable.flag'),'')
  const settings=join(root,'default/content/settings.json')
  writeFileSync(settings,JSON.stringify({...JSON.parse(readFileSync(settings,'utf8')),firstRun:false}))
  mkdirSync(runner,{recursive:true})
  sh("Copy-Item -LiteralPath $env:QA_PKG -Destination $env:QA_EXT -Recurse",{QA_PKG:pack,QA_EXT:join(plugins,'cultivation-remake')})
  writeFileSync(join(runner,'manifest.json'),JSON.stringify({display_name:'QA C',loading_order:2000,js:'index.js',requires:[],optional:[],author:'Test',version:'1'}))
  writeFileSync(own,pack)
}else{
  assert.equal(readFileSync(own,'utf8'),pack)
  assert.ok(existsSync(join(root,'portable.flag')))
  for(const path of [exe,profile,runner])assert.equal(realpathSync(path),path)
}
console.log('isolated',basename(root),mode)
const user=join(root,'webview-'+randomUUID())
const path='/'+randomUUID()
const job=Promise.withResolvers()
let importOutcome
const server=createServer(async(req,res)=>{
  if(req.url===path+'/manual'&&req.method==='GET'&&req.headers.origin==='http://tauri.localhost'){
    res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
    res.setHeader('Content-Type','image/png')
    res.end(readFileSync(join(dirname(pack),'本格修仙-Remake.png')))
    return
  }
  if(req.url!==path){res.writeHead(404).end();return}
  res.setHeader('Access-Control-Allow-Origin','*')
  res.setHeader('Access-Control-Allow-Private-Network','true')
  if(req.method!=='POST'){res.end();return}
  let body=''
  req.setEncoding('utf8')
  for await(const c of req){
    body+=c
    if(body.length>262144){res.writeHead(413).end();return}
  }
  let result
  try{result=JSON.parse(body)}catch{res.writeHead(400).end();return}
  if(!result||typeof result!=='object'){res.writeHead(400).end();return}
  if(result.provider){res.writeHead(403).end();return}
  res.end('{}')
  clearTimeout(startTimer)
  console.log(JSON.stringify(result).slice(0,900))
  if(result.step==='imported')importOutcome=result.outcome
  if(result.step==='done')job.resolve(result)
  if(result.step==='failed')job.reject(Error('宿主断言失败'))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port+path
writeFileSync(join(runner,'index.js'),"import * as st from '/script.js';\n"+exercise.toString()+
  '\nconst url='+JSON.stringify(url)+';let started=false;const start=()=>{if(started)return;started=true;setTimeout(()=>exercise(st,url,'+JSON.stringify(mode)+'),700)};'+
  'st.eventSource.once(st.event_types.APP_READY,start);fetch(url,{method:"POST",body:JSON.stringify({step:"extension loaded"})});'+
  'setTimeout(()=>{if(window.__CULTIVATION_REMAKE_PLAN_D__)start()},5000)')
let pid
const timer=setTimeout(()=>job.reject(Error('隔离宿主超时')),410000)
const startTimer=setTimeout(()=>job.reject(Error('扩展未启动')),40000)
try{
  idle()
  pid=sh('($p=Start-Process -FilePath $env:QA_EXE -WorkingDirectory $env:QA_DIR -WindowStyle Hidden -PassThru).Id',
    {QA_EXE:exe,QA_DIR:root,WEBVIEW2_USER_DATA_FOLDER:user,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--disable-background-timer-throttling --disable-renderer-backgrounding'})
  writeFileSync(join(tmpdir(),'active.json'),JSON.stringify({root,exe,pid,user,mode}))
  const result=await job.promise
  await sleep(1500)
  const dir=join(profile,'chats')
  const files=readdirSync(dir,{recursive:true}).filter(f=>f.endsWith('.jsonl'))
  const sessions=files.map(f=>readFileSync(join(dir,f),'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x)).filter(x=>'mes' in x))
  const current=sessions.find(x=>x.length===result.count&&x[0].variables?.[0]?.stat_data?.天地灵宝?.标识==='furnace')
  assert.ok(current,'检查灵宝与所选存档')
  assert.ok(current[1]?.is_user)
  const tail=current.at(-1),slot=tail.variables?.[tail.swipe_id??0]
  if(['start','timed','verify'].includes(mode)){
    assert.equal(current.length,5);assert.ok(current[2].variables[0].remake_meta.candidateId)
    assert.equal(slot.stat_data.时间.时辰,'酉时')
    assert.equal(slot.stat_data.时间.秒,300)
    assert.ok(slot.remake_meta.candidateId&&!slot.remake_pending)
  }
  if(['swipe','backup'].includes(mode)){
    assert.equal(tail.swipe_id,1)
    assert.notEqual(tail.variables[0].remake_meta.candidateId,tail.variables[1].remake_meta.candidateId)
  }
  if(['start','duplicate'].includes(mode)&&importOutcome!=='verified'){
    // Record the failed receipt after verifying the actual card, without losing downstream evidence.
    console.error('C-TT-01 已导卡但控制面板未核准版本')
    process.exitCode=1
  }
  console.log('disk',current.length,current.at(-1).swipes?.length,createHash('sha256').update(JSON.stringify(current[0].variables)).digest('hex').slice(0,16))
}finally{
  clearTimeout(startTimer)
  clearTimeout(timer)
  server.close()
  server.closeAllConnections()
  if(/^\d+$/.test(pid??''))sh('$p=Get-Process -Id ([int]$env:QA_ID) -ErrorAction SilentlyContinue; if($p -and $p.Path -eq $env:QA_EXE){$null=$p.CloseMainWindow(); if(-not $p.WaitForExit(3500) -and $p.Path -eq $env:QA_EXE){Stop-Process -InputObject $p}};exit 0',{QA_ID:pid,QA_EXE:exe})
  await sleep(3000);idle();console.log("TT count=0")
}
