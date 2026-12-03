// Open a page in a new tab, fire a no-cors GET from it, and print the real response body (read via CDP Network).
// Usage: node tools/netprobe.mjs <pageUrl> <requestUrl>
const [, , pageUrl, reqUrl] = process.argv;
const t = await (await fetch(`http://127.0.0.1:9222/json/new?${encodeURIComponent(pageUrl)}`, { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; const reqs = {};
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } else if (m.method === 'Network.requestWillBeSent' && m.params.request.url.includes('zohoapis')) reqs[m.params.requestId] = m.params.request.headers; else if (m.method === 'Network.loadingFinished' && reqs[m.params.requestId]) done(m.params.requestId); };
let done; const fin = new Promise(r => done = r);
await send('Network.enable');
await new Promise(r => setTimeout(r, 6000));
await send('Runtime.evaluate', { expression: `fetch(${JSON.stringify(reqUrl)},{mode:'no-cors',credentials:'omit'}).then(()=>1)`, awaitPromise: true });
const rid = await Promise.race([fin, new Promise(r => setTimeout(() => r(null), 10000))]);
if (!rid) { console.log('no response seen'); } else {
  console.log('request headers:', JSON.stringify(reqs[rid]));
  console.log('body:', (await send('Network.getResponseBody', { requestId: rid })).result?.body);
}
await fetch(`http://127.0.0.1:9222/json/close/${t.id}`);
process.exit(0);
