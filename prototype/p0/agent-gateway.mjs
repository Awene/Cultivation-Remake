import { deepseekKey } from './planner.mjs';

// OpenAI-compatible fixture. TT owns both Agent loops, including tool execution.
export function gateway({ scene, live, signal }) {
  const key = live ? deepseekKey() : null;
  let count = 0;
  return async data => {
    const { messages, tools, model, stream } = data;
    const names = tools?.map(t => t.function.name) ?? [];
    console.log('native DS', ++count, model, names, messages.map(m => m.role));
    if (model !== 'deepseek-flash' || stream || count > 10 || !names.includes('workspace_finish') ||
        !names.includes('workspace_write_file') || names.includes('workspace_commit') ||
        JSON.stringify(data).length > 24000) throw new Error('unexpected agent request');
    if (live) {
      const r = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST', redirect: 'error',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, tools, temperature: 0, max_tokens: 600, thinking: { type: 'disabled' } }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(50000)]),
      });
      if (!r.ok) throw new Error('DS HTTP ' + r.status);
      const reply = await r.json();
      console.log('DS', reply.choices?.[0]?.message?.tool_calls?.map(c => c.function.name), reply.usage?.total_tokens);
      return reply;
    }
    const planning = names.includes('resolve_action');
    const calls = messages.flatMap(m => m.tool_calls ?? []).map(c => c.function.name);
    const action = scene.level === null ? 'open_door' : 'break_array';
    const outline = scene.level === 2 ? '石门依然紧闭。' : '门已经打开。';
    const [name, args] = planning && !calls.includes('resolve_action')
      ? ['resolve_action', { action, intent: '尝试开门', wish: '进入门内' }]
      : !calls.includes('workspace_write_file')
        ? ['workspace_write_file', { path: 'output/main.md', content: planning ? outline : 'OK' }]
        : ['workspace_finish', { reason: 'complete' }];
    return { id: 'mock' + count, model, object: 'chat.completion', created: Math.floor(Date.now()/1000),
      choices: [{ index: 0, finish_reason: 'tool_calls', message: { role: 'assistant', content: null,
        tool_calls: [{ type: 'function', id: 'tool' + count, function: { name, arguments: JSON.stringify(args) } }] } }] };
  };
}
