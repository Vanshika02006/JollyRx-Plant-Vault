# JollyRx: Zoho Creator + Zoho Commerce B2B prototype

All data is fictional. The plant names carry "(FICTIONAL)" and the licence numbers end in "-DUMMY".

**Live storefront:** https://demo-60098864948.zohoecommerce.in/collections/nodes
(product pages: `/products/node-bd-01`, `/products/node-gj-02`, `/products/node-tg-03`)
**Creator app:** https://creatorapp.zoho.in/workvanshika3112/plant-vault/ (private: Plant Vault + RFQ Inbox reports)

```
┌──────────── Zoho Creator: "Plant Vault" (internal) ─────────────────────────────┐
│ JollyRx_Plant_Vault form                                                         │
│   🔒 Real_Plant_Name · Factory_Address · License_No   (never leave Creator)      │
│   🌐 Node_ID · Molecule · Dosage_Form · Certification · MOQ                      │
│   Validation workflow: Node ID format + "leak guard" (no plant-name words public) │
│        │ Successful submission → thisapp.syncNode()  (whitelisted fields only)   │
└────────┼─────────────────────────────────────────────────────────────────────────┘
         │ Zoho Commerce REST API (POST/PUT /store/api/v1/products, OAuth connection)
         │ + native hide_price / hide_add_to_cart on every variant
         ▼
┌──────────── Zoho Commerce storefront (public) ──────────────────────────────────┐
│ "NODE-BD-01 | Tablet"  →  Tablet · WHO-GMP · MOQ 500000 tablets                  │
│ Footer code (rfq-widget.css/js): hide price, qty, Add to Cart, cart icon/page    │
│ → "Request Quote (RFQ)" popup: Buyer Name · Email · Target Qty (+ MOQ warning)   │
└───────────────────────────────┬──────────────────────────────────────────────────┘
                                │ no-cors GET (no Origin header, so Creator accepts it)
                                ▼
   Creator Custom API "rfq_beacon" (public key) → logInquiry() → RFQ_Inquiry record
   (Node_ID + lookup to the real plant, MOQ check, email to the admin)
```

## Files

| Path | What it is |
|---|---|
| [creator/SCHEMA.md](creator/SCHEMA.md) | Both forms, every workflow/function, and the Custom APIs as deployed |
| [creator/ds/](creator/ds/) | Form and report definitions (Application IDE) |
| [creator/deluge/](creator/deluge/) | Deluge: validation + leak guard, Commerce sync, backfill, RFQ API function, RFQ workflows |
| [data/plant_vault_seed.csv](data/plant_vault_seed.csv) | The 3 fictional plants |
| [commerce/rfq-widget.css](commerce/rfq-widget.css) · [commerce/rfq-widget.js](commerce/rfq-widget.js) | Storefront customization: hides retail UI, RFQ popup with MOQ quick-picks and a confirmation screen |
| [commerce/jrx-experience.js](commerce/jrx-experience.js) | B2B landing on `/`, catalog hero, dosage-form tiles and spec chips on cards, spec sheet on product pages |
| [commerce/config.json](commerce/config.json) → `node commerce/build.mjs` | Builds `dist/zoho-commerce-footer-snippet.html` (pasted into Commerce → Settings → Online Store → Code → Footer Code) |
| [demo/storefront-mock.html](demo/storefront-mock.html) | Offline test page (`?raw` shows the "before" state) |
| [tools/](tools/) | The Chrome DevTools helpers used to drive and verify the Zoho UIs (`preview.mjs` tries a local build on a live page without deploying) |
| [SUBMISSION.md](SUBMISSION.md) | Submission checklist, video script, AI write-up draft |

## How each requirement is met

1. **Internal Plant Vault (Creator).** Form `JollyRx_Plant_Vault` with three confidential fields and the public specs,
   seeded with 3 fictional plants. A validation workflow enforces the `NODE-XX-00` format and blocks saving if
   any word of the real plant name appears in a public field.
2. **Sync to Commerce.** `syncNode(plantId)` builds the product from whitelisted fields only (Node ID, Dosage Form,
   Certification, MOQ) and creates or updates it through the Commerce Products API, setting
   `hide_price` / `hide_add_to_cart` natively on the variant. It runs on every successful save; `syncAll()` backfilled
   the imported rows. The result is written back to `Sync_Status` / `Commerce_Product_ID`.
3. **Custom storefront.** A footer snippet (CSS + JS) hides price, quantity, Add to Cart, Buy Now, the cart icon and
   the cart page, then adds a **Request Quote (RFQ)** button on listing cards and product pages. The button opens a
   popup for Buyer Name, Email and Target Quantity, warns below MOQ, and has a honeypot field.
4. **RFQ → Creator.** The popup calls the `rfq_beacon` Custom API. `logInquiry()` re-validates every field, resolves
   the Node ID to the internal plant, sets MOQ Check, inserts into `RFQ_Inquiry` and emails the admin (with the real
   plant name, internal only). Nothing confidential is ever returned to the browser.

## Things worth knowing (found while building)

- **Creator Custom API + browsers:** any request with an `Origin` header gets `401 UNAUTHORIZED_CORS_REQUEST`, and
  there is no allowlist. The preflight even succeeds, but the real request doesn't. JSON is mandatory for POST, so the
  working pattern is a GET Custom API called with `fetch(url, {mode:'no-cors'})`, which carries no Origin header.
- **Commerce footer code goes live only when the theme is published.** Saving under Settings → Code isn't enough: make
  any change in the theme editor (the announcement bar text, for instance) and click Publish.
- **Theme hooks:** the "Aura" theme uses `data-zc-*` attributes (not `data-zs-*`), puts a hidden "Loading…" span inside
  the cart button (so text matching must use `innerText`), and covers each card with an `<a class="card-link">`
  overlay (so the RFQ button needs `position:relative; z-index`).
- The built-in "All Products" collection is rule-based on `Price > 0`, so price-on-request items (rate 0) never
  appear. A manual collection, `/collections/nodes`, lists them.
- Creator Connections need *Connection Access* turned on per app before a function using them can be saved.

## Rebuild / redeploy the storefront snippet
```bash
node commerce/build.mjs   # → dist/zoho-commerce-footer-snippet.html
# paste into Commerce → Settings → Online Store → Code → Footer Code → Save,
# then theme editor → make any change → Publish
```
