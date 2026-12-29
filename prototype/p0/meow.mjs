import { existsSync, readFileSync } from 'node:fs';

export const meowSource = ['reference','参考预设']
  .map(dir => new URL('../../'+dir+'/Normal/Meowssiah-2.1.9-3.json', import.meta.url)).find(url=>existsSync(url));
export const presetName = 'Meowssiah-2.1.9-3-P0';
export function prepareMeow() {
  if (!meowSource) throw Error('未找到 Meowssiah 参考预设');
  const preset = JSON.parse(readFileSync(meowSource, 'utf8').replace(/^\uFEFF/, ''));
  const keep = new Set(['😸情绪别太激烈', '😸活人感加强', '📝文风（选一）丨s喵特调一', '⚙️防全知（带思维链）']);
  const prompts = new Map(preset.prompts.map(p => [p.identifier, p]));
  const found = new Set();
  for (const group of preset.prompt_order) {
    if (group.character_id !== 100001) continue;
    for (const item of group.order) {
      const p = prompts.get(item.identifier);
      if (p?.marker || p?.identifier === 'main') continue;
      item.enabled = keep.has(p?.name);
      if (item.enabled) {
        found.add(p.name);
        p.content = p.content.replace(/<<<\|catgodml\|[^\n]*?>>>/g, '').trim();
      }
    }
  }
  if (found.size !== keep.size) throw new Error('Meowssiah 版本或条目名称已变动');
  // Do not run third-party scripts or add protocol-specific output processors.
  delete preset.extensions;
  preset.function_calling = false;
  preset.stream_openai = true;
  preset.openai_max_tokens = 4096;
  preset.reasoning_effort = 'low';
  return preset;
}

export function checkMeow(messages) {
  const text = JSON.stringify(messages);
  if (!text.includes('场景描写指南') || !text.includes('避免角色拥有上帝视野') ||
    /catgodml|soliumbra_reply|think_nya|<summary>|<options>|workspace_write_file|resolve_action|run_tool_replacement/.test(text))
    throw new Error('Meowssiah 文风缺失或带入了原工具与格式');
}
