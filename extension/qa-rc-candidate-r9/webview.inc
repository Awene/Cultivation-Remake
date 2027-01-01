    // 接在 R7 browser.mjs 的固定回包、原生发送和重读函数之后。
    try{
      settings()
      await sleep(400)
      const {projectFolio}=await import('../cultivation-remake/src/folio.mjs')
      for(const item of cases){
        const {name}=item
        if(pass===1){
          await stageCase(item)
          for(const [n,step] of item.steps.entries()){
            await turn({...step,name:name+'-'+n})
            await report('saved',{name,n})
          }
        }else{
          await open(item)
          await reload()
        }
        stage=name+'-view'
        const end=st.chat.length-1
        expect(st.chat.length===item.rows.length+2*item.steps.length,'wrong row count')
        const row=document.querySelector('#chat [mesid="'+end+'"]')
        row?.scrollIntoView({block:'start'})
        const find=k=>row?.querySelector('.remake-floor-status')?.shadowRoot?.querySelector('iframe')?.contentDocument?.querySelector(k)
        await until(()=>find('.relicEntry'),'missing folio')
        const snapshot=await readStat(current())
        expect(stateHash({...current(),stat_data:snapshot})===current().remake_meta.statHash,'state')
        if(name==='identity'){
          expect(projectFolio(snapshot).people.find(p=>p.actor==='npc_fj_04_004')?.name==='白秋禾','wrong profile')
          expect(row.querySelector('.mes_text')?.innerText.includes('白秋禾'),'hidden answer')
        }
        if(name==='whisper'){
          const event=readMemoryBranch(st.chat).archive.events.at(-1)
          expect(event.knownBy.join() === 'player,npc_fj_04_002','wrong listener')
        }
        find('.relicEntry').click()
        await until(()=>find('#inspect[open] .relicStatus'),'relic unavailable')
        const title=find('#inspect[open] h3').innerText
        const img=find('#inspect[open] .relicPlate img')
        await img.decode()
        expect(img.naturalWidth>0,'image')
        find('#inspect[open] [data-key="dismiss"]').click()
        await until(()=>!find('#inspect[open]'),'close')
        await flush()
        await report('read',{name,title,rows:st.chat.length})
      }
    }finally{svc.sendRequest=send;window.fetch=original}
    await report('done')
  }catch(e){
    await report('failed',{stage,reason:String(e?.message??e).slice(0,270),line:String(e.stack??'').split('\n')[1]?.slice(-95)})
  }
}
