// Same synthetic opening and order as A8, plus the already fixed offline writer text.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const read=file=>execFileSync('git',['show','e0dba1f23659f89e2401f9c7053624104ed6e02f:extension/qa-story-r8/'+file],{encoding:'utf8'})
const original=JSON.parse(read('gu.json'))
export const prose=read('cases.mjs').match(/export const guBody='([^'\n]+)'/)[1]
const load=p=>import(pathToFileURL(resolve(process.env.REMAKE_B_PACK,'cultivation-remake',p+'.mjs')))
const {buildOpening,openingMessage}=await load('src/opening-state')
const {presetChoices}=await load('ui/opening/choices')
const {data,play}=await import(pathToFileURL(resolve(process.env.REMAKE_B_FIXTURES,'host.mjs')))
assert.deepEqual(original.row.calls,{deepseek:6,gemini:0})
assert.equal(original.row.committed,false)
// A6 opening('gu') used by A8. Assert generated IDs against both real get_character calls.
const start=buildOpening(data,{...presetChoices(1),name:'谢云桥',relic:'gu',
  prose:'你和同门林弦、周砚在客店院中晾药。林弦正翻着竹匾里的药材，周砚在旁理顺草绳。',
  partners:[{name:'林弦',sex:'女',race:'人族',L:1,relation:'同门',appearance:'一身青衫',personality:'做事细致，担心受潮，急着晾好药材'},
    {name:'周砚',sex:'男',race:'人族',L:1,relation:'同门',appearance:'穿灰布衣',personality:'耐心寡言，专心理绳'}]})
assert.ok(Object.values(start.save.人物).every(p=>p.寿元.年龄>=18))
const people=start.save.人物
assert.deepEqual([people.林弦.人物ID,people.周砚.人物ID].sort(),original.requests[3].calls.map(c=>c.args.id).sort())
const chat=[openingMessage(start,'合成场景')]
export const makeOrder=()=>({id:'guOrder',order:original.order,b:{chat:structuredClone(chat),before:start.save},target:people.周砚.人物ID})
