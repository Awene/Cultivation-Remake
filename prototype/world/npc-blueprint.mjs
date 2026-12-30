// 离线编目和人物书校验共用。元阴、元阳各自取值，null（不具备）与未写不同。
export function resolveBlueprintArgs(row, character) {
  const local = row.args
  const book = character?.preset.blueprintArgs
  const key = (character?.homeNodeId ?? '') + '/' + row.name
  if (local?.姓名 !== row.name || (character && book?.姓名 !== row.name))
    throw Error('蓝图姓名不一致 ' + key)

  const { 性别, ...args } = book ?? local
  const gender = character?.gender ?? 性别
  const field = gender === '女' ? '元阴' : gender === '男' ? '元阳' : undefined
  const initial = character?.initialPurity
  if (initial !== undefined) {
    if (!field || typeof initial !== 'boolean') throw Error('initialPurity 须指定性别并填写布尔值 ' + key)
    if (args[field] !== undefined && args[field] !== initial)
      throw Error('人物书 initialPurity 与 blueprintArgs.' + field + ' 冲突 ' + key)
    args[field] = initial
  }
  for (const k of ['元阴', '元阳']) {
    if (args[k] === undefined && local[k] !== undefined) args[k] = local[k]
    if (args[k] !== undefined && args[k] !== null && typeof args[k] !== 'boolean')
      throw Error(k + ' 仅接受布尔值、null 或省略 ' + key)
  }
  // 两处都没指定时沿用原有衣款规则。没有性别的地点蓝图留给生成器抽取。
  if (field && args.元阴 === undefined && args.元阳 === undefined) args[field] = true
  return args
}
