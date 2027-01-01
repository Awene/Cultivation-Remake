const life=false,cases=JSON.parse(readFileSync(join(base,'art-input.json')))
const {dataFiles}=await mod('src/release-context')
const {createPlanDTurnSession}=await mod('src/slice-session')
const data=Object.fromEntries(Object.entries(dataFiles).map(([k,f])=>[k,JSON.parse(readFileSync(join(pack,'cultivation-remake/data',f+'.json')))]))
let folder
const file=name=>join(folder,'Relic-'+name+'.jsonl')
const checked=[]
function inspect(step,info,pass){
  if(step==='welcome'){
    const current=list().filter(x=>loadRows(readFileSync(x)).length===1)
    assert.equal(current.length,1)
    folder=realpathSync(dirname(current[0]))
    assert.ok(folder.startsWith(realpathSync(root)+sep))
    for(const {name} of cases){
      assert.ok(['gu','none','furnace','ring','field'].includes(name))
      writeFileSync(file(name),readFileSync(current[0]),{flag:'wx'})
    }
  }
  if(step==='disk'){
    const item=cases.find(c=>c.name===info.name)
    assert.ok(item)
    const rows=loadRows(readFileSync(file(item.name)))
    assert.equal(rows.length,item.rows.length)
    checkLineage(rows,rows.length)
    const last=rows.at(-1)
    assert.equal(last.swipe_id??0,0)
    for(const [i,r] of item.rows.entries()){
      assert.equal(rows[i].mes,r.mes)
      if(!r.variables)continue
      assert.equal(rows[i].variables.length,r.variables.length)
      for(const [j,wanted] of r.variables.entries()){
        const actual=rows[i].variables[j]
        assert.deepEqual(actual.remake_meta,wanted.remake_meta)
        const stat=unpack(actual)
        assert.deepEqual(stat,wanted.stat_data)
        assert.equal(stateHash({...actual,stat_data:stat}),actual.remake_meta.statHash)
        if(i===rows.length-1){
          const s=createPlanDTurnSession(data,{previousStat:stat,playerInput:'我查看行囊。'})
          assert.deepEqual(s.plannerTools.map(t=>t.function.name).sort(),item.actionSets[j])
        }
      }
    }
    checked.push(item.name)
    info.slots=last.variables.length
    info.intact=true
  }
  if(step==='done')assert.deepEqual(checked,Array.from({length:pass},()=>cases.map(x=>x.name)).flat())
}
