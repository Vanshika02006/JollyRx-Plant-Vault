// Preview a locally built footer snippet on a live storefront page without deploying.
// Usage: TAB=<id> node tools/preview.mjs <url>
import { readFileSync } from 'node:fs';
const url = process.argv[2];
const tabs = (await (await fetch('http://127.0.0.1:9222/json')).json()).filter(t => t.type === 'page');
const tab = tabs.find(t => t.id.startsWith(process.env.TAB || '')) || tabs[0];
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => (ws.onopen = r));
let id = 0; const pend = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const html = readFileSync(new URL('../dist/zoho-commerce-footer-snippet.html', import.meta.url), 'utf8');
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
await send('Page.enable');
const { result } = await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__JRX_RFQ_LOADED__ = true;' });
await send('Page.navigate', { url });
await sleep(4500);
await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });
const inject = `(() => {
  document.querySelectorAll('style').forEach(s => { if (s.textContent.includes('JollyRx B2B storefront overrides')) s.remove(); });
  const st = document.createElement('style'); st.textContent = ${JSON.stringify(css)}; document.head.appendChild(st);
  window.__JRX_RFQ_LOADED__ = false; window.__JRX_X_LOADED__ = false; window.JollyRxRFQ = undefined;
  ${scripts.map(s => `(0, eval)(${JSON.stringify(s)});`).join('\n')}
  return 'ok';
})()`;
const r = await send('Runtime.evaluate', { expression: inject, returnByValue: true });
console.log(r.result.exceptionDetails ? r.result.exceptionDetails.exception?.description : r.result.result.value);
await sleep(1500);
ws.close();
