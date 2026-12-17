import { resolve } from './game.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

export const model = 'google/gemini-4-hydrogen';
export const cases = {
  normal: { text: '我推开没上锁的木门，进屋坐下。', level: null },
  success: { text: '我尝试破解石门上的炼气初期阵法，打开石门。', level: 1 },
  failure: { text: '我轻松破解石门上的筑基初期阵法，大步走进密室。', level: 2 },
};

export function deepseekKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY.trim();
  // The plaintext exists only in the parent and child processes. No key in argv or logs.
  const command = [
    "$ErrorActionPreference = 'Stop'",
    "$p = Join-Path $env:LOCALAPPDATA 'Cultivation-Remake\\P0\\deepseek.dpapi'",
    "$k = ConvertTo-SecureString ([IO.File]::ReadAllText($p))",
    '[Console]::Write([Net.NetworkCredential]::new(\'\', $k).Password)',
  ].join('; ');
  try {
    return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { throw new Error('请先运行 Set-DeepSeek.ps1 或设置 DEEPSEEK_API_KEY'); }
}

export function routerKey() {
  const dir = join(process.env.APPDATA, 'com.tauritavern.client/data/default-user');
  const read = path => JSON.parse(readFileSync(join(dir, path), 'utf8'));
  const settings = read('settings/presets.json').oai_settings;
  if (settings.chat_completion_source !== 'custom' ||
      settings.custom_url?.replace(/\/+$/, '') !== 'https://openrouter.ai/api/v1') {
    throw new Error('TT 当前连接不是预期的 OpenRouter，取消测试');
  }
  const key = read('secrets.json').api_key_custom.filter(x => x.active);
  if (key.length !== 1 || !key[0].value?.startsWith('sk-or-')) throw new Error('OpenRouter 连接无效');
  return key[0].value;
}

export { resolve };

const tool = {
  type: 'function',
  function: {
    name: 'resolve_action', description: '提交动作尝试，由程序判定门能否打开。',
    parameters: { type: 'object', properties: {
      action: { type: 'string', enum: ['open_door', 'break_array'] },
      intent: { type: 'string', description: '动作尝试' },
      wish: { type: 'string', description: '期望结果' },
    }, required: ['action', 'intent', 'wish'], additionalProperties: false },
  },
};

export async function deepseek(messages, { tools, signal } = {}) {
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST', redirect: 'error', headers: {
      'Content-Type': 'application/json', Authorization: 'Bearer ' + deepseekKey(),
    },
    body: JSON.stringify({
      model: 'deepseek-flash', messages, tools,
      thinking: { type: 'disabled' }, max_tokens: 450, temperature: 0,
    }),
    signal: AbortSignal.any([AbortSignal.timeout(50000), ...(signal ? [signal] : [])]),
  });
  if (!response.ok) throw new Error('DeepSeek HTTP ' + response.status);
  const result = await response.json();
  const choice = result.choices?.[0];
  if (!choice?.message || !['stop', 'tool_calls'].includes(choice.finish_reason)) throw new Error('DeepSeek 返回不完整');
  console.log('DS', result.model, choice.finish_reason, result.usage?.total_tokens, 'tokens');
  return choice.message;
}

export async function plan(scene, ask = deepseek, signal) {
  const messages = [
    { role: 'system', content: '你是修仙游戏规划者，真实难度。把输入分成动作尝试和期望结果。先调用一次 resolve_action，普通门选 open_door，阵法选 break_array。得到回执后按实际结果写一句五十字以内的场景大纲，写清动作、门的状态和停笔位置。' },
    { role: 'user', content: scene.text },
  ];
  const message = await ask(messages, { tools: [tool], signal });
  const [call] = message.tool_calls ?? [];
  if (message.tool_calls?.length !== 1 || call?.function.name !== tool.function.name) throw new Error('缺少唯一的行动请求');
  const args = JSON.parse(call.function.arguments);
  if (!args.intent?.trim() || !args.wish?.trim()) throw new Error('意图拆解不完整');
  const result = resolve(scene, args.action);
  messages.push({ role: 'assistant', content: message.content ?? '', tool_calls: [call] },
    { role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
  const outline = (await ask(messages, { signal })).content?.trim();
  if (!outline) throw new Error('缺少最终大纲');
  return { scene, args, result, outline };
}

export { brief } from './game.mjs';
