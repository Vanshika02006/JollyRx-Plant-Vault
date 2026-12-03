/*! JollyRx storefront experience layer (loads after rfq-widget.js)
 *  - Product cards: dosage-form tile instead of the "no image" placeholder, spec chips
 *  - Product page: spec sheet, trust list and "how quoting works" steps
 *  - Catalog: branded hero in place of the theme banner
 *  - Home: B2B landing (hero, stats, live node cards, process, FAQ) in place of the demo sections
 *  Everything injected is marked [data-jrx-x], so rfq-widget.js leaves it alone, and each step is idempotent.
 */
(function (w, d) {
  'use strict';
  var R = w.JollyRxRFQ;
  if (!R || w.__JRX_X_LOADED__) return;
  w.__JRX_X_LOADED__ = true;

  var icon = R.icon, esc = R.esc, fmt = R.fmt, CFG = R.config;
  var NODE_RE = /NODE-[A-Z]{2}-\d{2}/;
  var path = w.location.pathname.replace(/\/+$/, '') || '/';
  var HIDE_HOME = ['Banner', 'Explore Banner', 'Product collection', 'Blog Banner', 'All Categories', 'Product Banner', 'Blogs', 'Faq', 'Testimonial'];

  function el(tag, cls, html) {
    var e = d.createElement(tag);
    if (cls) e.className = cls;
    e.setAttribute('data-jrx-x', '');
    if (html != null) e.innerHTML = html;
    return e;
  }
  function sectionName(s) {
    try { return JSON.parse(s.getAttribute('data-zcommerce-component'))['data-zcommerce-component-name']; } catch (e) { return ''; }
  }
  function certShort(c) { return /\+/.test(c || '') ? 'WHO-GMP + Sch. M' : (c || ''); }

  function tileHtml(s, big) {
    var kind = R.dosageKind(s.dosage);
    return '<div class="jrx-tile-glow"></div>' +
      '<span class="jrx-tile-badge">' + icon('shield') + esc(certShort(s.cert) || 'Verified') + '</span>' +
      '<div class="jrx-tile-art">' + icon(kind) + '</div>' +
      '<div class="jrx-tile-foot"><b>' + esc(s.node) + '</b><span>' + esc(s.dosage || 'Manufacturing node') + (big ? ' · identity under NDA' : '') + '</span></div>';
  }
  function chipsHtml(s) {
    var out = '';
    if (s.cert) out += '<span class="jrx-chip jrx-chip-cert">' + icon('shield') + esc(s.cert) + '</span>';
    if (s.moq) out += '<span class="jrx-chip">' + icon('box') + 'MOQ ' + fmt(s.moq) + ' ' + esc(s.unit || '') + '</span>';
    return out;
  }

  // ---------------------------------------------------------------- listing cards
  function cards() {
    var list = d.querySelectorAll('[data-zc-theme-product-card]:not([data-jrx-card])');
    for (var i = 0; i < list.length; i++) {
      var card = list[i];
      var link = card.querySelector('a.card-link');
      var m = NODE_RE.exec((link && link.getAttribute('aria-label')) || card.textContent);
      if (!m) continue;
      var s = R.parseSpecs(card, m[0]);
      if (!s || !s.el) continue;
      card.setAttribute('data-jrx-card', m[0]);
      card.classList.add('jrx-card');
      R.remember({ node: m[0], url: link && link.getAttribute('href') });
      var pic = card.querySelector('picture');
      if (pic) {
        var holder = pic.parentElement;
        pic.classList.add('jrx-hidden');
        var tile = el('div', 'jrx-tile jrx-k-' + R.dosageKind(s.dosage), tileHtml(s));
        holder.insertBefore(tile, pic);
      }
      var qv = card.querySelector('product-quick-view');
      if (qv) qv.classList.add('jrx-hidden');
      s.el.classList.add('jrx-hidden');
      s.el.parentNode.insertBefore(el('div', 'jrx-chips jrx-card-chips', chipsHtml(s)), s.el.nextSibling);
    }
  }

  // ---------------------------------------------------------------- product page
  function pdp() {
    if (path.indexOf('/products/') !== 0 || d.querySelector('[data-jrx-pdp]')) return;
    var title = d.querySelector('p.text-2xl');
    var m = title && NODE_RE.exec(title.textContent);
    if (!m) return;
    var info = title.parentElement;
    var s = R.parseSpecs(info, m[0]);
    if (!s || !s.el) return;
    var node = m[0], kind = R.dosageKind(s.dosage);
    var btn = d.querySelector('.jrx-rfq-btn[data-node="' + node + '"]');
    var row = btn && btn.closest('.jrx-rfq-wrap');
    if (!row) return; // wait for rfq-widget.js to place the button
    var anchor = row.parentElement;
    if (!anchor || anchor === info.parentElement) anchor = row;

    info.setAttribute('data-jrx-pdp', node);
    info.insertBefore(el('p', 'jrx-eyebrow jrx-pdp-eyebrow', icon('node') + 'Verified manufacturing node'), title);
    s.el.classList.add('jrx-hidden');
    info.appendChild(el('div', 'jrx-chips', '<span class="jrx-chip">' + icon(kind) + esc(s.dosage) + '</span>' + chipsHtml(s)));

    var pic = d.querySelector('.image-container picture');
    if (pic && !d.querySelector('.jrx-tile-lg')) {
      pic.classList.add('jrx-hidden');
      pic.parentElement.insertBefore(el('div', 'jrx-tile jrx-tile-lg jrx-k-' + kind, tileHtml(s, true)), pic);
    }

    anchor.classList.add('jrx-pdp-cta');
    function spec(ic, k, v) { return '<div class="jrx-spec">' + icon(ic) + '<span>' + k + '</span><b>' + v + '</b></div>'; }
    function trust(ic, t, sub) { return '<li>' + icon(ic) + '<div><b>' + t + '</b><span>' + sub + '</span></div></li>'; }
    var panel = el('div', 'jrx-pdp-panel',
      '<div class="jrx-specs">' +
      spec('node', 'Node ID', esc(node)) +
      spec(kind, 'Dosage form', esc(s.dosage)) +
      spec('shield', 'Certification', esc(s.cert)) +
      spec('box', 'Minimum order', fmt(s.moq) + ' ' + esc(s.unit)) +
      '</div>' +
      '<ul class="jrx-trust">' +
      trust('factory', 'Audited facility', 'Licence and certification checked by JollyRx') +
      trust('lock', 'Identity under NDA', 'Plant name and address shared after a mutual NDA') +
      trust('clock', 'Quote within ' + esc(CFG.replyTime), 'Volume pricing from a sourcing manager') +
      '</ul>' +
      '<div class="jrx-howto"><p class="jrx-eyebrow">How quoting works</p><ol>' +
      '<li><span>1</span>Request a quote with your target quantity</li>' +
      '<li><span>2</span>Sign a mutual NDA to see the manufacturer</li>' +
      '<li><span>3</span>Receive pricing, lead time and samples</li>' +
      '</ol></div>' +
      '<div class="jrx-docs"><p class="jrx-eyebrow">' + icon('doc') + 'Documents shared after NDA</p><ul>' +
      ['GMP certificate', 'Site master file', 'Product licence', 'Stability data', 'Certificate of analysis', 'Latest audit report'].map(function (t) { return '<li>' + icon('lock') + t + '</li>'; }).join('') +
      '</ul></div>');
    anchor.parentNode.insertBefore(panel, anchor.nextSibling);
  }

  // ---------------------------------------------------------------- catalog hero
  function heroHtml(opts) {
    return '<div class="jrx-hero-in">' +
      '<p class="jrx-eyebrow jrx-eyebrow-lt">' + icon('node') + opts.eyebrow + '</p>' +
      '<h1>' + opts.title + '</h1>' +
      '<p class="jrx-hero-lead">' + opts.lead + '</p>' +
      (opts.cta ? '<div class="jrx-hero-cta">' + opts.cta + '</div>' : '') +
      '<ul class="jrx-hero-pts">' +
      '<li>' + icon('shield') + 'WHO-GMP &amp; Schedule M</li>' +
      '<li>' + icon('lock') + 'Plant identity under NDA</li>' +
      '<li>' + icon('clock') + 'Quotes within ' + esc(CFG.replyTime) + '</li>' +
      '</ul></div>' +
      '<div class="jrx-hero-art" aria-hidden="true">' + icon('capsule') + icon('tablet') + icon('injection') +
      '<div class="jrx-glass">' +
      '<div class="jrx-glass-h"><span class="jrx-glass-ic">' + icon('node') + '</span><div><small>Manufacturing node</small><b>NODE-BD-01</b></div><span class="jrx-live">Live</span></div>' +
      '<dl>' +
      '<div><dt>Plant name</dt><dd><span class="jrx-redact"></span>' + icon('lock') + '</dd></div>' +
      '<div><dt>Certification</dt><dd>WHO-GMP</dd></div>' +
      '<div><dt>Dosage form</dt><dd>Tablet</dd></div>' +
      '<div><dt>Minimum order</dt><dd>5,00,000</dd></div>' +
      '</dl>' +
      '<div class="jrx-glass-f">' + icon('quote') + 'Quote in ' + esc(CFG.replyTime) + '</div>' +
      '</div></div>';
  }

  function catalog() {
    if (path.indexOf('/collections') !== 0 || d.querySelector('.jrx-hero')) return;
    var secs = d.querySelectorAll('section[data-zcommerce-component]'), banner = null;
    for (var i = 0; i < secs.length; i++) if (sectionName(secs[i]) === 'Banner') banner = secs[i];
    if (!banner) return;
    banner.classList.add('jrx-hidden');
    var n = d.querySelectorAll('[data-zc-theme-product-card]').length;
    banner.parentNode.insertBefore(el('section', 'jrx-hero jrx-hero-sm', heroHtml({
      eyebrow: 'Contract manufacturing nodes',
      title: 'Source from certified Indian plants',
      lead: (n ? n + ' verified nodes' : 'Verified nodes') + ' listed by dosage form, certification and minimum order. Pricing is quoted per request, and the manufacturer is revealed after NDA.'
    })), banner);
  }

  // ---------------------------------------------------------------- home landing
  function nodeCard(s) {
    var kind = R.dosageKind(s.dosage);
    return '<article class="jrx-ncard">' +
      '<a class="jrx-tile jrx-k-' + kind + '" href="' + esc(s.url || CFG.catalogUrl) + '">' + tileHtml(s) + '</a>' +
      '<div class="jrx-ncard-b"><h3><a href="' + esc(s.url || CFG.catalogUrl) + '">' + esc(s.node) + '</a></h3>' +
      '<p>' + esc(s.dosage) + ' manufacturing</p>' +
      '<div class="jrx-chips">' + chipsHtml(s) + '</div></div>' +
      '<div class="jrx-ncard-f"></div></article>';
  }

  function loadNodes(grid) {
    fetch(CFG.catalogUrl, { credentials: 'same-origin' }).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var cs = doc.querySelectorAll('[data-zc-theme-product-card]'), out = [];
      for (var i = 0; i < cs.length; i++) {
        var a = cs[i].querySelector('a.card-link');
        var m = NODE_RE.exec((a && a.getAttribute('aria-label')) || cs[i].textContent);
        if (!m) continue;
        var s = R.parseSpecs(cs[i], m[0]);
        if (!s) continue;
        s = R.remember({ node: m[0], dosage: s.dosage, cert: s.cert, moq: s.moq, unit: s.unit, url: a && a.getAttribute('href') });
        out.push(s);
      }
      if (!out.length) throw new Error('no nodes');
      grid.innerHTML = out.map(nodeCard).join('');
      var foots = grid.querySelectorAll('.jrx-ncard-f');
      for (var j = 0; j < foots.length; j++) foots[j].appendChild(R.makeButton(out[j].node));
    }).catch(function () {
      grid.innerHTML = '<p class="jrx-empty">Browse the <a href="' + esc(CFG.catalogUrl) + '">full node catalogue</a>.</p>';
    });
  }

  function home() {
    if (path !== '/' || d.querySelector('.jrx-home')) return;
    var secs = d.querySelectorAll('section[data-zcommerce-component]'), first = null, footer = null;
    for (var i = 0; i < secs.length; i++) {
      var name = sectionName(secs[i]);
      if (HIDE_HOME.indexOf(name) > -1) { secs[i].classList.add('jrx-hidden'); first = first || secs[i]; }
      if (name === 'Footer') footer = secs[i];
    }
    var at = first || footer;
    if (!at) return;
    function stat(v, k, ic) { return '<div>' + (ic ? '<i class="jrx-stat-ic">' + icon(ic) + '</i>' : '') + '<b>' + v + '</b><span>' + k + '</span></div>'; }
    function step(n, ic, t, s) { return '<li><span class="jrx-step-n">' + n + '</span>' + icon(ic) + '<b>' + t + '</b><p>' + s + '</p></li>'; }
    function faq(q, a) { return '<details><summary>' + q + '<i class="jrx-plus"></i></summary><p>' + a + '</p></details>'; }
    var wrap = el('div', 'jrx-home',
      '<section class="jrx-hero">' + heroHtml({
        eyebrow: 'JollyRx · B2B contract manufacturing',
        title: 'Certified pharma manufacturing, <em>without the guesswork</em>',
        lead: 'Find WHO-GMP and Schedule M plants for tablets, capsules and injectables. Compare masked manufacturing nodes, request a quote, and meet the manufacturer once an NDA is in place.',
        cta: '<a class="jrx-btn jrx-btn-lg jrx-btn-lt" href="' + esc(CFG.catalogUrl) + '">Browse manufacturing nodes' + icon('arrow') + '</a>' +
          '<a class="jrx-btn jrx-btn-lg jrx-btn-line" href="#jrx-how">How it works</a>'
      }) + '</section>' +
      '<section class="jrx-band"><div class="jrx-stats">' +
      stat('3', 'Verified nodes live', 'node') + stat('2', 'Certification standards', 'shield') + stat('100%', 'Plant identity masked', 'lock') + stat('1 day', 'Typical quote reply', 'clock') +
      '</div></section>' +
      '<section class="jrx-sec"><div class="jrx-sec-h"><p class="jrx-eyebrow">Available now</p><h2>Manufacturing nodes</h2>' +
      '<a class="jrx-link" href="' + esc(CFG.catalogUrl) + '">View all' + icon('arrow') + '</a></div>' +
      '<div class="jrx-grid" data-jrx-grid><div class="jrx-skel"></div><div class="jrx-skel"></div><div class="jrx-skel"></div></div></section>' +
      '<section class="jrx-sec jrx-sec-alt" id="jrx-how"><div class="jrx-sec-h"><p class="jrx-eyebrow">How it works</p><h2>From requirement to first batch</h2></div><ol class="jrx-steps">' +
      step(1, 'search', 'Pick a node', 'Filter plants by dosage form, certification and minimum order quantity.') +
      step(2, 'quote', 'Request a quote', 'Share your target volume. A sourcing manager replies within ' + esc(CFG.replyTime) + '.') +
      step(3, 'doc', 'Sign the NDA', 'See the plant name, licence and audit reports once a mutual NDA is signed.') +
      step(4, 'truck', 'Sample and scale', 'Approve a sample batch, then move to commercial production.') +
      '</ol></section>' +
      '<section class="jrx-sec jrx-mask-sec"><div class="jrx-mask">' +
      '<div class="jrx-mask-copy"><p class="jrx-eyebrow">Masked by design</p><h2>What you see, and what stays private</h2>' +
      '<p>Every plant is listed under a Node ID. Its specifications are public so you can compare like for like. Its identity is held in our internal vault and released only under a mutual NDA.</p>' +
      '<ul class="jrx-ticks"><li>' + icon('check') + 'Public specs sync automatically from the vault</li><li>' + icon('check') + 'Confidential fields never reach the storefront</li><li>' + icon('check') + 'Documents shared after NDA, per request</li></ul></div>' +
      '<div class="jrx-compare">' +
      '<div class="jrx-cmp jrx-cmp-pub"><p class="jrx-cmp-h">' + icon('search') + 'Public listing</p><dl>' +
      '<div><dt>Node ID</dt><dd>NODE-GJ-02</dd></div><div><dt>Dosage form</dt><dd>Capsule</dd></div><div><dt>Certification</dt><dd>Schedule M</dd></div><div><dt>Minimum order</dt><dd>3,00,000 capsules</dd></div>' +
      '</dl></div>' +
      '<div class="jrx-cmp jrx-cmp-priv"><p class="jrx-cmp-h">' + icon('lock') + 'Released after NDA</p><dl>' +
      '<div><dt>Plant name</dt><dd><span class="jrx-redact"></span></dd></div><div><dt>Factory address</dt><dd><span class="jrx-redact jrx-redact-l"></span></dd></div><div><dt>Licence no.</dt><dd><span class="jrx-redact jrx-redact-s"></span></dd></div><div><dt>Audit reports</dt><dd><span class="jrx-redact jrx-redact-s"></span></dd></div>' +
      '</dl></div></div></div></section>' +
      '<section class="jrx-sec jrx-sec-alt jrx-faq-sec" id="jrx-faq"><div class="jrx-faq-grid"><div class="jrx-faq-side"><p class="jrx-eyebrow">FAQ</p><h2>Questions buyers ask</h2>' +
      '<p>Can\'t find what you need? Send a quote request with your question and a sourcing manager will reply within ' + esc(CFG.replyTime) + '.</p>' +
      '<a class="jrx-link" href="' + esc(CFG.catalogUrl) + '">Browse nodes' + icon('arrow') + '</a></div><div class="jrx-faq">' +
      faq('Why can\'t I see the plant name or price?', 'Manufacturers list with us confidentially. Each plant appears as a masked Node ID with its public specs. Pricing depends on volume and formulation, so it is quoted per request.') +
      faq('When is the manufacturer revealed?', 'After you request a quote and sign a mutual NDA, we share the plant name, address, licence number and audit documents.') +
      faq('What if my volume is below the MOQ?', 'Send the request anyway. It is flagged for review, and the sourcing team will tell you whether the plant can take a smaller batch or suggest another node.') +
      faq('Can I order online?', 'No. JollyRx is a B2B platform with no online checkout. Every order starts with a quote request.') +
      '</div></div></section>' +
      '<section class="jrx-cta-band"><div><p class="jrx-eyebrow jrx-eyebrow-lt">' + icon('factory') + 'Start a project</p><h2>Have a product to manufacture?</h2><p>Tell us the dosage form and volume. We\'ll match you to the right node.</p></div>' +
      '<a class="jrx-btn jrx-btn-lg jrx-btn-lt" href="' + esc(CFG.catalogUrl) + '">Find a node' + icon('arrow') + '</a></section>');
    at.parentNode.insertBefore(wrap, at);
    loadNodes(wrap.querySelector('[data-jrx-grid]'));
  }

  // ---------------------------------------------------------------- brand chrome (header wordmark + nav)
  var MARK = '<span class="jrx-mark">' + icon('node') + '</span><span class="jrx-word">Jolly<em>Rx</em></span>';
  function brand() {
    var a = d.querySelector('#siteHeader a[aria-label="Home"]');
    if (a && !a.hasAttribute('data-jrx-brand')) {
      a.setAttribute('data-jrx-brand', '');
      a.setAttribute('href', '/');
      a.setAttribute('aria-label', 'JollyRx home');
      a.innerHTML = MARK + '<span class="jrx-tag">B2B</span>';
    }
    var bar = d.querySelector('[data-zc-theme-menubar]');
    if (bar && !bar.querySelector('.jrx-nav')) {
      var nav = el('nav', 'jrx-nav',
        '<a href="' + esc(CFG.catalogUrl) + '"' + (path.indexOf('/collections') === 0 ? ' class="is-on"' : '') + '>Manufacturing nodes</a>' +
        '<a href="/#jrx-how">How it works</a><a href="/#jrx-faq">FAQ</a>');
      bar.insertBefore(nav, bar.firstChild);
    }
  }

  // ---------------------------------------------------------------- footer (theme demo copy + chrome)
  function footer() {
    var f = d.querySelector('app-footer');
    if (f && !f.hasAttribute('data-jrx-footer')) {
      f.setAttribute('data-jrx-footer', '');
      var logo = f.querySelector('picture');
      if (logo) { logo.classList.add('jrx-hidden'); logo.parentNode.insertBefore(el('a', 'jrx-flogo', MARK), logo); logo.previousSibling.setAttribute('href', '/'); }
      var ps = f.querySelectorAll('p, span');
      for (var k = 0; k < ps.length; k++) {
        if (/give us a call/i.test(ps[k].textContent)) {
          var box = ps[k].parentNode;
          box.innerHTML = '<div class="jrx-fdesk"><p>Quote requests answered within ' + esc(CFG.replyTime) + '.</p>' +
            '<a href="' + esc(CFG.catalogUrl) + '">' + icon('quote') + 'Request a quote' + icon('arrow') + '</a></div>';
          var head = box.parentNode && box.parentNode.querySelector('.text-grey-medium span');
          if (head) head.textContent = 'Sourcing desk';
          break;
        }
      }
      var inner = f.firstElementChild;
      if (inner) inner.appendChild(el('div', 'jrx-fbar',
        '<span>© ' + new Date().getFullYear() + ' JollyRx · Prototype with fictional data</span>' +
        '<span class="jrx-fbar-r">' + icon('shield') + 'WHO-GMP &amp; Schedule M nodes ' + icon('lock') + 'Identity under NDA</span>'));
    }
    var ps = d.querySelectorAll('footer p, section p');
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (p.children.length || p.hasAttribute('data-jrx-ft') || !/skincare|skin care|your natural aura/i.test(p.textContent)) continue;
      p.setAttribute('data-jrx-ft', '');
      p.textContent = 'JollyRx connects buyers with certified WHO-GMP and Schedule M contract manufacturers. Plant identities stay confidential until a mutual NDA is signed.';
    }
  }

  function run() {
    [brand, cards, pdp, catalog, home, footer].forEach(function (f) { try { f(); } catch (e) { if (CFG.debug) console.warn('[JollyRx]', e); } });
  }
  var t = null;
  function schedule() { if (!t) t = setTimeout(function () { t = null; run(); }, 150); }
  function boot() {
    run();
    new MutationObserver(schedule).observe(d.body, { childList: true, subtree: true });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window, document);
