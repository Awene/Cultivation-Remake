import { 创建样本 } from './profile/model.mjs'
import { 重算体质 } from './physique.mjs'
import { 体质库 } from './talent.mjs'

// 方案 C、D 共用同一场雪谷战斗。主角有固定的初始体质，后续以候选存档为准。
export function 雪谷样本(hanPreset) {
  const shenSample = 创建样本({
    姓名: '沈青舟', L: 4.0, 天资: '天骄', 同阶实力: '强大', 五行倾向: '水', 元阳: true,
    战斗倾向: ['御物', '咒法'], 生平: ['名门弟子'], 关键词: ['寒霜', '穿透']
  }, 409).数据
  const enemySample = 创建样本({
    姓名: '厉无常', L: 4.2, 天资: '精英', 同阶实力: '强大', 五行倾向: '火', 元阳: true,
    战斗倾向: ['御物', '咒法'], 生平: ['身经百战', '机关师'], 关键词: ['灼烧']
  }, 217).数据

  const preset=体质库.道体.find(t=>t.名称==='荒古圣体')
  shenSample.人物.体质={品阶:'道体',...structuredClone(preset),元阴:null,元阳:true}
  const han=structuredClone(hanPreset.人物)
  for (const p of [shenSample.人物,han]) 重算体质(p.体质,p.修炼进度.大境界)
  return {shenSample,enemySample,han}
}
