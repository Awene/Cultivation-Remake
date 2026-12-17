import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, realpathSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { brief, cases, deepseek, model, plan, resolve, routerKey } from './planner.mjs';
import { readStory } from './turn.mjs';
import { gateway } from './agent-gateway.mjs';
import { prepareMeow, presetName, checkMeow } from './meow.mjs';

const live = process.argv.includes('--live');
const native = process.argv.includes('--native');
const showAgent = native && !process.argv.includes('--hide-agent');
const meow = process.argv.includes('--meow');
const preset = meow ? presetName : 'Default';
const inspect = process.argv.includes('--view');
const sceneName = process.argv.find(x => x.startsWith('--case='))?.slice(7) ?? 'failure';
const scene = cases[sceneName];
if (!Object.hasOwn(cases, sceneName)) throw new Error('unknown case');
const delay = Number(process.argv.find(x => x.startsWith('--delay='))?.slice(8) || 0);
const install = process.env.TT_ROOT || 'D:/application/TauriTavern';
const sh = (command, env = {}) => execFileSync('powershell.exe',
  ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop';" + command],
  { env: { ...process.env, ...env, DEEPSEEK_API_KEY: '' }, encoding: 'utf8', timeout: 15000 }).trim();
if (sh("if (Get-Process -Name tauritavern -ErrorAction SilentlyContinue) { 'busy' }")) throw new Error('请先退出 TT');
if (live) routerKey();
const root = mkdtempSync(join(tmpdir(), 'cultivation-p0-'));
const exe = join(root, 'tauritavern.exe');
const profile = join(root, 'data/default-user');
const extension = join(profile, 'extensions/remake-probe');
console.log('TT profile:', root, live ? 'LIVE' : 'MOCK', sceneName);
copyFileSync(join(install, 'tauritavern.exe'), exe);
cpSync(join(install, 'default'), join(root, 'default'), { recursive: true });
cpSync(join(install, 'frontend-templates'), join(root, 'frontend-templates'), { recursive: true });
const defaultsFile = join(root, 'default/content/settings.json');
const defaults = JSON.parse(readFileSync(defaultsFile, 'utf8'));
defaults.firstRun = false;
writeFileSync(defaultsFile, JSON.stringify(defaults));
writeFileSync(join(root, 'portable.flag'), '');
mkdirSync(extension, { recursive: true });
if (meow) {
  mkdirSync(join(profile, 'OpenAI Settings'), { recursive: true });
  writeFileSync(join(profile, 'OpenAI Settings', preset + '.json'), JSON.stringify(prepareMeow()));
}
writeFileSync(join(extension, 'manifest.json'), JSON.stringify({
  display_name: 'Remake P0', loading_order: 1000, js: 'index.js',
  requires: [], optional: [], author: 'Awene', version: '0.0.1',
}));

const token = '/' + randomUUID();
let draft, story = '', started = false, generated = false, audited = false, pid;
const lifetime = new AbortController();
const { signal } = lifetime;
const ds = native && gateway({ scene, live, signal });
const finished = Promise.withResolvers();
const server = createServer(async (req, res) => {
  if (!req.url.startsWith(token + '/')) { res.writeHead(404).end(); return; }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
  const route = req.url.slice(token.length + 1);
  function json(v) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)); }
  try {
    const parts = [];
    for await (const b of req) parts.push(b);
    const data = JSON.parse(Buffer.concat(parts).toString() || '{}');
    console.log('stage:', route);
    if (route === 'log') {
      console.log(data);
      if (data.ui && showAgent && (!data.ui.running || !data.ui.visible)) throw new Error('原生实时进度未显示');
      return json({});
    }
    if (route === 'fail') throw new Error(data.message + ' ' + data.at);
    if (native && route === 'ds/v1/chat/completions') return json(await ds(data));
    if (native && route === 'planned' && started && !draft) {
      const expected = resolve(scene, scene.level ? 'break_array' : 'open_door');
      if (JSON.stringify(data.result) !== JSON.stringify(expected)) throw new Error('引擎结果不一致');
      draft = { scene, ...data };
      if (data.brief !== brief(draft)) throw new Error('交稿不一致');
      return json({});
    }
    if (route === 'plan' && !started) {
      started = true;
      if (native) return json({ scene, preset, model, showAgent });
      draft = live ? await plan(scene, deepseek, signal) : {
        scene, result: resolve(scene, scene.level ? 'break_array' : 'open_door'), outline: '写到门前为止。',
      };
      console.log(draft.result, draft.outline);
      return json({ text: scene.text, brief: brief(draft), model, preset });
    }
    if (route === 'v1/models') return json({ data: [{ id: model }] });
    if (route === 'ds/v1/models') return json({ data: [{ id: 'deepseek-flash' }] });
    if (route === 'v1/chat/completions' && draft && !generated) {
      generated = true;
      const streamStart = Date.now();
      const { messages } = data;
      const text = JSON.stringify(messages);
      if (meow) checkMeow(messages);
      console.log('TT payload', data.model, messages.map(m => m.role), 'stream:', data.stream, 'tools:', data.tools?.length ?? 0);
      if (!data.stream || !text.includes(scene.text) || !messages.some(m => m.content?.includes?.(brief(draft))) ||
          data.model !== model || data.tools != null || data.tool_choice != null ||
          messages.some(m => !['system','assistant','user'].includes(m.role) || m.tool_calls || m.function_call) ||
          text.length > 7000) throw new Error('unexpected TT payload');
      const stop = new AbortController();
      res.on('close', () => { if (!res.writableEnded) stop.abort(); });
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      if (!live) {
        story = draft.result.open ? '你推开了门。' : '阵纹一亮，石门依然紧闭。';
        for (const content of [story.slice(0, 2), story.slice(2), '\n<story_', 'end/>']) {
          res.write('data: ' + JSON.stringify({ model, choices: [{ index: 0, delta: { content }, finish_reason: null }] }) + '\n\n');
          if (delay) await new Promise(r => setTimeout(r, delay / 4));
        }
        console.log('Mock stream ms:', Date.now() - streamStart);
        res.end('data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
        return;
      }
      // Forward exactly this single, bounded TT story. No provider key goes to TT.
      const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST', redirect: 'error',
        headers: { Authorization: 'Bearer ' + routerKey(), 'Content-Type': 'application/json' },
        signal: AbortSignal.any([signal, stop.signal, AbortSignal.timeout(140000)]),
        body: JSON.stringify({ model, messages, stream: true, max_tokens: 4096,
          reasoning: { effort: 'low', exclude: true } }),
      });
      if (!upstream.ok) throw new Error('OpenRouter HTTP ' + upstream.status);
      let transcript = '';
      const decoder = new TextDecoder();
      for await (const chunk of upstream.body) {
        transcript += decoder.decode(chunk, { stream: true });
        res.write(chunk);
      }
      let reason;
      for (const line of transcript.split(/\r?\n/)) {
        if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
        const event = JSON.parse(line.slice(5));
        if (event.error) throw new Error('provider stream failed');
        const choice = event.choices?.[0];
        story += choice?.delta?.content ?? '';
        if (choice?.finish_reason) reason = choice.finish_reason;
      }
      if (reason !== 'stop') throw new Error('stream incomplete: ' + reason);
      story = readStory(story);
      console.log('Gemini:', story);
      res.end();
      return;
    }
    if (route === 'audit' && generated && !audited && story && data.story === story &&
        data.messages === 3 && data.index === 2) {
      console.log(data.trace);
      if (native) {
        if (data.report?.skill !== draft.result.skill || data.report?.runCount !== 2) throw new Error('后台核验回执无效');
      } else if (live) {
        const audit = await deepseek([
          { role: 'system', content: '核对正文与已判结果是否一致。只回答 OK 或 CONFLICT。检查是否进门，忽略措辞。' },
          { role: 'user', content: '判定：' + (draft.result.open ? '门已开' : '门未开，人仍在外面') + '\n正文：' + story },
        ], { signal });
        if (audit.content?.trim() !== 'OK') throw new Error('DS audit mismatch');
      }
      audited = true;
      return json(native ? {} : { skill: draft.result.skill });
    }
    if (route === 'done' && audited && data.requests === 1) {
      json({});
      finished.resolve(data);
      return;
    }
    throw new Error('stage mismatch: ' + route);
  } catch (e) {
    if (!res.headersSent) res.writeHead(500);
    res.end();
    finished.reject(e);
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const endpoint = 'http://127.0.0.1:' + server.address().port + token;
console.log('Temporary test endpoint:', new URL(endpoint).origin);
const load = name => readFileSync(new URL(name, import.meta.url), 'utf8');
if (native) {
  writeFileSync(join(extension, 'native.js'), load('native.js'));
  writeFileSync(join(extension, 'game.js'), load('game.mjs'));
}
writeFileSync(join(extension, 'index.js'), load('turn.mjs') + '\n' + load('probe.js').replace('__PROBE_URL__', endpoint));
const timeout = setTimeout(() => finished.reject(new Error('TT probe timed out')), 300000 + delay);
const boot = setTimeout(() => { if (!started) finished.reject(new Error('TT startup timeout')); }, 110000);
try {
  pid = sh('($p=Start-Process -FilePath $env:PROBE_EXE -WorkingDirectory $env:PROBE_DIR -WindowStyle Hidden -PassThru).Id',
    { PROBE_EXE: exe, PROBE_DIR: root, WEBVIEW2_USER_DATA_FOLDER: join(root, 'webview') });
  console.log('Isolated PID', pid);
  const result = await finished.promise;
  const chats = join(profile, 'chats');
  const files = readdirSync(chats, { recursive: true }).filter(f => f.endsWith('.jsonl'));
  const verified = files.some(f => {
    const rows = readFileSync(join(chats, f), 'utf8').trim().split(/\r?\n/).map(x => JSON.parse(x));
    const m = rows.at(-1);
    return rows.filter(row => 'mes' in row).length === 3 && m.mes === story &&
      m.variables?.[result.swipe]?.stat_data?.技艺?.战斗类?.阵法 === draft.result.skill;
  });
  if (!verified) throw new Error('saved TT chat did not match final story and state');
  console.log('PASS: native Save + JSONL readback', result);
} catch (e) {
  console.error('FAIL:', e.message);
  process.exitCode = 1;
} finally {
  clearTimeout(timeout); clearTimeout(boot);
  if (inspect) {
    console.log('Waiting for UI inspection', root);
    const deadline = Date.now() + 240000;
    while (Date.now() < deadline && !existsSync(join(root, 'close-probe'))) {
      await new Promise(done => setTimeout(done, 500));
    }
  }
  lifetime.abort();
  server.close(); server.closeAllConnections();
  if (/^\d+$/.test(pid ?? '')) sh('$p = Get-Process -Id ([int]$env:PROBE_PID) -ErrorAction SilentlyContinue; if($p -and $p.Path -eq $env:PROBE_EXE){Stop-Process -InputObject $p -Force; $p.WaitForExit(5000) | Out-Null}', { PROBE_PID: pid, PROBE_EXE: exe });
  const target = realpathSync(root);
  if (dirname(target) !== realpathSync(tmpdir()) || basename(target) !== basename(root) ||
      !/^cultivation-p0-[a-zA-Z0-9]{6}$/.test(basename(target))) throw new Error('unexpected temp path');
  if (process.argv.includes('--keep')) {
    console.log('Preserved isolated test data:', target);
  } else {
    rmSync(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
}
