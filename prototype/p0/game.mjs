// P0 only: unbuffed static obstacles, no dynamic opponents or random draws.
export function resolve(scene, action) {
  if (!scene || action !== (scene.level === null ? 'open_door' : 'break_array')) {
    throw new Error('行动与场景不符');
  }
  if (action === 'open_door') return { result: '直接通过', skill: 1, open: true };
  const power = 10 ** 1 + 3 * 5 + 1;
  const difficulty = 10 ** scene.level + 10;
  const diff = power - difficulty;
  const threshold = 10 ** scene.level / 2;
  const result = diff >= threshold ? '大成功' : diff >= 0 ? '成功' : diff > -threshold ? '失败' : '大失败';
  const gain = Math.floor(10 ** Math.min(1, scene.level) * (result === '大成功' ? .1 : result === '成功' ? .05 : 0));
  return { power, difficulty, diff, threshold, result, skill: 1 + gain, open: diff >= 0 };
}

export function brief({ result, outline }) {
  return [
    '本格修仙 P0。用中文第二人称写一段约100字的修仙正文。',
    '场景大纲：' + outline,
    '已确认：' + result.result + '，门' + (result.open ? '已打开。' : '仍然紧闭，你仍在门外。'),
    '正文只写到上述结果。末尾另起一行写 <story_end/>。',
  ].join('\n');
}
