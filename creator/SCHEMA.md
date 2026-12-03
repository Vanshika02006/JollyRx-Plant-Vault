# Zoho Creator app: "Plant Vault" (link name `plant-vault`)

Live app: https://creatorapp.zoho.in/workvanshika3112/plant-vault/
The exact form definitions are in [`ds/`](ds/), as pasted into *Settings → Application IDE*.

## Form 1: `JollyRx_Plant_Vault` (internal, confidential)

| Display name          | Link name               | Type          | Settings |
|-----------------------|-------------------------|---------------|----------|
| *Confidential (internal only)* | `Section`      | Section       | Header |
| Real Plant Name       | `Real_Plant_Name`       | Single Line   | Mandatory. **CONFIDENTIAL** |
| Factory Address       | `Factory_Address`       | Multi Line    | Mandatory. **CONFIDENTIAL** |
| License No.           | `License_No`            | Single Line   | Mandatory. **CONFIDENTIAL** |
| *Public specs (synced to storefront)* | `Public_Section` | Section | Header |
| Masked Node ID        | `Node_ID`               | Single Line   | Mandatory, unique, format `NODE-XX-00` |
| Molecule              | `Molecule`              | Single Line   | Mandatory (kept internal by default, see `INCLUDE_MOLECULE`) |
| Dosage Form           | `Dosage_Form`           | Single Line   | Mandatory. Public |
| Certification         | `Certification`         | Radio         | WHO-GMP / Schedule M / WHO-GMP + Schedule M. Public |
| MOQ                   | `MOQ`                   | Number        | Mandatory. Public |
| MOQ Unit              | `MOQ_Unit`              | Single Line   | tablets / capsules / ampoules |
| Publish to Storefront | `Publish_to_Storefront` | Checkbox      | Default on |
| Commerce Product ID   | `Commerce_Product_ID`   | Single Line   | Written by `syncNode` |
| Sync Status           | `Sync_Status`           | Single Line   | Written by `syncNode` ("Created …" / "Updated …" / "Error: …") |

Seed data: [`data/plant_vault_seed.csv`](../data/plant_vault_seed.csv) (3 fictional plants), imported with the
import wizard.

## Form 2: `RFQ_Inquiry` (buyer inquiries from the storefront)

| Display name     | Link name          | Type        | Settings |
|------------------|--------------------|-------------|----------|
| Node ID          | `Node_ID`          | Single Line | Mandatory. The masked ID the buyer clicked |
| Plant (internal link) | `Plant`       | Lookup → JollyRx_Plant_Vault (shows Node_ID) | Set server-side |
| Buyer Name       | `Buyer_Name`       | Single Line | Mandatory |
| Email            | `Email`            | Email       | Mandatory |
| Target Quantity  | `Target_Quantity`  | Number      | Mandatory |
| MOQ Check        | `MOQ_Check`        | Single Line | "OK" / "Below MOQ" (set server-side) |
| Source           | `Source`           | Single Line | Default "Zoho Commerce storefront" |
| Status           | `Status`           | Drop Down   | New / Contacted / Quoted / Closed (default New) |

Report **RFQ Inbox** (`All_Rfq_Inquiries`, definition in [`ds/rfq_report.ds`](ds/rfq_report.ds)) shows
Received, Node ID, Buyer, Email, Target Quantity, MOQ Check, **Plant (internal)** (the real plant name
through the lookup, visible only inside Creator) and Status.

## Workflows, functions and API (all deployed)

| File | Where it lives in Creator |
|------|---------------------------|
| [`deluge/01_plant_vault_validate.dg`](deluge/01_plant_vault_validate.dg) | Form workflow "Validate Node ID and leak guard": JollyRx Plant Vault → Created or Edited → Validations on form submission |
| [`deluge/02_commerce_sync_function.dg`](deluge/02_commerce_sync_function.dg) | Function `syncNode(int)` in namespace *Default* (`thisapp.syncNode`) |
| [`deluge/03_plant_vault_on_success.dg`](deluge/03_plant_vault_on_success.dg) | Form workflow "Sync masked node to Commerce": JollyRx Plant Vault → Created or Edited → Successful form submission |
| [`deluge/04_rfq_custom_api_function.dg`](deluge/04_rfq_custom_api_function.dg) | Function `logInquiry(...)` (*Default*), exposed as two Custom APIs (below) |
| [`deluge/05_rfq_on_success_notify.dg`](deluge/05_rfq_on_success_notify.dg) | Form workflow "Link plant and notify admin": RFQ Inquiry → Created → Successful form submission (RFQs typed into Creator directly) |
| [`deluge/06_sync_all_function.dg`](deluge/06_sync_all_function.dg) | Function `syncAll()`, a one-off backfill for the imported records |
| [`deluge/07_rfq_on_load.dg`](deluge/07_rfq_on_load.dg) | Form workflow "Hide internal fields on public form": RFQ Inquiry → Created → Load of the form |

Connection: `zohocommerce` (Zoho Commerce, OAuth), with *Connection Access* turned on for the Plant Vault app.

### Custom APIs (Microservices → Custom API), both Public Key, both calling `logInquiry`

| Name | Method | Endpoint | Used by |
|------|--------|----------|---------|
| RFQ Beacon | **GET** (query params) | `https://www.zohoapis.in/creator/custom/workvanshika3112/rfq_beacon?publickey=…` | The storefront popup |
| Log RFQ | POST (JSON) | `https://www.zohoapis.in/creator/custom/workvanshika3112/Log_RFQlog_rfq?publickey=…` | Server-to-server / curl |

Why there are two: Creator rejects **any** request that carries a browser `Origin` header with
`401 UNAUTHORIZED_CORS_REQUEST` (code 2945), and there is no domain allowlist. A `fetch(..., {mode:'no-cors'})`
GET sends no Origin header, so it goes through. The browser can't read the opaque reply, which is fine because
`logInquiry` validates everything on the server and only ever inserts.
