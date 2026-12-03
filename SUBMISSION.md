# Submission checklist

- [x] (a) Live storefront URL: **https://demo-60098864948.zohoecommerce.in/collections/nodes**
- [ ] (b) 3-minute screen recording: script below (you record this)
- [ ] (c) "How I used AI": draft below. **Read it and edit anything that doesn't match your experience.**

---

## (b) 3-minute video script

Have these tabs open, in order: storefront `/collections/nodes`, Creator → JollyRx Plant Vault report, Creator → Rfq
Inquiries (RFQ Inbox), Creator → Workflow, Creator → Microservices → Custom API, Commerce → Settings → Code.

| Time | Screen | Say / do |
|---|---|---|
| 0:00–0:25 | Storefront `/collections/nodes` | "JollyRx's B2B storefront on Zoho Commerce. Each listing is a masked manufacturing node: Node ID, dosage form, certification, MOQ. No plant names, no prices, no cart." |
| 0:25–0:55 | Click **Request Quote (RFQ)** on NODE-GJ-02 | Enter name and email, type a quantity *below* 300000 to show the MOQ warning, then a real value, and Submit. "The inquiry goes straight to Zoho Creator." |
| 0:55–1:10 | Open a product page | "Same on the product page: price, quantity and Add to Cart are replaced by the RFQ button. /cart says online checkout is disabled." |
| 1:10–1:35 | Creator → JollyRx Plant Vault report | "The internal vault: real plant name, factory address and licence number, mapped to the public Node ID. These three fields never leave Creator." |
| 1:35–1:55 | Creator → Rfq Inquiries | Show the RFQ you just submitted: Node ID, buyer, quantity, MOQ check, and the internal plant link. "Sales can see which real plant this is; the buyer never can." |
| 1:55–2:20 | Creator → Workflow / Functions → `syncNode` | "On every save, syncNode pushes only whitelisted fields to the Commerce Products API and also sets Commerce's own hide-price and hide-add-to-cart flags." Optional: edit an MOQ, save, refresh the storefront. |
| 2:20–2:35 | Edit a vault record: put "Himgiri" in Molecule, then Save | The leak-guard alert blocks the save. "Masking is enforced, not just a convention." |
| 2:35–3:00 | Custom API page + Commerce Footer Code | "The storefront only holds a public key for an insert-only API. Every field is re-validated on the server, and no plant data comes back. The storefront change is one CSS/JS snippet in Commerce's footer code." |

Tips: record at 1080p, hide bookmarks and notifications, and keep the RFQ details ready to paste.

---

## (c) How I used AI

I used ChatGPT for ideation: planning the architecture and working out how to mask the plant data and capture RFQs.
For the build, I worked through it with prompts to an AI coding assistant, which generated the Deluge scripts and
the storefront CSS/JS. I tested each step and fixed the issues that came up along the way.
