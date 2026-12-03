// Accept any open JavaScript dialog (alert / confirm / beforeunload) on the first page tab.
const t = (await (await fetch('http://127.0.0.1:9222/json')).json()).filter(t => t.type === 'page' && !t.url.startsWith('devtools'))[0];
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id === 1) { console.log(JSON.stringify(m.error || m.result)); process.exit(0); } };
ws.send(JSON.stringify({ id: 1, method: 'Page.handleJavaScriptDialog', params: { accept: true } }));
setTimeout(() => { console.log('timeout'); process.exit(0); }, 5000);
