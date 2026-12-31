// Client CDP minimal zero-dep (Node >= 22 : WebSocket + fetch globaux).
// Pattern éprouvé PLASMODE : piloter un vrai Chrome par --remote-debugging-port.
//
// Usage : import { connect } from './cdp.mjs' (depuis tools/cdp-scripts/*.mjs)
//   const cdp = await connect();
//   await cdp.navigate('http://127.0.0.1:47822/');
//   await cdp.eval('1+1');
//   await cdp.shot('shots/menu.png');
//   console.log(cdp.console); // messages console + exceptions collectés
//   cdp.close();

import { writeFile } from 'node:fs/promises';

const PORT = Number(process.env.CDP_PORT || 9333);

export async function connect(port = PORT) {
  let list;
  for (let i = 0; i < 30; i++) {
    try {
      list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      break;
    } catch {
      await new Promise(r => setTimeout(r, 500));
    }
  }
  if (!list) throw new Error(`CDP injoignable sur le port ${port} (Chrome lancé avec --remote-debugging-port=${port} ?)`);
  const page = list.find(t => t.type === 'page');
  if (!page) throw new Error('Aucune cible "page" CDP');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('WS error')); });

  let id = 0;
  const pending = new Map();
  const consoleMsgs = [];
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      consoleMsgs.push({
        type: msg.params.type,
        args: (msg.params.args || []).map(a => a.value !== undefined ? a.value : (a.description || '')),
      });
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      consoleMsgs.push({ type: 'EXCEPTION', args: [d.exception?.description || d.text || JSON.stringify(d)] });
    } else if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry;
      if (e.level === 'error') consoleMsgs.push({ type: 'log-error', args: [e.text] });
    }
  };

  const send = (method, params = {}, timeoutMs = 30000) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
    setTimeout(() => {
      if (pending.has(mid)) { pending.delete(mid); reject(new Error('CDP timeout: ' + method)); }
    }, timeoutMs);
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true }); // fichiers toujours frais

  const cdp = {
    send,
    console: consoleMsgs,
    async eval(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        throw new Error('eval failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      }
      return r.result ? r.result.value : undefined;
    },
    async navigate(url) {
      await send('Page.navigate', { url });
    },
    async shot(path, opts = {}) {
      // opts.timeoutMs : les grandes résolutions en jeu (2560×1440) peuvent
      // dépasser 30 s en rendu software GL (session SSH sans GPU) — d'où le
      // paramètre. opts.format/quality : jpeg allégé si besoin.
      const params = { format: opts.format || 'png' };
      if (opts.quality) params.quality = opts.quality;
      const r = await send('Page.captureScreenshot', params, opts.timeoutMs || 30000);
      await writeFile(path, Buffer.from(r.data, 'base64'));
      return path;
    },
    async mouse(type, x, y, opts = {}) {
      await send('Input.dispatchMouseEvent', {
        type, x, y,
        button: opts.button || 'none',
        clickCount: opts.clickCount || 0,
        modifiers: opts.modifiers || 0,
      });
    },
    async click(x, y, opts = {}) {
      await cdp.mouse('mousePressed', x, y, { button: opts.button || 'left', clickCount: 1, modifiers: opts.modifiers || 0 });
      await cdp.mouse('mouseReleased', x, y, { button: opts.button || 'left', clickCount: 1, modifiers: opts.modifiers || 0 });
    },
    async key(type, key, code, modifiers = 0) {
      await send('Input.dispatchKeyEvent', { type, key, code, modifiers, windowsVirtualKeyCode: code ? undefined : undefined });
    },
    sleep: (ms) => new Promise(r => setTimeout(r, ms)),
    close: () => { try { ws.close(); } catch {} },
  };
  return cdp;
}
