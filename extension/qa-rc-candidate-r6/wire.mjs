// 保留 R5 启动、隔离、落盘和重启校验。仅替换本轮所需的探针。
import {readFileSync} from 'node:fs'
export function wire(src,view,swap){
 src=swap(src,'perspective(info.recall)','perspective(info.recall,item)')
 src=swap(src,'if(pass===2&&combo(item.name)){',String.raw`if(item.sibling)assert.ok(info.disk.other)
    if(pass===2&&item.ok&&combo(item.name)){`)
 view=swap(view,'const {accepted,error,errors,panelIds,advance_scene,roundsSettled}=JSON.parse(message.content)',
    'const {accepted,error,errors,panelIds,advance_scene,roundsSettled,result,roundReports}=JSON.parse(message.content)')
 view=swap(view,'advance_scene,roundsSettled})',
    "advance_scene,roundsSettled,target:result?.战外使用?.灵宝?.对象ID,battle:roundReports?.join('\\n')})")
 view=swap(view,"['joint','mix-retry'].includes(name)","item.ok")
 view=swap(view,'我等上一轮，看韩映雪和那位绿衫修士各自还记得哪些事。','我静候片刻，回想刚才发生的事。')
 view=swap(view,'const has=name=>','if(pass===2&&!item.ok){calls.push(1); c.cancel();throw Error(1)} const has=name=>')
 view=swap(view,"const last=calls.at(-1)","expect(pass===1||item.ok,'unexpected pending request'); const last=calls.at(-1)")
 // 真实箭头产生同楼另一候选，再点左箭头回到私有事件完整的候选。
 const prior=readFileSync(new URL('../qa-rc-candidate-r4/tt-webview.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n')
 const pick=prior.slice(prior.indexOf('const pick=async'),prior.indexOf('const trySiblings=async'))
 view=swap(view,'async function click(){',String.raw`
    const node=q=>document.querySelector(q)
    const visible=n=>!!n?.getClientRects().length
    const view=()=>({text:st.chat.at(-1)?.mes??''})
    `+pick+'async function click(){')
 view=swap(view,"await report('trace',{name,status,calls,receipts,prose})",String.raw`await report('trace',{name,status,calls,receipts,prose})
          if(item.sibling){
            await reload()
            const original=selected(st.chat.at(-1)).remake_meta.candidateId
            stage='ring-reroll'
            queue=[...item.sibling];calls=[];receipts=[];prose=0
            const second=await pick('right',1,true)
            expect(!firstError&&second.count===2&&second.meta&&prose===1&&!queue.length,firstError||'second candidate')
            const events=readMemoryBranch(st.chat).archive.events
            expect(events.length===1&&!events[0].summary.includes('隐身')&&events[0].knownBy.includes(item.other),'candidate leaked')
            stage='ring-return'
            await pick('left',0)
            expect(selected(st.chat.at(-1)).remake_meta.candidateId===original,'original candidate')
            await report('sibling',{name,slots:second.count,visibleOnly:true,selected:st.chat.at(-1).swipe_id,calls})
          }`)
 view=swap(view,"const history=document.querySelector",String.raw`if(pass===2&&pending){
          stage=name+'-guard'
          const snap=await c.controlSnapshot()
          expect(!snap.preview&&snap.readOnly,'pending preview exposed')
          const before=st.chat.length
          let result
          try{result=await c.runFullTurn('我停留原处。')}catch{}
          await st.flushDebouncedChatSave?.()
          expect(st.chat.length===before&&!recall&&!calls.length&&!prose&&queue.length===1&&!result?.ok,'pending entered planner')
          await report('guard',{name,readOnly:snap.readOnly,planning:false,blocked:true})
        }
        const history=document.querySelector`)
 return [src,view]
}
