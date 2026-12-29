import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareMeow, checkMeow, meowSource } from './meow.mjs';

test('Meowssiah 测试副本保留文风和历史，禁用工具与预设脚本', { skip: !meowSource }, () => {
  const preset = prepareMeow();
  assert.equal(preset.function_calling, false);
  assert.equal(preset.extensions, undefined);
  const order = preset.prompt_order.find(x => x.character_id === 100001).order;
  const enabled = order.filter(x => x.enabled).map(x => preset.prompts.find(p => p.identifier === x.identifier));
  assert.ok(enabled.some(p => p.identifier === 'chatHistory'));
  assert.equal(enabled.filter(p => p.marker).length, 8);
  const messages = enabled.map(p => ({ role: p.role, content: p.content }));
  checkMeow(messages);
  assert.throws(() => checkMeow([...messages, { role: 'system', content: 'soliumbra_reply' }]));
  assert.throws(() => checkMeow([...messages, { role: 'system', content: 'resolve_action' }]));
});
test('拒绝空文风或丢失预设的请求', () => {
  assert.throws(() => checkMeow([{ role: 'user', content: '开门' }]));
});
