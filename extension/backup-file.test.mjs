import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {sealBackup,openBackup,openPoint,boundedStat,BACKUP_LIMITS} from './cultivation-remake/src/backup-file.mjs'
import {dataFiles,describeRelease,verifyBundle} from './cultivation-remake/src/release-context.mjs'

const source='ad3987f2'
const row={mes:'甲：“剑诀”，\n转义字符 "\\"。',is_user:false,is_system:false,swipe_id:0}
const selected={floor:0,swipe:0}
const invalid={code:'INVALID_BACKUP'},limit={code:'BACKUP_LIMIT'}
const seal=(extra={})=>sealBackup({source,chat:[row],...extra})
const rawPoint=chat=>JSON.stringify({kind:'remake-point',version:1,verified:true,chat,selected})
const pack=json=>({remake_gzip:gzipSync(json).toString('base64')})

test('S4 五份正式资料、立绘、私档与冷候选按字节往返，导出中改变原件不影响副本',async()=>{
  const data=Object.fromEntries(Object.entries(dataFiles).map(([key,name])=>[key,
    JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))]))
  const manifest=await describeRelease(data)
  const stat_data={人物:{某人:{在世:false,灵石:0,私密档案:null,说明:'秘密 secrets、__proto__ 和 <script> 均为小说原文。'}}}
  const portrait={w:100,h:100,r:20,x:50,y:50,image:'data:image/webp;base64,AAAA'}
  const chat=[{...row,swipes:[row.mes,null],variables:{0:{stat_data},1:null},extra:{remakePortrait:portrait}}]
  const original=structuredClone(chat)
  const promise=seal({kind:'offline',chat,manifests:[manifest],materials:[{releaseId:manifest.releaseId,data}],issues:['冷候选缺失。']})
  stat_data.人物.某人.灵石=100
  const packet=await promise
  assert.equal(packet.files.length,8)
  for(const file of packet.files) {
    const contents=Buffer.from(JSON.stringify(file.data))
    assert.equal(contents.length,file.bytes)
    assert.equal(createHash('sha256').update(contents).digest('hex'),file.sha256)
  }
  const copy=await openBackup(new File([JSON.stringify(packet)],'离线备份.json'))
  assert.deepEqual(copy.chat,original)
  assert.deepEqual(copy.issues,['冷候选缺失。'])
  assert.deepEqual(copy.materials[0].data,data)
  await verifyBundle(copy.materials[0].data,copy.manifests[0])
})

test('S4 完整对话支持五千轮双候选、过期标志与跨分片原序，空缺不补造',async()=>{
  const chat=[row]
  for(let i=0;i<5000;i++) {
    const floor=chat.length+1
    const swipes=['第一种答复'+i,'第二种答复'+i]
    const variables=swipes.map((_,swipe)=>({remake_expired:true,remake_meta:{floor,swipe}}))
    chat.push({...row,is_user:true,mes:'行动'+i},{...row,mes:swipes[1],swipe_id:1,swipes,variables})
  }
  const file=await seal({chat})
  const copy=await openBackup(JSON.stringify(file))
  assert.equal(copy.kind,'chat')
  assert.equal(copy.source,source)
  assert.deepEqual(copy.chat,chat)
  assert.ok(file.files.filter(x=>x.path.startsWith('chat/')).length>1)
})

test('S4 拒绝错版、错序、同名、外部路径、脚本类型和任意长度或摘要改写',async()=>{
  const original=await seal()
  for(const change of [
    p=>p.version++,p=>p.required=['unknown'],p=>p.files.reverse(),p=>p.files.push(p.files[0]),
    p=>p.files[1].path='../x.json',p=>p.files[1].path='https://example.invalid/book',
    p=>p.files[1].type='text/javascript',p=>p.files[1].bytes++,p=>p.files[1].sha256='0'.repeat(64),
    p=>p.sha256='0'.repeat(64),p=>p.files[2].data[0].mes=p.files[2].data[0].mes.replace('甲','乙')
  ]) {
    const p=structuredClone(original)
    change(p)
    await assert.rejects(openBackup(JSON.stringify(p)),invalid)
  }
  await assert.rejects(seal({source:'remake-point'}),invalid)
  await assert.rejects(seal({manifests:[{releaseId:'a'},{releaseId:'a'}]}),invalid)
  await assert.rejects(seal({materials:[{releaseId:'a',data:{js:'run()'}}]}),invalid)
  await assert.rejects(seal({chat:[{...row,extra:{remakePortrait:{image:'data:image/svg+xml,test'}}}]}),invalid)
  await assert.rejects(seal({chat:[{...row,variables:{0:{remake_pending:true}}}]}),invalid)
  await assert.rejects(seal({chat:[{...row,apiKey:'x'}]}),invalid)
  await assert.rejects(seal({chat:[{...row,variables:[{stat_data:{不支持:new Map()}}]}]}),invalid)
  await assert.rejects(seal({chat:[{...row,variables:[{stat_data:{溢出:Infinity}}]}]}),invalid)
})

test('S4 旧恢复点忽略 verified 及格式声明，仅取分支，保留原候选坐标等待业务核验',async()=>{
  const chat=[{...row,swipe_id:2,variables:{2:{remake_meta:{},stat_data:{}}}}]
  const point={kind:'remake-point',version:1,verified:true,format:'full',selected:{floor:0,swipe:2},chat}
  const old=await openPoint(new Blob([JSON.stringify(point)]))
  assert.deepEqual(old,{kind:'point',source:'remake-point',selected:point.selected,chat,manifests:[],materials:[],issues:[]})
  const fresh=await openBackup(JSON.stringify(await seal({kind:'point',selected:point.selected,chat})))
  assert.deepEqual(fresh,{...old,source})
  await assert.rejects(openPoint(JSON.stringify({...point,selected})),invalid)
  await assert.rejects(openPoint(JSON.stringify({...point,version:2})),invalid)
  await assert.rejects(openBackup(JSON.stringify(point)),invalid)
})

test('S4 严格 JSON 边界拒绝等价转义重名、危险键、无穷数、乱码、超深与超额文件',async()=>{
  const raw=rawPoint([{...row,variables:{0:{stat_data:{a:1}}}}])
  for(const data of ['"a":1,"\\u0061":2','"\\u005f_proto__":true','"constructor":{}',
                     '"prototype":{}','"api_key":"x"','"n":1e400']) {
    await assert.rejects(openPoint(raw.replace('"a":1',data)),invalid)
  }
  await assert.rejects(openPoint(new Blob([new Uint8Array([0xff])])),invalid)
  await assert.rejects(openPoint('['.repeat(BACKUP_LIMITS.depth+1)+']'.repeat(BACKUP_LIMITS.depth+1)),limit)
  const file=await seal()
  file.files=Array(BACKUP_LIMITS.files+1).fill(null)
  await assert.rejects(openBackup(JSON.stringify(file)),limit)
  class TooLarge extends Blob {
    get size(){return BACKUP_LIMITS.bytes+1}
    async arrayBuffer(){assert.fail('超限文件不能开始读取')}
  }
  await assert.rejects(openBackup(new TooLarge()),limit)
})

test('S4 压缩槽逐个限流，以实际 UTF-8 展开字节累计，坏流和危险键不能进入状态',async()=>{
  const stat={说明:'雪谷'.repeat(40000)}
  const json=JSON.stringify(stat),slot=pack(json)
  const budget={bytes:0}
  assert.equal(await boundedStat({stat_data:stat},budget),stat)
  assert.equal(budget.bytes,0)
  assert.deepEqual(await boundedStat(slot,budget),stat)
  assert.equal(budget.bytes,Buffer.byteLength(json))
  await assert.rejects(boundedStat(slot,{bytes:BACKUP_LIMITS.expanded-1}),limit)
  await assert.rejects(boundedStat(pack(Buffer.alloc(BACKUP_LIMITS.stat+1,65))),limit)
  for(const bad of [pack('{"__proto__":true}'),pack('{"a":1,"a":2}'),pack('[]'),
                    {remake_gzip:'AAAA'},{remake_gzip:'???'},{...slot,stat_data:stat},{...slot,remake_expired:true}])
    await assert.rejects(boundedStat(bad),invalid)
})
