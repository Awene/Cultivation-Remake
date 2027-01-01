// 生成请求可以省略，生成后两个值都写进体质。
export function 生成元阴元阳({ 元阴, 元阳 }, 随机 = Math.random) {
  for (const x of [元阴, 元阳]) {
    if (x !== undefined && x !== null && typeof x !== 'boolean') throw new TypeError('元阴、元阳仅接受 true、false、null 或省略');
  }
  if (元阴 === undefined && 元阳 === undefined) {
    return 随机() < 0.5 ? { 元阴: true, 元阳: null } : { 元阴: null, 元阳: true };
  }
  return {
    元阴: 元阴 === undefined ? (元阳 === null ? true : null) : 元阴,
    元阳: 元阳 === undefined ? (元阴 === null ? true : null) : 元阳,
  };
}

// 仅选择初始衣款，不作为人物属性、穿戴限制或装备词条。
export function 款式范围(体质 = {}, 生平 = []) {
  if (生平.includes('男扮女装')) return '女款';
  if (生平.includes('女扮男装')) return '男款';
  const 阴 = 体质.元阴 != null, 阳 = 体质.元阳 != null;
  if (阴 && 阳) return '不限';
  if (阴) return '女款';
  if (阳) return '男款';
  return '通用';
}
