import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {atlasData} from '../doc/美术/月下问道/atlas-data.mjs'
import {atlasHitRows,atlasView,stateAt} from './cultivation-remake/ui/opening/atlas.mjs'
import {isHome} from './cultivation-remake/ui/opening/choices.mjs'

const {bounds,states,points,rows}=atlasData()
const graph=JSON.parse(readFileSync(new URL('./cultivation-remake/data/fanjie_graph.json',import.meta.url)))
const towns=graph.nodes.filter(isHome)

test('州域点选只读分域第一层，海面和图外不选州，边界归右侧格子',()=>{
  const cells=atlasHitRows(Uint8Array.of(0,1,1,2, 2,2,0,0, 1,1,1,1, 1,1,1,1),[0,0,4,2])
  assert.deepEqual([-1,0,1,2.99,3,4].map(u=>stateAt(cells,u,.9)),[0,0,1,1,2,0])
  assert.deepEqual([-1,0,1,2].map(v=>stateAt(cells,0,v)),[0,0,2,0])
  assert.throws(()=>atlasHitRows(new Uint8Array(8),[0,0,4,2]),/尺寸/)
})

test('开局图与正式合卷使用同一套州名、州域编号及偏移',()=>{
  const [left,top,w,h]=bounds
  assert.equal(states.length,17)
  assert.equal(rows.length,h)
  assert.ok(rows.every(row=>row.at(-2)===w))
  states.forEach(({name,x,y},i)=>assert.equal(stateAt(rows,x-left,y-top),i+1,name))
  assert.equal(stateAt(rows,0,0),0)
})

test('横屏、竖屏和展开视图均能从全图放大至各州，所有可选出生地都在框内',()=>{
  const [,,w,h]=bounds
  for(const [W,H] of [[320,240],[390,409],[390,730],[820,480],[980,764],[1320,330],[1920,960]]){
    const full=atlasView(bounds,null,W,H)
    assert.equal(full.scale,Math.min(W/w,H/h))
    let count=0
    for(const state of states){
      const {x,y,scale}=atlasView(bounds,state.box,W,H)
      assert.ok(scale>full.scale,state.name)
      for(const p of towns.filter(t=>t.domain===state.name)){
        const [u,v]=points[p.id]
        assert.ok(Math.abs(u-x)*scale<=W/2-9&&Math.abs(v-y)*scale<=H/2-9,p.domain+p.name)
        count++
      }
    }
    assert.equal(count,towns.length)
  }
})
