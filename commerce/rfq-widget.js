/*! JollyRx RFQ widget for Zoho Commerce
 *  - Hides retail price / Add to Cart / Buy Now / cart UI
 *  - Adds a "Request Quote (RFQ)" button per masked node (NODE-XX-00)
 *  - Opens a popup that captures Buyer Name, Email, Target Quantity
 *  - Logs the inquiry to Zoho Creator (Custom API -> logInquiry), mapped to the Node ID
 *  - Shows a confirmation screen with a request summary and next steps
 *
 *  Configure BEFORE this script loads:
 *    window.JOLLYRX_RFQ_CONFIG = {
 *      mode: 'api',                 // 'api' (Creator Custom API) | 'iframe' (Creator published form) | 'mock'
 *      endpoint: 'https://www.zohoapis.in/creator/custom/<owner>/rfq_beacon?publickey=XXXX', method: 'GET',
 *      catalogUrl: '/collections/nodes'
 *    };
 *  Shared helpers are exposed on window.JollyRxRFQ (used by jrx-experience.js).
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
    replyTime: USER.replyTime || '1 business day',
    note: USER.note === undefined ? 'B2B pricing on request · no online checkout' : USER.note,
    debug: !!USER.debug
  };

  var NODE_RE = /NODE-[A-Z]{2}-\d{2}/;
  var MOQ_RE = /MOQ\s*[:\-]?\s*([\d,]{1,15})\s*([A-Za-z]+)?/i;
  var SPEC_LINE_RE = /^(.+?)\s*·\s*(WHO-GMP(?:\s*\+\s*Schedule M)?|Schedule M)\s*·\s*MOQ\s*([\d,]+)\s*([A-Za-z]*)\s*$/i;
  var CART_TEXT_RE = /^\s*(add\s*to\s*(cart|bag|basket)|buy\s*(it\s*)?now|check\s*out|proceed\s*to\s*checkout)\s*$/i;
  var PRICE_TEXT_RE = /^\s*(mrp|price|sale price|regular price)?\s*:?\s*(₹|rs\.?|inr|\$|usd|€|£)\s?\d[\d,]*(\.\d{1,2})?\s*(\/-)?\s*$/i;
  var CART_SELECTORS = [
    '[data-zs-addtocart]', '[data-zs-add-to-cart]', '[data-zs-buynow]', '[data-zs-buy-now]',
    '[data-zc-add-to-cart]', '[data-zc-buy-now]', '[data-zc-out-of-stock]',
    '.theme-cart-button', '.theme-add-to-cart', '.theme-buy-now', '.zpproduct-addtocart'
  ].join(',');
  var NAME_SELECTORS = '[data-zs-product-name], .theme-product-name, h1, h2, h3, h4, h5, p';
  var SKIP_ANCESTORS = '.jrx-overlay, [data-jrx-x], script, style, noscript, title, nav, .breadcrumb, [class*="breadcrumb"]';

  // ---------------------------------------------------------------- shared helpers
  var ICONS = {
    tablet: '<circle cx="12" cy="12" r="8.5"/><path d="M6 12h12"/>',
    capsule: '<g transform="rotate(-40 12 12)"><rect x="3.5" y="8.5" width="17" height="7" rx="3.5"/><path d="M12 8.5v7"/></g>',
    injection: '<path d="M10.5 2.5h3"/><path d="M11 2.5v2.2c0 .6-.3 1.1-.7 1.5L9 7.5v11.5a2.5 2.5 0 0 0 2.5 2.5h1a2.5 2.5 0 0 0 2.5-2.5V7.5l-1.3-1.3a2 2 0 0 1-.7-1.5V2.5"/><path d="M9 12h6M9 15.5h6"/>',
    other: '<path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 1.7 3h10.6A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 14h9"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    box: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',
    factory: '<path d="M3 21V10l6 4V10l6 4V6l6 4v11H3z"/><path d="M7 17h2M12 17h2M17 17h1"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    node: '<path d="M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1z"/><circle cx="12" cy="12" r="2.5"/>',
    quote: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    truck: '<path d="M3 6h11v10H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  function icon(name, cls) {
    return '<svg class="jrx-i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || ICONS.other) + '</svg>';
  }
  function fmt(n) { return Number(n).toLocaleString('en-IN'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dosageKind(dosage) {
    var t = (dosage || '').toLowerCase();
    if (/inject|ampoule|vial/.test(t)) return 'injection';
    if (/capsule/.test(t)) return 'capsule';
    if (/tablet/.test(t)) return 'tablet';
    return 'other';
  }

  /** Registry of nodes seen on this page (node -> {dosage, cert, moq, unit, url}). */
  var NODES = {};
  function remember(spec) {
    if (!spec || !spec.node) return null;
    var cur = NODES[spec.node] || { node: spec.node };
    ['dosage', 'cert', 'moq', 'unit', 'url'].forEach(function (k) { if (spec[k]) cur[k] = spec[k]; });
    NODES[spec.node] = cur;
    return cur;
  }
  /** "Tablet · WHO-GMP · MOQ 500000 tablets" -> {dosage, cert, moq, unit} */
  function parseSpecLine(text) {
    var m = SPEC_LINE_RE.exec((text || '').replace(/\s+/g, ' ').trim());
    return m ? { dosage: m[1].trim(), cert: m[2].replace(/\s*\+\s*/, ' + '), moq: parseInt(m[3].replace(/,/g, ''), 10), unit: m[4] || 'units' } : null;
  }
  /** Find the spec line inside a container; falls back to the registry. Returns {..., el} when found in the DOM. */
  function parseSpecs(container, node) {
    if (container && container.querySelectorAll) {
      var els = container.querySelectorAll('p, span, div, li, small');
      for (var i = 0; i < els.length; i++) {
        if (els[i].children.length) continue;
        var s = parseSpecLine(els[i].textContent);
        if (s) {
          s.node = node;
          var merged = remember(s);
          return { node: node, dosage: merged.dosage, cert: merged.cert, moq: merged.moq, unit: merged.unit, url: merged.url, el: els[i] };
        }
      }
    }
    return node ? NODES[node] || null : null;
  }

  var API = w.JollyRxRFQ = w.JollyRxRFQ || {};
  API.config = CFG;
  API.icon = icon;
  API.fmt = fmt;
  API.esc = esc;
  API.dosageKind = dosageKind;
  API.parseSpecLine = parseSpecLine;
  API.parseSpecs = parseSpecs;
  API.remember = remember;
  API.nodes = NODES;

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
      note.innerHTML = icon('lock') + esc(CFG.note);
      wrap.appendChild(note);
    }
    var b = d.createElement('button');
    b.type = 'button';
    b.className = 'jrx-rfq-btn';
    b.setAttribute('data-node', node);
    b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = icon('quote') + '<span>' + esc(CFG.buttonLabel) + '</span>';
    wrap.appendChild(b);
    return wrap;
  }
  API.makeButton = makeButton;

  // ---------------------------------------------------------------- page pass
  function processPage() {
    // 1. Cart / buy buttons -> hide + swap in an RFQ button (one per product)
    var candidates = d.querySelectorAll('button, a, input[type=submit], input[type=button], [role=button], ' + CART_SELECTORS);
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (el.hasAttribute('data-jrx-seen') || el.closest('.jrx-overlay, [data-jrx-x]') || el.classList.contains('jrx-rfq-btn')) continue;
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
      box.innerHTML =
        '<div class="jrx-modal jrx-modal-sm" role="alertdialog" aria-modal="true" aria-labelledby="jrx-nc-title">' +
        '<div class="jrx-nocheck">' +
        '<div class="jrx-nocheck-ic">' + icon('lock') + '</div>' +
        '<p class="jrx-eyebrow">B2B marketplace</p>' +
        '<h2 id="jrx-nc-title">Online checkout is disabled</h2>' +
        '<p>JollyRx is a B2B contract manufacturing platform. Pricing depends on volume and specification, so every order starts with a quote request on a manufacturing node.</p>' +
        '<ul class="jrx-nocheck-list"><li>' + icon('shield') + 'Certified WHO-GMP and Schedule M plants</li><li>' + icon('clock') + 'Quote within ' + esc(CFG.replyTime) + '</li></ul>' +
        '<a class="jrx-btn jrx-btn-lg jrx-btn-block" href="' + esc(CFG.catalogUrl) + '">Browse manufacturing nodes' + icon('arrow') + '</a>' +
        '</div></div>';
      d.body.appendChild(box);
    }
  }

  // ---------------------------------------------------------------- modal
  var overlay, lastFocus, current;

  function buildModal() {
    if (overlay) return;
    overlay = d.createElement('div');
    overlay.className = 'jrx-overlay';
    overlay.hidden = true;
    overlay.innerHTML = '<div class="jrx-modal" role="dialog" aria-modal="true" aria-labelledby="jrx-title"></div>';
    d.body.appendChild(overlay);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) return closeModal();
      if (e.target.closest && e.target.closest('[data-jrx-close]')) { e.preventDefault(); closeModal(); }
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && overlay && !overlay.hidden) closeModal(); });
  }

  function headHtml(node, s) {
    var kind = dosageKind(s && s.dosage);
    var chips = '';
    if (s && s.dosage) chips += '<span class="jrx-chip">' + icon(kind) + esc(s.dosage) + '</span>';
    if (s && s.cert) chips += '<span class="jrx-chip">' + icon('shield') + esc(s.cert) + '</span>';
    if (s && s.moq) chips += '<span class="jrx-chip">' + icon('box') + 'MOQ ' + fmt(s.moq) + ' ' + esc(s.unit || '') + '</span>';
    return '<header class="jrx-mhead jrx-k-' + kind + '">' +
      '<div class="jrx-mhead-art">' + icon(kind) + '</div>' +
      '<div class="jrx-mhead-main"><p class="jrx-eyebrow">Request for quote</p>' +
      '<h2 id="jrx-title">' + esc(node) + '</h2>' +
      (chips ? '<div class="jrx-chips">' + chips + '</div>' : '') + '</div>' +
      '<button type="button" class="jrx-close" data-jrx-close aria-label="Close">' + icon('x') + '</button>' +
      '</header>';
  }

  function stepsHtml(step) {
    function li(n, label) {
      var cls = n < step ? 'is-done' : (n === step ? 'is-on' : '');
      return '<li class="' + cls + '"><span class="jrx-n">' + (n < step ? icon('check') : n) + '</span>' + label + '</li>';
    }
    return '<ol class="jrx-stepper">' + li(1, 'Your details') + li(2, 'Confirmation') + '</ol>';
  }

  function field(id, label, ic, control, extra) {
    return '<div class="jrx-field" data-f="' + id + '"><label for="' + id + '">' + label + ' <span class="jrx-req" aria-hidden="true">*</span></label>' +
      '<div class="jrx-control">' + icon(ic, 'jrx-ci') + control + '</div>' +
      '<p class="jrx-ferr" id="' + id + '-err" hidden></p>' + (extra || '') + '</div>';
  }

  function formHtml(node, s) {
    var unit = s && s.unit ? s.unit : 'units';
    var qtyExtra = '';
    if (s && s.moq) {
      qtyExtra =
        '<div class="jrx-picks" role="group" aria-label="Quick quantities">' +
        [1, 2, 5].map(function (k) {
          return '<button type="button" class="jrx-pick" data-qty="' + (s.moq * k) + '">' + (k === 1 ? 'MOQ' : k + '× MOQ') + '<small>' + fmt(s.moq * k) + '</small></button>';
        }).join('') + '</div>' +
        '<div class="jrx-meter" aria-hidden="true"><span></span><i style="left:50%"></i></div>' +
        '<p class="jrx-hint" id="jrx-qty-hint">Minimum order quantity: ' + fmt(s.moq) + ' ' + esc(unit) + '</p>';
    }
    return '<form class="jrx-form" novalidate>' +
      '<input type="hidden" name="node_id" value="' + esc(node) + '">' +
      field('jrx-name', 'Full name', 'user', '<input id="jrx-name" name="buyer_name" autocomplete="name" placeholder="e.g. Priya Sharma" maxlength="120" aria-describedby="jrx-name-err">') +
      field('jrx-email', 'Business email', 'mail', '<input id="jrx-email" name="email" type="email" autocomplete="email" placeholder="you@company.com" maxlength="160" aria-describedby="jrx-email-err">') +
      field('jrx-qty', 'Target quantity <span class="jrx-unit">(' + esc(unit) + ')</span>', 'box',
        '<input id="jrx-qty" name="target_qty" type="number" inputmode="numeric" min="1" step="1" placeholder="' + (s && s.moq ? 'e.g. ' + fmt(s.moq) : 'e.g. 500000') + '" aria-describedby="jrx-qty-err jrx-qty-hint">', qtyExtra) +
      '<div class="jrx-hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<p class="jrx-msg" role="alert" hidden></p>' +
      '<button type="submit" class="jrx-submit"><span class="jrx-spin" aria-hidden="true"></span><span class="jrx-submit-t">Send quote request</span>' + icon('arrow') + '</button>' +
      '<p class="jrx-privacy">' + icon('lock') + '<span>Shared only with the JollyRx sourcing team. The manufacturer\'s identity is disclosed after a mutual NDA.</span></p>' +
      '</form>';
  }

  function wireForm(form, s) {
    var qty = form.target_qty;
    var hint = form.querySelector('#jrx-qty-hint');
    var meter = form.querySelector('.jrx-meter');
    var picks = form.querySelectorAll('.jrx-pick');
    function onQty() {
      clearErr(qty);
      if (!s || !s.moq) return;
      var v = parseInt(qty.value, 10) || 0;
      var ratio = v / s.moq;
      for (var i = 0; i < picks.length; i++) picks[i].classList.toggle('is-on', String(v) === picks[i].getAttribute('data-qty'));
      if (meter) {
        meter.className = 'jrx-meter' + (v ? (ratio >= 1 ? ' is-ok' : ' is-warn') : '');
        meter.firstChild.style.width = Math.min(ratio / 2, 1) * 100 + '%';
      }
      if (!hint) return;
      hint.className = 'jrx-hint';
      if (!v) { hint.textContent = 'Minimum order quantity: ' + fmt(s.moq) + ' ' + s.unit; return; }
      if (ratio < 1) {
        hint.classList.add('jrx-warn');
        hint.textContent = fmt(s.moq - v) + ' ' + s.unit + ' below MOQ. We\'ll still review it, but pricing may differ.';
      } else {
        hint.classList.add('jrx-good');
        hint.textContent = 'Meets MOQ' + (ratio >= 1.5 ? ' · ' + (Math.round(ratio * 10) / 10) + '× the minimum order' : '');
      }
    }
    qty.addEventListener('input', onQty);
    for (var i = 0; i < picks.length; i++) {
      picks[i].addEventListener('click', function () { qty.value = this.getAttribute('data-qty'); onQty(); qty.focus(); });
    }
    form.buyer_name.addEventListener('input', function () { clearErr(form.buyer_name); });
    form.email.addEventListener('input', function () { clearErr(form.email); });
    form.addEventListener('submit', function (e) { onSubmit(e, form); });
  }

  function setErr(input, text) {
    var f = input.closest('.jrx-field');
    f.classList.add('has-err');
    input.setAttribute('aria-invalid', 'true');
    var p = f.querySelector('.jrx-ferr');
    p.textContent = text;
    p.hidden = false;
  }
  function clearErr(input) {
    var f = input.closest('.jrx-field');
    if (!f || !f.classList.contains('has-err')) return;
    f.classList.remove('has-err');
    input.removeAttribute('aria-invalid');
    f.querySelector('.jrx-ferr').hidden = true;
  }

  function openModal(node, moq, specs) {
    buildModal();
    lastFocus = d.activeElement;
    var s = specs || NODES[node] || null;
    if (!s && moq) s = { node: node, moq: moq.qty, unit: moq.unit };
    current = { node: node, s: s || { node: node } };
    var modal = overlay.querySelector('.jrx-modal');
    modal.classList.remove('jrx-done');

    if (CFG.mode === 'iframe') {
      var sep = CFG.iframeFormUrl.indexOf('?') > -1 ? '&' : '?';
      modal.innerHTML = headHtml(node, s) + '<div class="jrx-body"><iframe class="jrx-iframe" title="RFQ form"></iframe></div>';
      modal.querySelector('iframe').src = CFG.iframeFormUrl + sep + encodeURIComponent(CFG.iframeNodeParam) + '=' + encodeURIComponent(node);
    } else {
      modal.innerHTML = headHtml(node, s) + stepsHtml(1) + '<div class="jrx-body">' + formHtml(node, s) + '</div>';
      wireForm(modal.querySelector('form'), s);
    }
    overlay.hidden = false;
    modal.scrollTop = 0;
    d.documentElement.style.overflow = 'hidden';
    setTimeout(function () {
      var f = overlay.querySelector('#jrx-name') || overlay.querySelector('.jrx-close');
      if (f) f.focus();
    }, 40);
  }

  function closeModal() {
    if (!overlay) return;
    overlay.hidden = true;
    d.documentElement.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function onSubmit(e, form) {
    e.preventDefault();
    var msg = form.querySelector('.jrx-msg');
    msg.hidden = true;
    if (form.website.value) { showSuccess({ node_id: current.node, buyer_name: '', email: '', target_qty: '0' }); return; } // honeypot: silently drop bots
    var data = {
      node_id: form.node_id.value.trim(),
      buyer_name: form.buyer_name.value.trim(),
      email: form.email.value.trim(),
      target_qty: String(parseInt(form.target_qty.value, 10) || '')
    };
    var bad = null;
    if (data.buyer_name.length < 2) { setErr(form.buyer_name, 'Please enter your full name.'); bad = bad || form.buyer_name; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) { setErr(form.email, 'Please enter a valid business email.'); bad = bad || form.email; }
    if (!(parseInt(data.target_qty, 10) > 0)) { setErr(form.target_qty, 'Please enter the quantity you need.'); bad = bad || form.target_qty; }
    if (!NODE_RE.test(data.node_id)) { msg.textContent = 'Missing Node ID. Please reload the page.'; msg.hidden = false; return; }
    if (bad) { bad.focus(); return; }

    var btn = form.querySelector('.jrx-submit');
    form.classList.add('is-loading');
    btn.disabled = true;
    form.querySelector('.jrx-submit-t').textContent = 'Sending…';
    send(data).then(function (res) {
      showSuccess(data, res);
    }).catch(function (err) {
      log(err);
      form.classList.remove('is-loading');
      btn.disabled = false;
      form.querySelector('.jrx-submit-t').textContent = 'Send quote request';
      msg.textContent = 'We couldn\'t send your request (' + (err && err.message ? err.message : 'network error') + '). Please try again.';
      msg.hidden = false;
    });
  }

  function showSuccess(data, res) {
    var s = current.s || {};
    var node = data.node_id || current.node;
    var qty = parseInt(data.target_qty, 10) || 0;
    var unit = s.unit || 'units';
    var below = s.moq && qty < s.moq;
    var first = (data.buyer_name || '').split(/\s+/)[0];
    var when = new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    var onCatalog = w.location.pathname.replace(/\/+$/, '') === CFG.catalogUrl.replace(/\/+$/, '');
    function row(k, v) { return '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }
    function step(state, title, sub) {
      return '<li class="' + state + '"><span class="jrx-dot">' + (state === 'is-done' ? icon('check') : '') + '</span><b>' + title + '</b><span>' + sub + '</span></li>';
    }
    var modal = overlay.querySelector('.jrx-modal');
    var stepper = modal.querySelector('.jrx-stepper');
    if (stepper) stepper.outerHTML = stepsHtml(3);
    modal.querySelector('.jrx-body').innerHTML =
      '<div class="jrx-success" role="status">' +
      '<div class="jrx-check"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>' +
      '<h3>Quote request sent</h3>' +
      '<p class="jrx-lead">' + (first ? 'Thanks, ' + esc(first) + '. ' : '') + 'Your RFQ for <b>' + esc(node) + '</b> is with our sourcing team.' +
      (data.email ? ' We\'ll reply to <b>' + esc(data.email) + '</b> within ' + esc(CFG.replyTime) + '.' : '') + '</p>' +
      '<dl class="jrx-summary">' +
      row('Manufacturing node', esc(node)) +
      (s.dosage ? row('Dosage form', esc(s.dosage)) : '') +
      (s.cert ? row('Certification', esc(s.cert)) : '') +
      (qty ? row('Target quantity', fmt(qty) + ' ' + esc(unit) + (s.moq ? '<span class="jrx-pill ' + (below ? 'jrx-pill-warn' : 'jrx-pill-ok') + '">' + (below ? 'Below MOQ · flagged for review' : 'Meets MOQ') + '</span>' : '')) : '') +
      row('Submitted', esc(when)) +
      (res && res.rfq_id ? row('Reference', '#' + esc(res.rfq_id)) : '') +
      '</dl>' +
      '<p class="jrx-eyebrow jrx-next-t">What happens next</p>' +
      '<ol class="jrx-timeline">' +
      step('is-done', 'Request received', 'Logged against ' + esc(node) + ' just now') +
      step('is-now', 'Sourcing review', 'A sourcing manager checks capacity and MOQ fit · within ' + esc(CFG.replyTime)) +
      step('', 'NDA &amp; manufacturer disclosure', 'Sign a mutual NDA to see the plant name, licence and audit reports') +
      step('', 'Formal quote &amp; samples', 'Pricing, lead times and a sample batch schedule') +
      '</ol>' +
      '<div class="jrx-actions">' +
      '<a class="jrx-btn jrx-btn-ghost" href="' + esc(CFG.catalogUrl) + '"' + (onCatalog ? ' data-jrx-close' : '') + '>Browse other nodes</a>' +
      '<button type="button" class="jrx-btn" data-jrx-close>Done</button>' +
      '</div></div>';
    modal.classList.add('jrx-done');
    modal.scrollTop = 0;
    var done = modal.querySelector('.jrx-actions button');
    if (done) done.focus({ preventScroll: true });
    try { w.dispatchEvent(new CustomEvent('jrx:rfq-sent', { detail: data })); } catch (e) { /* old browsers */ }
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
        }, 700);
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
    var specs = parseSpecs(container, node);
    openModal(node, moqFrom(container), specs && specs.moq ? specs : null);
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
    API.open = openModal;
    API.refresh = processPage;
    log('ready', CFG.mode);
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window, document);
