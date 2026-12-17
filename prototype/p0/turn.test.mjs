import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { cases, resolve, plan, brief } from './planner.mjs';
import { writeTurn, readStory } from './turn.mjs';

const events = { MESSAGE_RECEIVED: 'received', GENERATION_STOPPED: 'stopped', CHAT_CHANGED: 'changed' };
const text = '阵纹渐熄。\n<story_end/>';
async function attempt(mode) {
  const bus = new EventEmitter();
  const currentChat = { id: 'a', chat: [{ mes: '山道。' }] };
  let commits = 0;
  try {
    await writeTurn({
      current: () => currentChat, bus, events,
      generate: async () => {
        currentChat.chat.push({ is_user: true }, { mes: text, swipe_id: 0 });
        bus.emit('ended');
        bus.emit('received', 2, 'normal');
        bus.emit('received', 2, 'normal');
        assert.equal(commits, 0);
        if (mode === 'stream-error') throw new Error('stream failed');
        if (mode === 'stop') bus.emit('stopped');
        if (mode === 'swipe') currentChat.chat[2].swipe_id = 1;
        if (mode === 'switch') currentChat.id = 'b';
        if (mode === 'empty') return undefined;
        if (mode === 'truncated') return '阵纹';
        if (mode === 'mismatch') return '门开了。<story_end/>';
        return new String(text);
      },
      settle: async ({ check, story }) => {
        assert.equal(story, '阵纹渐熄。');
        if (mode === 'edit') currentChat.chat[2].mes = '编辑';
        if (mode === 'switch-during-audit') bus.emit('changed');
        check();
        commits++;
      },
    });
  } finally {
    assert.equal(bus.eventNames().length, 0);
    assert.equal(commits, mode === 'ok' ? 1 : 0);
  }
}

test('成功时即使重复收信也只结算一次', () => attempt('ok'));
for (const mode of ['stream-error','stop','swipe','switch','empty','truncated','mismatch','edit','switch-during-audit'])
  test('不结算 ' + mode, () => assert.rejects(attempt(mode)));
test('拒绝空或重复标记', () => {
  for (const v of ['<story_end/>', text + text, '']) assert.throws(() => readStory(v));
});
test('旧版静态判定样例与无判定对照', () => {
  assert.equal(resolve(cases.normal, 'open_door').power, undefined);
  assert.equal(resolve(cases.success, 'break_array').skill, 2);
  assert.equal(resolve(cases.failure, 'break_array').skill, 1);
  assert.throws(() => resolve(cases.failure, 'open_door'));
});
test('大纲只接收程序回执，正文任务无工具记录', async () => {
  const draft = await plan(cases.failure, async (messages, { tools }) => {
    if (tools) return { tool_calls: [{ id: 'one', function: {
      name: 'resolve_action', arguments: JSON.stringify({ action: 'break_array', intent: '破阵', wish: '进屋' }),
    } }] };
    const receipt = JSON.parse(messages.at(-1).content);
    assert.equal(receipt.result, '大失败');
    assert.equal(receipt.open, false);
    return { content: '阵法未破。' };
  });
  assert.match(brief(draft), /门外/);
  assert.doesNotMatch(brief(draft), /tool_call|resolve_action/);
});
