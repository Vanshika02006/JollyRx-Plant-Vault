/*! JollyRx RFQ widget for Zoho Commerce
 *  - Hides retail price / Add to Cart / Buy Now / cart UI
 *  - Adds a "Request Quote (RFQ)" button per masked node (NODE-XX-00)
 *  - Opens a popup that captures Buyer Name, Email, Target Quantity
 *  - Logs the inquiry to Zoho Creator (Custom API: rfq.logInquiry), mapped to the Node ID
 *
 *  Configure BEFORE this script loads:
 *    window.JOLLYRX_RFQ_CONFIG = {
 *      mode: 'api',                 // 'api' (Creator Custom API) | 'iframe' (Creator published form) | 'mock'
 *      endpoint: 'https://www.zohoapis.in/creator/custom/<owner>/rfq_beacon?publickey=XXXX', method: 'GET',
 *      iframeFormUrl: 'https://creatorapp.zohopublic.in/<owner>/<app>/form-perma/RFQ_Inquiry/<key>'
 *    };
 */
(function (w, d) {
  'use strict';
  if (w.__JRX_RFQ_LOADED__) return;
  w.__JRX_RFQ_LOADED__ = true;

  var USER = w.JOLLYRX_RFQ_CONFIG || {};
  var CFG = {
    mode: USER.mode || 'api',
    endpoint: USER.endpoint || '',
    method: (USER.method || 'GET').toUpperCase(),
    catalogUrl: USER.catalogUrl || '/',
    iframeFormUrl: USER.iframeFormUrl || '',
    iframeNodeParam: USER.iframeNodeParam || 'Node_ID',
    buttonLabel: USER.buttonLabel || 'Request Quote (RFQ)',
    note: USER.note === undefined ? 'B2B pricing on request · no online checkout' : USER.note,
    debug: !!USER.debug
  };

  var NODE_RE = /NODE-[A-Z]{2}-\d{2}/;
  var MOQ_RE = /MOQ\s*[:\-]?\s*([\d,]{1,15})\s*([A-Za-z]+)?/i;
  var CART_TEXT_RE = /^\s*(add\s*to\s*(cart|bag|basket)|buy\s*(it\s*)?now|check\s*out|proceed\s*to\s*checkout)\s*$/i;
  var PRICE_TEXT_RE = /^\s*(mrp|price|sale price|regular price)?\s*:?\s*(₹|rs\.?|inr|\$|usd|€|£)\s?\d[\d,]*(\.\d{1,2})?\s*(\/-)?\s*$/i;
  var CART_SELECTORS = [
    '[data-zs-addtocart]', '[data-zs-add-to-cart]', '[data-zs-buynow]', '[data-zs-buy-now]',
    '[data-zc-add-to-cart]', '[data-zc-buy-now]', '[data-zc-out-of-stock]',
    '.theme-cart-button', '.theme-add-to-cart', '.theme-buy-now', '.zpproduct-addtocart'
  ].join(',');
  var NAME_SELECTORS = '[data-zs-product-name], .theme-product-name, h1, h2, h3, h4, h5, p';
  var SKIP_ANCESTORS = '.jrx-overlay, script, style, noscript, title, nav, .breadcrumb, [class*="breadcrumb"]';

  function log() { if (CFG.debug && w.console) console.log.apply(console, ['[JollyRx RFQ]'].concat([].slice.call(arguments))); }
  function hide(el) { if (el && !el.classList.contains('jrx-hidden')) el.classList.add('jrx-hidden'); }
  // innerText skips hidden children (e.g. a theme's "Loading..." spinner inside the cart button)
  function textOf(el) { return (el && (el.value || el.innerText || el.textContent) || '').replace(/\s+/g, ' ').trim(); }
  function skip(el) { return !el || !el.closest || !!el.closest(SKIP_ANCESTORS); }

  /** Walk up from el until an ancestor's text contains a Node ID. */
  function findNodeContext(el) {
    var cur = el, depth = 0;
    while (cur && cur !== d.body && depth < 10) {
      var m = NODE_RE.exec(cur.textContent || '');
      if (m) return { node: m[0], container: cur };
      cur = cur.parentElement; depth++;
    }
    // Product detail page fallback: page heading / title
    var h1 = d.querySelector('h1');
    var m2 = NODE_RE.exec((h1 && h1.textContent) || '') || NODE_RE.exec(d.title || '');
    return m2 ? { node: m2[0], container: (el.parentElement || d.body) } : null;
  }

  function moqFrom(container) {
    var m = MOQ_RE.exec((container && container.textContent) || '') || MOQ_RE.exec(d.body.textContent || '');
    return m ? { qty: parseInt(m[1].replace(/,/g, ''), 10), unit: m[2] || 'units' } : null;
  }

  function makeButton(node) {
    var wrap = d.createElement('div');
    wrap.className = 'jrx-rfq-wrap';
    if (CFG.note) {
      var note = d.createElement('span');
      note.className = 'jrx-b2b-note';
      note.textContent = CFG.note;
      wrap.appendChild(note);
    }
    var b = d.createElement('button');
    b.type = 'button';
    b.className = 'jrx-rfq-btn';
    b.setAttribute('data-node', node);
    b.setAttribute('aria-haspopup', 'dialog');
    b.textContent = CFG.buttonLabel;
    wrap.appendChild(b);
    return wrap;
  }

  // ---------------------------------------------------------------- page pass
  function processPage() {
    // 1. Cart / buy buttons -> hide + swap in an RFQ button (one per product)
    var candidates = d.querySelectorAll('button, a, input[type=submit], input[type=button], [role=button], ' + CART_SELECTORS);
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (el.hasAttribute('data-jrx-seen') || el.closest('.jrx-overlay') || el.classList.contains('jrx-rfq-btn')) continue;
      var isCart = el.matches(CART_SELECTORS) || CART_TEXT_RE.test(textOf(el));
      var isCartLink = el.tagName === 'A' && /\/(cart|checkout)(\/|$|\?)/i.test(el.getAttribute('href') || '');
      if (!isCart && !isCartLink) continue;
      el.setAttribute('data-jrx-seen', '1');
      hide(el);
      if (isCartLink && !isCart) continue; // header cart icon: just hide
      var ctx = findNodeContext(el);
      if (!ctx) { log('no Node ID near', el); continue; }
      if (ctx.container.querySelector('.jrx-rfq-btn')) continue;
      ctx.container.setAttribute('data-jrx-rfq', ctx.node);
      el.parentNode.insertBefore(makeButton(ctx.node), el.nextSibling);
    }

    // 2. Product names without any cart button (some list layouts) -> add RFQ under the name
    var names = d.querySelectorAll(NAME_SELECTORS);
    for (var j = 0; j < names.length; j++) {
      var n = names[j];
      if (n.hasAttribute('data-jrx-seen') || skip(n)) continue;
      var t = textOf(n);
      var m = t.length < 140 && NODE_RE.exec(t);
      if (!m) continue;
      // plain <p>: only a product title that starts with the Node ID (e.g. "NODE-BD-01 | Tablet")
      if (n.tagName === 'P' && (n.children.length || t.indexOf(m[0]) !== 0)) continue;
      n.setAttribute('data-jrx-seen', '1');
      var scope = n.closest('[data-jrx-rfq]') || n.parentElement;
      if (scope && scope.querySelector('.jrx-rfq-btn')) continue;
      // Leave time for theme JS to render the cart button; pass 1 will claim it.
      (function (nameEl, node) {
        setTimeout(function () {
          var holder = nameEl.closest('[data-jrx-rfq]') || nameEl.parentElement;
          // one RFQ button per Node ID per page (the one that replaced the cart button wins)
          if (d.querySelector('.jrx-rfq-btn[data-node="' + node + '"]')) return;
          if (holder && !holder.querySelector('.jrx-rfq-btn')) {
            holder.setAttribute('data-jrx-rfq', node);
            nameEl.parentNode.insertBefore(makeButton(node), nameEl.nextSibling);
          }
        }, 400);
      })(n, m[0]);
    }

    // 3. Prices: any "price" class plus anything whose text is purely a currency amount
    var priceEls = d.querySelectorAll('[class*="price" i], [data-zs-product-price], span, div, p, strong, b, del, s, ins, small');
    for (var k = 0; k < priceEls.length; k++) {
      var p = priceEls[k];
      if (p.classList.contains('jrx-hidden') || skip(p)) continue;
      var cls = typeof p.className === 'string' ? p.className : '';
      var txt = textOf(p);
      var priceByClass = /price/i.test(cls) && !NODE_RE.test(txt) && !p.querySelector('h1,h2,h3,h4,.jrx-rfq-btn');
      var priceByText = txt.length > 0 && txt.length < 40 && PRICE_TEXT_RE.test(txt);
      if (priceByClass || priceByText) hide(p);
    }

    // 4. Cart / checkout pages -> no online checkout for B2B
    if (/\/(cart|checkout)(\/|$)/i.test(w.location.pathname) && !d.getElementById('jrx-nocheckout')) {
      var box = d.createElement('div');
      box.id = 'jrx-nocheckout';
      box.className = 'jrx-overlay';
      box.innerHTML = '<div class="jrx-modal" role="alertdialog" aria-modal="true"><header><div><h2>Online checkout is disabled</h2>' +
        '<p class="jrx-sub">JollyRx is a B2B contract manufacturing platform. Use "Request Quote (RFQ)" on any formulation.</p></div></header>' +
        '<form><a class="jrx-rfq-btn" href="' + CFG.catalogUrl + '">Browse formulations</a></form></div>';
      d.body.appendChild(box);
    }
  }

  // ---------------------------------------------------------------- modal
  var overlay, form, msg, submitBtn, lastFocus;

  function buildModal() {
    if (overlay) return;
    overlay = d.createElement('div');
    overlay.className = 'jrx-overlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="jrx-modal" role="dialog" aria-modal="true" aria-labelledby="jrx-title">' +
      '  <header><div><h2 id="jrx-title">Request a Quote</h2>' +
      '    <p class="jrx-sub">Pricing is shared privately by the JollyRx team.</p></div>' +
      '    <button type="button" class="jrx-close" aria-label="Close">&times;</button></header>' +
      '  <div class="jrx-body"></div>' +
      '</div>';
    d.body.appendChild(overlay);

    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeModal(); });
    overlay.querySelector('.jrx-close').addEventListener('click', closeModal);
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !overlay.hidden) closeModal(); });
  }

  function formHtml() {
    return '<form novalidate>' +
      field('jrx-node', 'Masked Node ID', '<input id="jrx-node" name="node_id" readonly>') +
      field('jrx-name', 'Buyer Name *', '<input id="jrx-name" name="buyer_name" autocomplete="name" required maxlength="120">') +
      field('jrx-email', 'Business Email *', '<input id="jrx-email" name="email" type="email" autocomplete="email" required maxlength="160">') +
      field('jrx-qty', 'Target Quantity *', '<input id="jrx-qty" name="target_qty" type="number" inputmode="numeric" min="1" step="1" required><div class="jrx-hint" id="jrx-qty-hint"></div>') +
      '<div class="jrx-hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<p class="jrx-msg" role="status" hidden></p>' +
      '<button type="submit" class="jrx-rfq-btn">Submit RFQ</button>' +
      '<p class="jrx-privacy">Your details go only to the JollyRx sourcing team. Manufacturer identity is shared after NDA.</p>' +
      '</form>';
  }
  function field(id, label, control) { return '<div class="jrx-field"><label for="' + id + '">' + label + '</label>' + control + '</div>'; }

  function openModal(node, moq) {
    buildModal();
    lastFocus = d.activeElement;
    var body = overlay.querySelector('.jrx-body');
    overlay.querySelector('#jrx-title').textContent = 'Request a Quote · ' + node;

    if (CFG.mode === 'iframe') {
      var sep = CFG.iframeFormUrl.indexOf('?') > -1 ? '&' : '?';
      body.innerHTML = '<iframe class="jrx-iframe" title="RFQ form"></iframe>';
      body.firstChild.src = CFG.iframeFormUrl + sep + encodeURIComponent(CFG.iframeNodeParam) + '=' + encodeURIComponent(node);
    } else {
      body.innerHTML = formHtml();
      form = body.querySelector('form');
      msg = form.querySelector('.jrx-msg');
      submitBtn = form.querySelector('button[type=submit]');
      form.node_id.value = node;
      var hint = form.querySelector('#jrx-qty-hint');
      if (moq && moq.qty) {
        form.target_qty.placeholder = 'MOQ ' + moq.qty.toLocaleString('en-IN') + ' ' + moq.unit;
        hint.textContent = 'Minimum order: ' + moq.qty.toLocaleString('en-IN') + ' ' + moq.unit;
        form.target_qty.addEventListener('input', function () {
          var v = parseInt(form.target_qty.value, 10);
          var below = v > 0 && v < moq.qty;
          hint.classList.toggle('jrx-warn', below);
          hint.textContent = below
            ? 'Below MOQ (' + moq.qty.toLocaleString('en-IN') + ' ' + moq.unit + '). We will still review your request.'
            : 'Minimum order: ' + moq.qty.toLocaleString('en-IN') + ' ' + moq.unit;
        });
      }
      form.addEventListener('submit', onSubmit);
    }
    overlay.hidden = false;
    d.documentElement.style.overflow = 'hidden';
    var first = overlay.querySelector('#jrx-name') || overlay.querySelector('.jrx-close');
    setTimeout(function () { first.focus(); }, 30);
  }

  function closeModal() {
    if (!overlay) return;
    overlay.hidden = true;
    d.documentElement.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function showMsg(kind, text) {
    msg.hidden = false;
    msg.className = 'jrx-msg ' + (kind === 'ok' ? 'jrx-ok' : 'jrx-err');
    msg.textContent = text;
  }

  function onSubmit(e) {
    e.preventDefault();
    if (form.website.value) { showMsg('ok', 'Thank you!'); return; } // honeypot: silently drop bots
    var data = {
      node_id: form.node_id.value.trim(),
      buyer_name: form.buyer_name.value.trim(),
      email: form.email.value.trim(),
      target_qty: String(parseInt(form.target_qty.value, 10) || '')
    };
    if (!NODE_RE.test(data.node_id)) return showMsg('err', 'Missing Node ID. Please reload the page.');
    if (data.buyer_name.length < 2) { form.buyer_name.focus(); return showMsg('err', 'Please enter your name.'); }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) { form.email.focus(); return showMsg('err', 'Please enter a valid email.'); }
    if (!(parseInt(data.target_qty, 10) > 0)) { form.target_qty.focus(); return showMsg('err', 'Please enter a target quantity.'); }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting…';
    send(data).then(function (res) {
      var ref = res && res.rfq_id ? ' (ref #' + res.rfq_id + ')' : '';
      showMsg('ok', 'RFQ logged for ' + data.node_id + ref + '. Our sourcing team will email you within 1 business day.');
      form.buyer_name.value = form.email.value = form.target_qty.value = '';
      submitBtn.textContent = 'Submitted ✓';
      setTimeout(closeModal, 3500);
    }).catch(function (err) {
      log(err);
      showMsg('err', 'Could not submit: ' + (err && err.message ? err.message : 'network error') + '. Please try again.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit RFQ';
    });
  }

  // ---------------------------------------------------------------- transport
  function qs(obj) {
    return Object.keys(obj).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]); }).join('&');
  }

  function unwrap(json) {
    // Creator Custom API (standard response) may wrap the function's map in { code, result }
    if (json && typeof json.result === 'object' && json.result) return json.result;
    if (json && json.code && json.code !== 3000 && !json.status) return { status: 'error', message: json.message || json.description || ('code ' + json.code) };
    return json || {};
  }

  function send(data) {
    if (CFG.mode === 'mock') {
      return new Promise(function (resolve) {
        setTimeout(function () {
          var id = 'MOCK-' + Date.now().toString().slice(-6);
          try {
            var list = JSON.parse(localStorage.getItem('jrx_mock_rfqs') || '[]');
            list.unshift(Object.assign({ rfq_id: id, at: new Date().toISOString() }, data));
            localStorage.setItem('jrx_mock_rfqs', JSON.stringify(list));
            w.dispatchEvent(new CustomEvent('jrx:rfq-logged', { detail: list[0] }));
          } catch (e) { /* storage blocked */ }
          resolve({ status: 'success', rfq_id: id });
        }, 500);
      });
    }
    if (!CFG.endpoint) return Promise.reject(new Error('RFQ endpoint not configured'));

    var url = CFG.endpoint + (CFG.endpoint.indexOf('?') > -1 ? '&' : '?') + qs(data);
    if (CFG.method === 'GET') {
      // Creator Custom APIs refuse any request that carries a browser Origin header
      // (401 UNAUTHORIZED_CORS_REQUEST) and have no allowlist. A no-cors GET carries
      // no Origin header, so Creator runs logInquiry(), which re-validates every field
      // on the server. The reply is opaque, so the browser can't read the RFQ id.
      return fetch(url, { method: 'GET', mode: 'no-cors', credentials: 'omit', cache: 'no-store' })
        .then(function () { return { status: 'success', opaque: true }; });
    }
    // POST + JSON (works only where Creator allows the calling origin)
    return fetch(CFG.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (res) {
        return res.text().then(function (t) {
          var j; try { j = JSON.parse(t); } catch (e) { j = { raw: t }; }
          var out = unwrap(j);
          if (res.ok && out.status !== 'error') return out;
          throw new Error(out.message || ('HTTP ' + res.status));
        });
      });
  }

  // ---------------------------------------------------------------- boot
  function onRfqClick(e) {
    var btn = e.target.closest && e.target.closest('.jrx-rfq-btn[data-node]');
    if (!btn) return;
    // product cards are often wrapped in a link or have their own click handler: claim the event first
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    var node = btn.getAttribute('data-node');
    var container = btn.closest('[data-jrx-rfq]') || btn.parentElement;
    openModal(node, moqFrom(container));
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () { scheduled = false; try { processPage(); } catch (err) { log(err); } }, 120);
  }

  function boot() {
    w.addEventListener('click', onRfqClick, true);
    ['pointerdown', 'mousedown', 'mouseup', 'touchstart'].forEach(function (t) {
      w.addEventListener(t, function (e) {
        if (e.target.closest && e.target.closest('.jrx-rfq-btn')) e.stopPropagation();
      }, true);
    });
    try { processPage(); } catch (err) { log(err); }
    new MutationObserver(schedule).observe(d.body, { childList: true, subtree: true });
    w.JollyRxRFQ = { open: openModal, refresh: processPage, config: CFG };
    log('ready', CFG.mode);
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window, document);
