# AI Features: How They Work and What They Cost

_Last updated: 2026-11-20. These features are **under test** and not yet committed._

The photo-reading costs well under ₹1 per use. Each AI model photo costs about **₹4–5**, so a full 6-photo catalog set costs about **₹25–30**.

---

## 1. Where the AI code lives

| Part | File |
|---|---|
| Backend controller (all OpenAI calls) | `kwikkart_backend/public_app/controllers/aiScanCtrl.js` |
| Backend routes | `kwikkart_backend/public_app/routes/ecommerce.js` |
| App API calls | `src/api/endpoints/ecommerce.js` |
| Shopping list scan + Dress look (camera icon) | `src/features/ecommerce/screens/user/SearchScreen.jsx` |
| AI Product Test screen (✨ on Manage Products) | `src/features/ecommerce/screens/admin/AiProductTestScreen.jsx` |
| Shared image buttons | `src/features/ecommerce/components/AiImageActions.jsx` |

**The OpenAI key (`OPENAI_API_KEY`) is kept only in `kwikkart_backend/.env`.** Never put it in this app's `.env`, because react-native-dotenv bundles it into the APK, where anyone could extract it.

---

## 2. How the data is pulled out

### Step A: Reading the photo (model: `gpt-4o-mini`)

1. The app sends the photo (base64 JPEG, about 1600px) to our backend.
2. The backend sends it to OpenAI Chat Completions with:
   - a **system prompt** with the rules, for example "describe only what you can see; never guess sizes, prices, weights or expiry dates";
   - a **JSON schema** (`response_format: json_schema, strict: true`), which forces OpenAI to return exactly the fields we ask for, such as name, brand, colour, fabric, description, the category attribute fields, `is_product` and `category_matches`;
   - the image at **`detail: low`** for product autofill and dress look (cheap), or at **`detail: high`** for the shopping-list scan, which needs to read handwriting.
3. The backend cleans the result and sends it back to the app. It reports the tokens used as `tokens.input` and `tokens.output`.

Model can be changed with `OPENAI_SCAN_MODEL` in backend `.env` (default `gpt-4o-mini`).

### Step B: Making the model photo (model: `gpt-image-2`, image edit)

1. The backend sends the product photo plus a written prompt to `POST /v1/images/edits`, for example:
   > "Professional e-commerce fashion photo of an Indian model wearing the exact product shown… keep the colour, fabric, embroidery, print, border exactly… Full body, front view, plain light studio background."
2. Settings: `size 1024x1536`, `quality medium`, `output_format jpeg`, `compression 85`.
3. OpenAI returns a new image, which takes about 30 seconds.

Settings in backend `.env`:
- `OPENAI_LOOK_IMAGE_MODEL` (default `gpt-image-2`)
- `OPENAI_LOOK_IMAGE_QUALITY` (default `medium`; can be `low` / `medium` / `high`)

### Catalog set

The AI Product Test screen generates **6 photos** of the same product, one per view. It runs 2 at a time to stay within OpenAI's per-minute limit.

| View | Description |
|---|---|
| Front View | Full body, front, studio background |
| Side View | Full body, side profile |
| Back View | Full body, back |
| Everyday Casual | Simple bottoms, sandals, home/cafe background |
| Smart Casual | Jeans/trousers, sneakers, street background |
| Festive Look | Lehenga/skirt/palazzo, jewellery, festive decor |

---

## 3. Endpoints

| Endpoint | What it does | Model(s) |
|---|---|---|
| `POST /public_app/ecommerce/ai/scan-list` | Shopping list photo → item rows (English/Telugu/Hindi) | gpt-4o-mini (high detail) |
| `POST /public_app/ecommerce/ai/dress-look` | Dress photo → description + 1 model photo | gpt-4o-mini + gpt-image-2 |
| `POST /public_app/ecommerce/ai/product-autofill` | Product photo → filled product form | gpt-4o-mini (low detail) |
| `POST /public_app/ecommerce/ai/model-photo` | Product photo → 1 model photo (any view) | gpt-image-2 |

---

## 4. Cost per use

Converted at about ₹88 = $1.

| Feature | Model | Approx. cost |
|---|---|---|
| Product autofill | gpt-4o-mini, low detail | ~$0.001, about **₹0.10** |
| Shopping-list scan | gpt-4o-mini, high detail | ~$0.005, about **₹0.50** |
| Dress look description | gpt-4o-mini, low detail | about **₹0.10** |
| **One model photo** | gpt-image-2, medium, 1024×1536 | ~$0.041 output + ~$0.01 input photo, about **₹4–5** |
| **Full catalog set (6 photos)** | 6 × model photo | about **₹25–30** |
| Dress look (description + photo) | both | about **₹4.5–5** |

### What $10 of credit buys (approx.)
- ~200 single model photos, **or**
- ~33 full catalog sets, **or**
- thousands of autofills / list scans

### Effect of image quality

`low` is several times cheaper than `medium`, but the photos are less detailed. `high` costs several times more than `medium`. Change it with `OPENAI_LOOK_IMAGE_QUALITY`.

---

## 5. Caveats

- **The image prices come from third-party sites**, not OpenAI's own pricing page. OpenAI prices gpt-image-2 by tokens, so the exact cost varies a little per image. Check **Usage** on platform.openai.com after a few tests to see the real cost per photo.
- **The text-model costs are estimates** from gpt-4o-mini's standard rates. Product autofill returns real token counts (`tokens.input` / `tokens.output`), which you can check.
- Model photos are **AI previews, not real photos**. Sellers should check that each shot matches the product before using it.

## 6. Before release

- [ ] Point `src/config/config.js` back at `https://api.kwikkart.in/public_app`. It is currently the local backend `192.168.0.152:2407`.
- [ ] Rotate the OpenAI API key, because it was shared in chat.
- [ ] Commit backend AI work (normally on `staging`, then merge to `main`).
- [ ] Decide whether autofill or model photos move into the real Add Product page. Ask first; that page is deliberately untouched.

### Sources for pricing
- https://www.eesel.ai/blog/chatgpt-images-2-5-pricing
- https://apidog.com/blog/gpt-image-2-5-flare-vs-sunburst-vs-gpt-image-2/
- https://community.openai.com/t/gpt-image-2-output-pricing-calculator-online-and-in-your-code/1382699
- https://community.openai.com/t/openai-must-document-the-input-image-pricing-of-gpt-image-2-so-i-did/1382940
