# Submission checklist

- [x] (a) Live storefront URL: **https://demo-60098864948.zohoecommerce.in/collections/nodes**
- [ ] (b) Screen recording: `video/JollyRx-Demo.mp4` recorded; add the voiceover below
- [ ] (c) "How I used AI": draft below. **Read it and edit anything that doesn't match your experience.**

---

## (b) Video voiceover script

Video: `video/JollyRx-Demo.mp4` (5:00, silent). Start each line at its timestamp. Lines are sized to fit the gap at a calm pace.

| Time | On screen | Say |
|---|---|---|
| 0:00 | Title card | "This is a prototype B2B contract manufacturing platform for JollyRx, built on Zoho Commerce and Zoho Creator." |
| 0:08 | Card 01 | "First, the buyer-facing storefront." |
| 0:14 | Nodes listing | "Each listing is a masked manufacturing node. Buyers see only the Node ID, dosage form, certification and minimum order quantity. There's no plant name, no price, and no add-to-cart. Every card has a Request Quote button instead." |
| 0:34 | Product page | "The product page follows the same rule. Price, quantity and Add to Cart are replaced by the RFQ button, and the description lists only the four public specs." |
| 0:53 | Cart page | "Even if someone opens the cart directly, online checkout is disabled and points them back to request a quote." |
| 1:02 | Card 02 | "Next, requesting a quote." |
| 1:08 | RFQ popup | "A buyer clicks Request Quote on NODE-GJ-02. The popup is pre-filled with the masked Node ID. They enter their name, business email and a target quantity. 100,000 is below this node's MOQ of 300,000, so the form warns them. They change it to 400,000 and submit, and the RFQ is logged straight into Zoho Creator." |
| 1:35 | Card 03 | "Now the internal side, in Zoho Creator." |
| 1:41 | Plant Vault report | "This is the Plant Vault. Each masked Node ID maps to the real plant name, factory address and licence number. These confidential fields never leave Creator. Only the public specs are synced to the storefront, and this column shows each node's sync status." |
| 2:05 | Card 04 | "Here's where that quote request landed." |
| 2:11 | RFQ Inbox | "The inquiry is here with the Node ID, buyer details and quantity. The MOQ check passed, and Creator links it to the real plant internally, so sales knows it's Sabarmati Formulations. The buyer never sees that." |
| 2:29 | Card 05 | "Masking is enforced, not just a convention." |
| 2:35 | Add-plant form | "Let's add a new plant. The admin fills in the confidential details, then a Node ID of just BD-04. On submit, validation rejects it, because Node IDs must follow the NODE-XX-00 format. Next, the Node ID is corrected, but the word Himgiri, from the confidential plant name, is typed into the public Molecule field. The leak guard blocks the save, so a plant's identity can't slip onto the storefront by accident." |
| 3:15 | Card 06 | "How Creator keeps Commerce in sync." |
| 3:21 | Workflow list | "There are four workflows. On the vault form, one validates the Node ID and leak guard, and one syncs to Commerce. On the RFQ form, one hides internal fields, and one links the plant and notifies the admin." |
| 3:36 | syncNode code | "The sync function sends only whitelisted public fields to the Zoho Commerce Products API. It also switches on Commerce's own hide-price and hide-add-to-cart settings as a second layer of protection." |
| 3:55 | Edit NODE-TG-03 | "To show it live, I'll change NODE-TG-03's MOQ from 50,000 to 60,000 and save." |
| 4:07 | Vault report | "The vault shows the new MOQ, and the sync column confirms the product was updated in Commerce." |
| 4:17 | Card 07 | "Finally, how the storefront connects." |
| 4:23 | Custom API page | "Quote requests go to an insert-only Creator Custom API. The storefront holds only a public key, every field is re-validated on the server, and no plant data is ever returned." |
| 4:36 | Commerce footer code | "The storefront changes themselves are one CSS and JavaScript snippet in the Commerce footer code. It hides the retail elements and adds the RFQ popup." |
| 4:50 | Outro card | "That's the prototype. The live storefront link is on screen, and all plant data shown is fictional. Thank you." |

---|---|---|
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
