// node extension/art/山河人物志/检查制造.mjs [导出预览.mjs --craft 的输出目录]
// 只打开本机临时浏览器，使用试阅数据，不连接酒馆，不发送草稿。
import assert from 'node:assert/strict'
import {分析生产} from '../../../prototype/crafting/production.mjs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from '../../../map/node_modules/playwright-core/index.mjs'

const url=process.argv[2]?pathToFileURL(join(process.argv[2],'本格修仙·制造试阅.html')).href:
  new URL('./index.html#demo=1&world=制造',import.meta.url).href
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:682,height:621},reducedMotion:'reduce',locale:'zh-CN'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6000)
  await page.goto(url)
  const el=s=>page.locator(s)
  const key=k=>el('[data-key="'+k+'"]')
  const action=k=>key('forge:'+k)
  const doWork=async(...steps)=>{for(const s of steps)await action(s).click()}
  const qty=el('#craftQty'),make=action('make'),draft=el('#trialInput'),search=el('#craftSearch')
  const simulate=action('simulate'),report=el('.craftReport')
  // 只读试算不碰草稿和人物。返回后仍可改动原单并重新试算。
  async function preview(re,inspect=false){
    const text=await draft.inputValue(),actor=await bag()
    assert.deepEqual(await el('.craftActions button').allTextContents(),['结果模拟','确认'])
    await simulate.press('Enter')
    assert.equal(await heading.innerText(),'结果模拟')
    assert.match(await report.innerText(),re)
    if(inspect){
      await el('.pr-item').last().click()
      const box=el('.pr-dialog[open]')
      await box.waitFor()
      assert.doesNotMatch(await box.innerText(),/NaN|undefined|\[object Object\]|function describe/)
      if(typeof inspect==='function')await inspect(box)
      else if(inspect instanceof RegExp)assert.match(await box.innerText(),inspect)
      await page.keyboard.press('Escape')
      await el('.pr-dialog').waitFor({state:'detached'})
      assert.equal(await report.count(),1)
    }
    await page.keyboard.press('Escape')
    assert.ok(await simulate.evaluate(b=>b===document.activeElement))
    assert.equal(await draft.inputValue(),text)
    assert.equal(await bag(),actor)
  }
  const note=el('#stockNote'),heading=el('.workshop header h3')
  const bag=()=>page.evaluate(()=>JSON.stringify(register.current('su').data))
  const words=s=>el('.forgeWords').getByRole('button',{name:s,exact:true})
  const art=sel=>el(sel).first().evaluate(e=>[e.dataset.form,e.dataset.element,e.dataset.grade])
  await action('method.0').waitFor()
  const initial=await bag()
  assert.equal(await el('.craftPath').count(),3)
  // 大幅图内嵌为 data URL 后仍须能在实际使用的背景属性中解码。
  await page.evaluate(async()=>{
    for(const e of document.querySelectorAll('.craftPath .craftArt')){
      for(const layer of e.dataset.art==='material'?['::before','::after']:['::before']){
        const bg=getComputedStyle(e,layer).backgroundImage
        if(!bg.startsWith('url('))throw Error(e.dataset.art+layer+' 缺少底图')
        const img=new Image()
        img.src=bg.slice(5,-2)
        await img.decode()
      }
    }
  })
  await action('method.0').press('Enter')
  assert.equal(await heading.innerText(),'自由炼制')
  assert.equal(await el('.craftPlay,.craftScene canvas').count(),0)
  assert.equal(await el('.craftSlot img[data-empty]').count(),5)
  assert.ok(await make.isDisabled())
  assert.ok(await simulate.isDisabled())
  // 用真实五味投料核对傀儡技能，不以现有同名成员或名册的当前选择代替。
  await doWork('form','type.10','confirm','slot.0','pick.0','slot.1','pick.1','slot.2','pick.3','slot.3','pick.5','slot.4','pick.7')
  await preview(/穿霄.*飞梭燎原印/s,async box=>{
    const content=box.locator('.pr-content')
    assert.match(await content.innerText(),/傀儡.*机关隼.*每具结构\s*1,322.*每具灵气\s*1,622.*飞梭燎原印.*伤害\s*62.*灵穿\s*6.*灵气消耗\s*200.*命中后施加 62 层「灼烧」/s)
    assert.equal(await box.locator('.pr-switch').count(),6)
    assert.equal(await box.locator('[data-key]').count(),0)
    await page.setViewportSize({width:320,height:740})
    await box.locator('.pr-switch').first().click()
    assert.match(await content.innerText(),/沉岳狼毫.*五行精华.*1,250/s)
    await box.locator('.pr-switch').last().press('Enter')
    assert.equal(await content.locator('.allyChart,.forgeSkill').count(),2)
    assert.equal(await content.evaluate(e=>e.scrollTop),0)
    assert.ok(await box.evaluate(d=>[d,...d.querySelectorAll('.pr-sheet,.pr-content,.pr-switches,.forgeSkill,.forgeFacts')].every(x=>x.scrollWidth<=x.clientWidth+1)))
    await page.setViewportSize({width:682,height:621})
  })
  // 生产不产出灵兽。以当前随行样本单独验证同一个只读渲染器。
  const beast=await page.evaluate(()=>{
    const d=document.createElement('dialog'),content=document.createElement('div')
    d.append(content)
    craftInspect.show(content,{item:escortCatalog[1],label:'随行',quantity:1},{})
    return [content.querySelectorAll('.allyChart').length,content.querySelectorAll('.forgeSkill').length,content.textContent]
  })
  assert.equal(beast[0],3)
  assert.ok(beast[1]>0)
  assert.match(beast[2],/灵兽.*五维.*气血.*灵气.*修为.*寿元/s)
  await doWork('reset')
  // 三个筛选相互独立，翻页不改变选料索引，搜索可与筛选叠加。
  await doWork('slot.0')
  const filter=name=>el('.craftFilters select[name='+name+']')
  assert.equal(await el('.craftSearch .craftLookup').count(),1)
  const firstPage=await el('.craftIndex button').count()
  assert.ok(firstPage>=8&&firstPage<15)
  await doWork('next')
  assert.equal(await el('.craftPager span').innerText(),'2 / 2')
  assert.equal(await el('.craftIndex button').count(),15-firstPage)
  await filter('element').selectOption('水')
  assert.ok(await el('.craftPager').isHidden())
  await filter('realm').selectOption('金丹')
  await filter('quality').selectOption('玄')
  assert.equal(await el('.craftIndex button').count(),3)
  await search.fill('桐木')
  assert.equal(await el('.craftIndex button').count(),1)
  await el('.craftIndex button').press('Enter')
  assert.match(await action('slot.0').innerText(),/听潮桐木/)
  await doWork('reset','slot.0','pick.0','slot.1','pick.1')
  assert.match(await note.innerText(),/土克水.*难度提高/s)
  assert.doesNotMatch(await note.innerText(),/材料齐备|最多/)
  await doWork('reset')
  // 包括混合精华、同气、相克、正逆相生、三味以上首尾相接及调序。
  const samples=await page.evaluate(()=>{
    const bag=register.current('su').data.bag.filter(x=>x[0]==='素材')
    const cases=[[0],[0,1],[5,6],[7,1],[7,6],[5,6,12,13,1],[5,1,13,12,6],[2,3,4],[7,4,2],[0,6,12,2]]
    return cases.map(order=>{
      const rows=order.map(i=>({name:bag[i][1],item:bag[i]}))
      const raw=rows.map(({name,item})=>({
        物品ID:name,大境界:craftPlan.level(item).realm,品质:craftPlan.level(item).quality,
        五行精华:{金:0,木:0,水:0,火:0,土:0,...item[6].五行精华}
      }))
      return [raw,craftPlan.harmony(rows).score]
    })
  })
  for(const [素材,score] of samples){
    const model=分析生产({人物L:4,熟练度:100000,技艺:'炼丹',素材})
    assert.ok(Math.abs(model.共鸣-score)<1e-9,'共鸣计算不一致')
  }
  const prepare=await page.evaluate(()=>{
    const p={bag:[['素材','兰',4],['素材','兰',5],['丹药','兰',12],['素材','露',6]]}
    const plan=study.supplies(p,{materials:['兰','露','兰']})
    return [plan.limit,...plan.rows.map(r=>[r.held,r.each])]
  })
  assert.deepEqual(prepare,[4,[9,2],[6,1]])

  await doWork('book')
  await search.fill('未学残方')
  assert.equal(await el('.craftIndex button').count(),0)
  await search.fill('')
  await el('.craftSearch input[type=checkbox]').check()
  assert.equal(await el('.craftIndex button').count(),4)
  await search.fill('听潮桐木')
  await el('.craftIndex button').press('Enter')
  assert.match(await action('product').innerText(),/龙鳞纹道袍/)
  assert.equal((await art('.forgeLink img'))[0],'robe')
  await doWork('book','pick.3')
  assert.ok(await make.isDisabled())
  assert.equal(await el('.craftSlot.short').count(),3)
  await doWork('book','pick.0')
  assert.match(await note.innerText(),/木生火.*难度降低/s)
  assert.match(await action('max').getAttribute('title'),/6 份/)
  for(const value of ['','0','-1','2.3','10000','7']){
    await qty.fill(value)
    assert.ok(await make.isDisabled(),value)
    assert.ok(await simulate.isDisabled(),value)
  }
  assert.match(await note.innerText(),/南明灵露缺 1/)
  await doWork('max')
  assert.equal(await qty.inputValue(),'6')
  await key('night').click()
  assert.equal(await qty.inputValue(),'6')
  await doWork('product')
  assert.match(await el('.craftInfo').innerText(),/金纹/)
  await page.keyboard.press('Escape')
  assert.ok(await action('product').evaluate(b=>b===document.activeElement))
  await page.evaluate(()=>{document.querySelector('#trialInput').value='我先调息。'})
  await preview(/按方炼制.*玉露还元丹\s*×6.*依方/s,true)
  assert.equal(await qty.inputValue(),'6')
  await doWork('make','make','down','make')
  const line='我按已学的《玉露还元丹方》制作 5 份玉露还元丹。'
  assert.equal(await draft.inputValue(),'我先调息。\n'+line)
  await draft.fill('手改。'+line)
  await qty.fill('3')
  await doWork('make')
  const written='手改。'+line+'\n'+line.replace('5','3')
  assert.equal(await draft.inputValue(),written)

  // 按方改词条，取消不会丢失原方。确认后投料顺序和份数保留。
  await doWork('words')
  await search.fill('回血')
  await words('恢复气血').click()
  await page.keyboard.press('Escape')
  assert.equal(await heading.innerText(),'按方炼制')
  await doWork('words')
  await words('修为丹').click()
  await words('恢复气血').click()
  await doWork('confirm')
  await preview(/自由炼制.*×3.*恢复气血 [\d,]+.*指定词条/s,true)
  await doWork('make')
  assert.equal(await heading.innerText(),'自由炼制')
  assert.equal(await draft.inputValue(),written+'\n我以「青帝兰」为主材，依次加入辅材「南明灵露」，自由炼制 3 份丹药，指定词条「恢复气血」。')
  await doWork('book','pick.0','slot.1')
  assert.ok(await action('pick.5').isDisabled())
  await doWork('pick.7')
  assert.equal(await heading.innerText(),'自由炼制')
  await doWork('slot.1','promote')
  assert.match(await action('slot.0').innerText(),/沧浪洞泉/)
  await doWork('slot.0','remove')
  assert.match(await action('slot.0').innerText(),/青帝兰/)
  // 正式装备目录、动作、两档词条容量和试算共用同一份选择。
  await doWork('reset','form')
  const findShape=el('[name=findShape]')
  assert.equal(await el('.tailor .craftChoose:first-of-type button').count(),10)
  assert.equal(await page.evaluate(()=>craftCatalog.shapes.length),208)
  await doWork('part.4','later')
  assert.equal(await el('.craftPager span').innerText(),'2 / 2')
  await doWork('prior')
  await findShape.fill('高跟鞋')
  await el('.craftChoose button').press('Enter')
  assert.equal(await el('[name=slot]').inputValue(),'足部')
  await doWork('confirm','words')
  await search.fill('穿透')
  assert.equal(await words('穿透').count(),0)
  await doWork('enable','heel')
  assert.match(await action('types').innerText(),/刀剑/)
  await doWork('types','typeSet.2')
  assert.equal(await el('.typeTiles button').count(),4)
  await el('[name=subtypeName]').fill('不应保存')
  await page.keyboard.press('Escape')
  assert.doesNotMatch(await action('types').innerText(),/不应保存/)
  await doWork('types')
  assert.equal(await el('.typeTiles button').count(),23)
  await el('[name=findType]').fill('长剑')
  assert.equal(await el('.typeTiles button').count(),1)
  await el('.typeTiles button').press('Enter')
  await el('[name=subtypeName]').fill('踏刃')
  await doWork('useType')
  assert.match(await action('types').innerText(),/踏刃/)
  await el('[name=name]').fill('踏雪穿云')
  await doWork('patterns','custom')
  await el('[name=appearance]').fill('试写')
  await doWork('cancelLook')
  assert.ok(await findShape.isVisible())
  await doWork('custom')
  assert.equal(await el('[name=appearance]').inputValue(),'')
  await el('[name=appearance]').fill('青缎鞋面，鞋跟藏刃。')
  await doWork('useLook')
  assert.match(await action('patterns').innerText(),/高跟鞋/)
  assert.equal(await el('[name=description]').inputValue(),'青缎鞋面，鞋跟藏刃。')
  await el('[name=bias]').selectOption('进攻')
  await doWork('confirm')
  await words('穿透').click()
  await search.fill('暴击倍率')
  await words('暴击倍率').click()
  await doWork('confirm','slot.0')
  await search.fill('玄铁精')
  await el('.craftIndex button').click()
  await preview(/金丹 · 地品.*穿透/s,async box=>{
    assert.match(await box.innerText(),/踏雪穿云.*足部.*踏刃.*刀剑.*近身.*以鞋跟踢刺.*无视目标.*暴击倍率.*青缎鞋面/s)
    assert.equal(await box.locator('.pr-sheet-head img').first().getAttribute('data-form'),'heel')
  })
  await doWork('make')
  assert.match(await draft.inputValue(),/刀剑（足部）类装备.*踏刃.*高跟鞋.*踏雪穿云.*鞋跟藏刃.*倾向进攻.*近身动作「以鞋跟踢刺」.*穿透.*暴击倍率/s)
  await doWork('form','motion.御物')
  await el('[name=御物]').fill('御刃飞旋')
  await doWork('confirm')
  await preview(/踏雪穿云/,/以鞋跟踢刺.*御刃飞旋/s)
  await doWork('form','motion.off','confirm')
  assert.ok(await make.isDisabled())
  assert.match(await note.innerText(),/穿透.*不适用/)
  await doWork('words')
  assert.ok(await action('confirm').isDisabled())
  await doWork('unpick','confirm','form','patterns','target','heel','confirm','words','advanced')
  await el('[name=debt]').selectOption('降低遁速')
  assert.equal(await el('.craftCount b').innerText(),'0/3')
  await search.fill('穿透')
  await words('穿透').click()
  await el('[name=condition]').selectOption('低血')
  assert.ok(await action('confirm').isDisabled())
  await search.fill('增伤')
  await words('增伤').click()
  await doWork('confirm')
  await preview(/踏雪穿云/,/低血|气血低于|气血不足|气血少于|气血不高于/)
  await doWork('form','target')
  await findShape.fill('护甲')
  await el('.craftChoose button').filter({hasText:'重甲'}).first().click()
  assert.equal(await el('[name=slot]').inputValue(),'上装')
  assert.equal(await el('[name=name]').inputValue(),'')
  await el('[name=slot]').selectOption('饰品')
  assert.equal(await action('motion.近身').count(),0)
  await doWork('target')
  await findShape.fill('银线织成的流云披帛')
  await doWork('custom','useLook')
  assert.equal(await el('[name=description]').inputValue(),'银线织成的流云披帛')
  await doWork('confirm','reset')
  // 所有可选形式均应有适用的词条。更换主材后重新按品质限制指定数量。
  assert.deepEqual(await page.evaluate(()=>{
    const p=register.current('su').data
    const d=craftPlan.create('炼制')
    d.materials=['青帝兰']
    for(const form of craftCatalog.forms){
      d.form=form
      const {list}=craftPlan.options(p,d)
      if(!list.length||list.some(t=>!t.name||!t.help||t.help===t.name))throw Error(form+'缺少词条或说明')
    }
    d.form='装备'
    d.words=['增伤','冻结']
    const two=craftPlan.options(p,d).max
    d.materials=['沉岳狼毫']
    return [two,craftPlan.options(p,d).max,craftPlan.plan(p,d).command]
  }),[2,1,''])
  await doWork('reset','slot.0','pick.5','slot.1','pick.6','form','part.7','autoShape')
  await doWork('types','typeSet.2')
  await el('.typeTiles button').filter({hasText:'法衣'}).click()
  await doWork('useType')
  await el('[name=slot]').selectOption('袜装')
  await doWork('confirm','words')
  assert.equal(await words('修炼速度').count(),0)
  await words('双修速度').click()
  await doWork('confirm','make')
  assert.match(await draft.inputValue(),/法衣（袜装）类装备，指定词条「双修速度」。$/)
  await doWork('form','target','type.8','confirm','words')
  assert.equal(await words('增伤').count(),0)
  await words('增产').click()
  await words('调和').click()
  assert.equal(await el('.craftCount b').innerText(),'2/2')
  assert.deepEqual(await el('.craftDefinition strong').allTextContents(),['增产','调和'])
  assert.match(await el('#craftSelection').innerText(),/每炉.*五行相克/s)
  assert.equal(await el('.craftSearch select').count(),0)
  assert.ok(await el('.craftDefinition').first().evaluate(e=>getComputedStyle(e.firstChild).color!==getComputedStyle(e.lastChild).color))
  await search.fill('每炉')
  assert.equal(await el('.forgeWords button').count(),1)
  assert.equal(await el('.craftDefinition').count(),2)
  await search.fill('')
  await doWork('unpick')
  assert.equal(await el('.craftDefinition').count(),0)
  await words('精工').click()
  await doWork('confirm')
  await preview(/炼丹 · 精工/,/生产特长.*同境辅助.*精工.*提高工艺上限/s)
  await doWork('home','method.1','slot.0','pick.2','element.金')
  await el('.craftField input').fill('单独')
  await preview(/月白兰.*单独.*五行精华未变/s)
  await doWork('element.水')
  await preview(/1,500 → 900.*0 → 600/s,/单独.*五行精华.*900.*600/s)
  await doWork('reset','slot.0','pick.5','element.木')
  assert.match(await note.innerText(),/已是纯木/)
  await doWork('element.火')
  await el('.craftField input').fill('青帝兰精')
  await preview(/青帝兰精.*向火行提纯/s)
  await doWork('make')
  assert.match(await draft.inputValue(),/一份「青帝兰」加工成「青帝兰精」，向火行提纯。$/)

  await doWork('home','method.2')
  assert.ok(await action('ops').isDisabled())
  await doWork('equipment','pick.1','ops')
  assert.ok(await action('op.6').isDisabled())
  await doWork('back','equipment','pick.0','slot.0','pick.2','ops','op.1','op.6','confirm')
  await preview(/朱明双剑.*黄品.*完整度 97.*朱明双剑.*玄品.*完整度 100.*升品、修复/s,async box=>{
    assert.match(await box.innerText(),/改铸后.*武器.*刀剑.*100%.*近身.*御物.*38.65%/s)
    assert.equal(await box.locator('.gearRadar').count(),1)
    await box.locator('.pr-switch').first().click()
    assert.match(await box.innerText(),/原装备.*97%.*34.42%/s)
  })
  await doWork('reset','equipment','pick.0','slot.0','pick.2','ops','op.5','reshape','types')
  assert.equal(await action('originalType').getAttribute('aria-pressed'),'true')
  await el('[name=subtypeName]').fill('子母刃')
  await doWork('useType','patterns','custom')
  await el('[name=appearance]').fill('青玉雕鞘。')
  await page.keyboard.press('Escape')
  await doWork('target')
  assert.equal(await el('[name=description]').inputValue(),'')
  await doWork('patterns','custom')
  await el('[name=appearance]').fill('密刻两道纹。')
  await doWork('useLook','confirm','confirm')
  await preview(/朱明双剑/,/子母刃.*刀剑.*近身.*御物.*密刻两道纹/s)
  await doWork('reset','equipment','pick.0','slot.0','pick.0','ops','op.0','op.1','op.3','op.5','op.6')
  await el('.craftField input[name=name]').fill('凝霜双剑')
  await doWork('confirm')
  assert.match(await note.innerText(),/升阶需要/)
  await doWork('slot.0','pick.5')
  assert.match(await note.innerText(),/重铸须指定/)
  await doWork('words')
  await words('隐匿判定').click()
  assert.ok(await words('潜行判定').isDisabled())
  await doWork('unpick')
  await words('增伤').click()
  await words('冻结').click()
  assert.ok(await words('穿透').isDisabled())
  await doWork('confirm','make')
  assert.match(await draft.inputValue(),/朱明双剑.*升至元婴、升至地品、重铸、改形、修复.*「增伤」、「冻结」替换原词条和代价.*凝霜双剑」。$/)
  await preview(/改铸能力不足，还差 \d+ 分/)
  const before=await draft.inputValue()
  await doWork('home','method.1')
  assert.equal(await el('.craftField input').inputValue(),'青帝兰精')
  await doWork('home','method.0')
  assert.match(await action('words').innerText(),/精工/)
  await key('night').click()

  // 包括最窄和最矮的窗口。卷内只有长列表或详情可以纵滚。
  const pictures=new Set()
  for(const [width,height] of [[320,740],[390,844],[545,650],[682,621],[940,800],[960,650]]){
    await page.setViewportSize({width,height})
    const issues=await page.evaluate(()=>{
      const issues=[],p=register.current('su').data
      const check=label=>{
        const selector='.region,.workshop,.craftPath,.craftBody,.craftFields,.craftLoad,.craftSlot,.craftElements,.craftOrder'
        for(const e of document.querySelectorAll(selector)){
          if(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)issues.push([label,e.className,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])
        }
        const f=document.querySelector('.craftFields'),i=document.querySelector('.craftIntent')
        if(f&&f.offsetHeight>i.offsetHeight+1)issues.push([label,'fields',f.offsetHeight,i.offsetHeight])
      }
      const act=craftDesk.activate
      act('home')
      check('首页')
      for(let i=1;i<=2;i++){
        act('method.'+i)
        check(view.work)
        act('home')
      }
      act('method.0')
      for(const [i,r] of p.recipes.entries()){
        act('book')
        act('pick.'+i)
        check(r.name)
        if(!document.querySelector('.craftSim').disabled){
          act('simulate')
          check('模拟'+r.name)
          const e=document.querySelector('.craftReport')
          if(!e.querySelector('.pr-flow')||e.scrollWidth>e.clientWidth+1)issues.push(['试算',r.name,e.innerText])
          act('back')
        }
        document.querySelector('#craftQty').value=9999
        document.querySelector('#craftQty').dispatchEvent(new Event('input',{bubbles:true}))
        check(r.name+' 9999')
      }
      return issues
    })
    assert.deepEqual(issues,[],width+'x'+height+' '+JSON.stringify(issues))
  }
  await page.emulateMedia({reducedMotion:'no-preference'})
  for(const i of [0,4,5,6]){
    await doWork('book','pick.'+i)
    assert.equal(await el('.craftPlay,.craftScene canvas').count(),0)
    pictures.add(await page.evaluate(async()=>{
      const bg=getComputedStyle(document.querySelector('.craftScene .craftArt'),'::before').backgroundImage
      const img=new Image()
      img.src=bg.slice(5,-2)
      await img.decode()
      return document.querySelector('.craftScene .craftArt').dataset.art
    }))
  }
  assert.equal(pictures.size,4)
  assert.equal(await draft.inputValue(),before)
  assert.equal(await bag(),initial)

  // 只在临时浏览器中试画，检查列表和主材格共享五行、品质与专属图。
  await page.evaluate(()=>{
    const p=register.current('su').data
    p.bag.find(x=>x[1]==='青帝兰')[1]='试阅松子'
    p.recipes=structuredClone(p.recipes)
    p.recipes[0].materials[0]='试阅松子'
  })
  await doWork('book','pick.0')
  const mat='.craftSlot img'
  assert.deepEqual((await art(mat)).slice(1),['木','地'])
  assert.notEqual((await art(mat))[0],'sprout')
  await page.evaluate(()=>RemakeIcons.register('物品','试阅松子','sprout'))
  assert.deepEqual(await art(mat),['sprout','木','地'])
  await doWork('slot.0')
  assert.deepEqual(await art('.forgeCurrent img'),['sprout','木','地'])
  assert.deepEqual(await art('[data-key="forge:pick.5"] img'),['sprout','木','地'])
  await doWork('back')
  for(const scene of ['old','fight']){
    const blocked=await page.evaluate(scene=>{
      const {bag,recipes}=register.current('su').data
      Object.assign(view,{scene,local:scene==='old',demo:false,world:'制造',work:'炼制',craft:'炼丹'})
      const p=register.current('su').data
      Object.assign(p,structuredClone({bag,recipes}))
      draw()
      return [craftPlan.plan(p,craftPlan.load(p.recipes[0])).command,study.recipeCommand(p,0,document)]
    },scene)
    assert.deepEqual(blocked,['',''])
    assert.equal(await make.count(),0)
    assert.equal(await simulate.count(),0)
  }
  await key('scene:walk').click()
  await key('world:制造').click()
  await doWork('method.0','book')
  assert.equal(await el('.craftNone').count(),1)
  await doWork('back','home')
  await key('craftDemo').click()
  assert.equal(await el('.craftPath').count(),3)
  assert.deepEqual(errors,[])
  console.log('制造试阅通过　自由与按方、素材加工、装备改铸、词条、六种窗口、日夜、草稿、只读、四景、换图、词条释义、筛选分页、五行共鸣、四种结果模拟与分类详览')
}finally{await browser.close()}
