// Tiny Chrome DevTools Protocol driver for the dedicated JollyRx Chrome window.
// Usage: node tools/cdp.mjs <command> [args]
//   tabs                       list page tabs
//   goto <url>                 navigate current tab
//   shot <file.png>            screenshot current tab
//   eval <js>                  evaluate JS in page, print JSON result
//   click <x> <y>              mouse click at CSS pixel coords
//   type <text>                insert text at focused element
//   key <Enter|Tab|Escape|Backspace>
//   text                       print visible page text (trimmed)
// Env TAB=<substring of url> picks a tab; default = first non-devtools page.
const PORT = 9222;
const [, , cmd, ...args] = process.argv;
const tabs = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter(t => t.type === 'page' && !t.url.startsWith('devtools'));
if (cmd === 'tabs') { tabs.forEach(t => console.log(t.id.slice(0, 8), t.title.slice(0, 60), '|', t.url.slice(0, 120))); process.exit(0); }
const tab = process.env.TAB ? tabs.find(t => t.url.includes(process.env.TAB) || t.id.startsWith(process.env.TAB)) : tabs[0];
if (!tab) { console.error('no tab'); process.exit(1); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const pend = {};
const events = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } else if (m.method) events.push(m); };
const sendP = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params })); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
// FRAME=<url substring>: run DOM/JS commands inside a cross-origin iframe; mouse input still goes to the page with the iframe offset added.
let CTX = null, OFF = [0, 0];
const send = (method, params = {}) => sendP(method, params);
if (process.env.FRAME) {
  const tree = (await sendP('Page.getFrameTree')).result.frameTree;
  const all = []; (function walk(n) { all.push(n.frame); (n.childFrames || []).forEach(walk); })(tree);
  const f = all.find(f => f.url.includes(process.env.FRAME));
  if (!f) { console.log('frame not found'); process.exit(1); }
  CTX = (await sendP('Page.createIsolatedWorld', { frameId: f.id, worldName: 'jrx' })).result.executionContextId;
  await sendP('DOM.getDocument', { depth: 0 });
  const owner = await sendP('DOM.getFrameOwner', { frameId: f.id });
  const box = await sendP('DOM.getBoxModel', { backendNodeId: owner.result.backendNodeId });
  const c = box.result.model.content; OFF = [c[0], c[1]];
}
const evaluate = async ex => { const r = await send('Runtime.evaluate', CTX ? { expression: ex, awaitPromise: true, returnByValue: true, contextId: CTX } : { expression: ex, awaitPromise: true, returnByValue: true }); return r.result.exceptionDetails ? { error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text } : r.result.result.value; };
const KEYS = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowDown: 40, ArrowUp: 38 };
switch (cmd) {
  case 'goto': await send('Page.navigate', { url: args[0] }); await sleep(3000); console.log('ok'); break;
  case 'shot': { await send('Page.bringToFront'); const r = await send('Page.captureScreenshot', { format: 'png' }); (await import('node:fs')).writeFileSync(args[0], Buffer.from(r.result.data, 'base64')); console.log(args[0]); break; }
  case 'eval': console.log(JSON.stringify(await evaluate(args.join(' ')), null, 1)); break;
  case 'text': console.log(String(await evaluate('document.body.innerText')).replace(/\n{2,}/g, '\n').slice(0, +(args[0] || 6000))); break;
  case 'click': { const [x, y] = args.map(Number); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await sleep(800); console.log('clicked'); break; }
  case 'clicktext': { // clicktext <exact visible text> [nth]
    const t = args[0], nth = +(args[1] || 0);
    const pos = await evaluate(`(()=>{const t=${JSON.stringify(t)};const els=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()===t)||(e.children.length===0&&(e.textContent.trim()===t||e.value===t||e.getAttribute('placeholder')===t||e.getAttribute('aria-label')===t)&&r.width>0)});const e=els[${nth}];if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,els.length]})()`);
    if (!pos) { console.log('NOT FOUND:', t); break; }
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: pos[0] + OFF[0], y: pos[1] + OFF[1], button: 'left', clickCount: 1 });
    await sleep(1000); console.log('clicked', t, pos); break;
  }
  case 'upload': { // upload <css selector of input[type=file]> <abs path> [nth]
    const doc = await send('DOM.getDocument', { depth: -1, pierce: true });
    const q = await send('DOM.querySelectorAll', { nodeId: doc.result.root.nodeId, selector: args[0] });
    const nodeId = q.result.nodeIds[+(args[2] || 0)];
    if (!nodeId) { console.log('no input'); break; }
    const r = await send('DOM.setFileInputFiles', { nodeId, files: [args[1]] });
    await sleep(2500); console.log('upload', r.error || 'ok'); break;
  }
  case 'chooseupload': { // chooseupload <text of element that opens file picker> <abs path>
    await send('Page.enable'); await send('DOM.getDocument', { depth: 0 });
    await send('Page.setInterceptFileChooserDialog', { enabled: true });
    const pos = await evaluate(`(()=>{const t=${JSON.stringify(args[0])};const e=[...document.querySelectorAll('body *')].find(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()===t));if(!e)return null;const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    if (!pos) { console.log('NOT FOUND'); break; }
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: pos[0] + OFF[0], y: pos[1] + OFF[1], button: 'left', clickCount: 1 });
    let ev; for (let i = 0; i < 30 && !(ev = events.find(e => e.method === 'Page.fileChooserOpened')); i++) await sleep(200);
    if (!ev) { console.log('no file chooser opened'); break; }
    const r = await send('DOM.setFileInputFiles', { backendNodeId: ev.params.backendNodeId, files: [args[1]] });
    await sleep(3000); console.log('chooseupload', r.error ? JSON.stringify(r.error) : 'ok'); break;
  }
  case 'fupload': { // fupload <abs path> [css selector]  (works inside FRAME too)
    const sel = args[1] || 'input[type=file]';
    const r0 = await send('Runtime.evaluate', CTX ? { expression: `document.querySelector(${JSON.stringify(sel)})`, contextId: CTX } : { expression: `document.querySelector(${JSON.stringify(sel)})` });
    const objectId = r0.result.result.objectId; if (!objectId) { console.log('no input'); break; }
    const r = await send('DOM.setFileInputFiles', { objectId, files: [args[0]] });
    await sleep(3000); console.log('fupload', r.error ? JSON.stringify(r.error) : 'ok'); break;
  }
  case 'clicksel': { // clicksel <css selector> [nth]
    const pos = await evaluate(`(()=>{const e=document.querySelectorAll(${JSON.stringify(args[0])})[${+(args[1] || 0)}];if(!e)return null;e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    if (!pos) { console.log('NOT FOUND'); break; }
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: pos[0] + OFF[0], y: pos[1] + OFF[1], button: 'left', clickCount: 1 });
    await sleep(1000); console.log('clicked', args[0], pos); break;
  }
  case 'cmset': { // cmset <file>  : replace CodeMirror5 content with file contents
    const txt = (await import('node:fs')).readFileSync(args[0], 'utf8');
    console.log(JSON.stringify(await evaluate(`(()=>{const cm=[...document.querySelectorAll('.CodeMirror')].filter(e=>e.offsetParent).pop().CodeMirror;cm.setValue(${JSON.stringify(txt)});return cm.getValue().length})()`))); break;
  }
  case 'cmget': console.log(await evaluate(`[...document.querySelectorAll('.CodeMirror')].filter(e=>e.offsetParent).pop().CodeMirror.getValue()`)); break;
  case 'wheel': { const [x, y, dy] = args.map(Number); await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy }); await sleep(700); console.log('wheel'); break; }
  case 'type': await send('Input.insertText', { text: args.join(' ') }); console.log('typed'); break;
  case 'key': { const k = args[0]; const code = KEYS[k]; await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, windowsVirtualKeyCode: code, text: k === 'Enter' ? '\r' : undefined }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code }); await sleep(500); console.log('key', k); break; }
  default: console.error('unknown command');
}
ws.close(); process.exit(0);
