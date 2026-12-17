// Shared between the temporary TT extension and the offline tests.
export const endMarker = '<story_end/>';
export function readStory(result) {
  const text = String(result ?? '').trim();
  if (!text.endsWith(endMarker) || text.indexOf(endMarker) !== text.length - endMarker.length)
    throw new Error('正文缺少唯一完整结束标记');
  const clean = text.slice(0, -endMarker.length).trim();
  if (!clean) throw new Error('正文为空');
  return clean;
}

// MESSAGE_RECEIVED can fire on errors too. Only a resolved generation and its own
// final, selected assistant message authorize the post-story step.
export async function writeTurn({ generate, bus, events, current, settle }) {
  const source = current();
  const firstIndex = source.chat.length;
  const seen = new Map();
  const controller = new AbortController();
  const stop = () => controller.abort();
  const receive = (index, type) => {
    const { chat, id } = current();
    if (id !== source.id || type !== 'normal' || index !== firstIndex + 1) return;
    const message = chat[index];
    if (!message || message.is_user || message.is_system) return;
    seen.set(index, { message, swipe: message.swipe_id ?? 0, raw: message.mes });
  };
  const listeners = [
    [events.MESSAGE_RECEIVED, receive], [events.GENERATION_STOPPED, stop],
    [events.CHAT_CHANGED, stop],
  ];
  for (const [name, fn] of listeners) bus.on(name, fn);
  try {
    const result = await generate(controller.signal);
    const index = firstIndex + 1;
    const candidate = seen.get(index);
    const check = () => {
      controller.signal.throwIfAborted();
      const { chat, id } = current();
      if (source.id !== id || !candidate || chat.length !== index + 1 ||
          !chat[index - 1].is_user || chat[index] !== candidate.message ||
          (chat[index].swipe_id ?? 0) !== candidate.swipe ||
          chat[index].mes !== candidate.raw) throw new Error('生成目标已改变或没有完整回复');
    };
    check();
    const story = readStory(result);
    if (story !== readStory(candidate.raw)) throw new Error('生成返回值与楼层不一致');
    return await settle({ index, story, target: candidate.message, check, signal: controller.signal });
  } finally {
    for (const [name, fn] of listeners) bus.removeListener(name, fn);
  }
}
