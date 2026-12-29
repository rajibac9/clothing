# Practical AI for a small clothing shop (50 to 500 products)

All pages checked 2026-12-28. **[opened]** = I read the page, model card, file or licence itself. **[excerpt]** = I only saw a search summary of it; treat the number as unconfirmed. "My estimate" = arithmetic or judgement, not a source. Nothing was downloaded or installed (only model metadata, readmes and small config/result files were read).

## Ranked verdicts

### Takeaway
At this size, data and plain rules win in the shopper's browser; AI earns its keep offline, writing drafts and search words that a person approves. Nothing here needs an AI model on a shopper's phone.

| # | Idea | What it is | Licence | Running cost | Effort | Needs backend? | House rules | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | Search by plain rules, with Nepali and romanised words | Name, kind, collection, colour name, dye hex and keywords, with typo tolerance | Own code | 0 | M | No to start | Fits; a server page `?q=` works without JavaScript | **Adopt** |
| 2 | AI writes the search words, offline | A script drafts synonyms (English, Devanagari, romanised) per kind, colour and piece; a person approves; they land in `seo.keywords_ne` | API terms | Under $1 per 500 pieces | S | No: field already read | Fits (owner data) | **Adopt** |
| 3 | "Goes with this": owner's picks first, rules as filler | Owner lists 2 to 4 pieces; otherwise complementary kind, then colour distance | Own code | 0 | S to M | No (new key in `Product.metadata.storefront`); a picker in the ERP would be an ask | Fits; show as a rail or pair, not cards | **Adopt** |
| 4 | Draft product text and tags for owners | Vision model proposes English/Nepali description, pattern, neckline, sleeve; a person approves | API terms | About $0.001 (small model) to $0.02 (mid model) per piece | M | Script now; a button in the ERP is an ask | Fits if text only; never fabric, size, care or price | **Adopt as a script** |
| 5 | Photo quality check | Resolution, sharpness, cropped edge, front/back present | sharp, already installed | 0 | S | No | Fits; checks, never edits | **Adopt (rules, not AI)** |
| 6 | "Similar pieces" from image embeddings | Marqo-FashionSigLIP run offline; keep only 8 neighbours per piece | Apache-2.0 code and weights | 0 (laptop) or about $0.12 per 1,000 images (API) | M | No if stored in metadata; automatic updates need a job | Fits | **Adapt later**, from about 150 to 200 pieces |
| 7 | LLM reads a search only when rules find nothing | Small model turns "red jacket for a wedding" into filters | API terms | About $0.0002 per search | M | Needs a server key, rate limit, spend cap | Fits; must fall back to rules | **Later**, only if real searches show the need |
| 8 | Product feed (Merchant Center / ChatGPT / UCP) | One generated file of pieces | UCP and ACP specs Apache-2.0 | 0 | S to M | No | See try-on opt-out | **Later**, only for a shop that ships abroad |
| 9 | Styling chat | Chat that picks from the live catalogue | API terms | About $0.01 to $0.25 per chat | L | Yes: logs, limits, human hand-off | Possible, but WhatsApp already does it | **Later** (after hours only) |
| 10 | Search with a photo | Upload or snap, find the nearest piece | Apache-2.0 | 54 to 94 MB on the phone, or a photo upload | L | Yes if on server | Breaks the 150 KB budget if in browser | **Skip** |
| 11 | In-browser AI (Transformers.js, Chrome built-in) | Model runs on the phone | Apache-2.0 | 100 MB+ download, or unavailable on Android | L | No | Breaks weight budget | **Skip** |
| 12 | llms.txt | A file for AI crawlers | n/a | 0 | S | No | Fits | **Skip** |
| 13 | Agent checkout (ACP / UCP) | Agent buys in chat | Apache-2.0 | n/a | L | Yes | Orders are WhatsApp and cash | **Skip** |
| 14 | Virtual try-on | AI repaints the garment on a body | Mostly non-commercial | GPU | L | Yes | **Breaks** "never AI-made or altered" | **Skip** |

### Inferences
- Local finding that changes effort: the site already reads owner-edited JSON at `Product.metadata.storefront` (`src/lib/backend/erp/meta.js`), including `seo.keywords_ne` (max 12 per piece). New keys such as `goes_with: [slug]` or `similar: [slug]` can be added there **without a backend change**. An owner-friendly picker in the ERP would still be an ask.
- `ShelfPiece` (`src/lib/contracts.js`) has no colours today; search and "goes with" both need colour name and hex added to that list DTO.
- "Also on this rail" (`src/sections/rack/SameRail.jsx`) already does "same kind". So "similar" adds little at 52 pieces; "goes with" (a different kind) is the real gap.
- For the owner's wish for more colour: "browse by dye colour" from the hex already stored puts the clothes' own colour to work with no AI and no new colour token.

## 1. "Similar pieces" and "goes with this"

### Takeaway
Use the owner's picks plus category and colour rules now. If embeddings are wanted later, Marqo-FashionSigLIP is the one to pick: best measured, Apache-2.0, small enough for a laptop. Outfit-compatibility AI is not worth it here.

### Cited Findings
**Models, licences, sizes (weights checked on the model pages)**
- Marqo-FashionSigLIP: weights Apache-2.0, not gated, 203 M parameters, 813 MB full; ONNX image half alone 372 MB, int8 94 MB, q4f16 54 MB; ONNX text half int8 111 MB — [Marqo model page](https://huggingface.co/Marqo/marqo-fashionSigLIP) [opened]. Code repo Apache-2.0, last pushed 2024-09-20 — [GitHub](https://github.com/marqo-ai/marqo-FashionCLIP) [opened via API]. Vector length 768, image input 224 px — [config](https://huggingface.co/Marqo/marqo-fashionSigLIP/raw/main/open_clip_config.json) [opened].
- Marqo-FashionCLIP: Apache-2.0, 150 M parameters, 599 MB; int8 image half 87 MB — [model page](https://huggingface.co/Marqo/marqo-fashionCLIP) [opened].
- FashionCLIP: weights MIT, 151 M, 605 MB — [model page](https://huggingface.co/patrickjohncyh/fashion-clip); code MIT — [GitHub](https://github.com/patrickjohncyh/fashion-clip) [both opened].
- SigLIP 2 base: Apache-2.0, 375 M, 1,501 MB — [model page](https://huggingface.co/google/siglip2-base-patch16-224) [opened].
- DINOv3 ViT-S/16: custom licence, access must be requested; 21.6 M, 86 MB — [model page](https://huggingface.co/facebook/dinov3-vits16-pretrain-lvd1689m) [opened]. The licence is royalty-free and has no commercial ban, but asks for a "Built with DINOv3" notice when the materials or derivatives are distributed, forbids some uses, and Meta may change it — [DINOv3 licence, 2025-08-14](https://ai.meta.com/resources/models-and-libraries/dinov3-license/) [opened].

**Accuracy**
- Marqo's own table, text to image, 6 datasets: Recall@1 0.121 vs FashionCLIP2.0 0.077 vs plain SigLIP 0.111; category-to-product P@1 0.758 vs 0.681 vs 0.690 — [Marqo](https://huggingface.co/Marqo/marqo-fashionSigLIP) [opened; vendor figures].
- Independent test (single company author, Nov 2026), 7 encoders, 22,669 catalogue images: on identical items a shop photo finds the same garment in the top 10 in 75.7% of cases with Marqo-FashionSigLIP, the best of the seven. The training recipe matters as much as fashion tuning; lower-body garments are found at half the rate of tops — [The Photo Gap](https://arxiv.org/pdf/2611.41388) [opened]. SigLIP 2 and DINOv3 were not tested there.

**Do such rails sell?**
- Mercari replaced an old image model with a tuned SigLIP: +50% clicks, +14% conversion — [arXiv 2510.13359](https://arxiv.org/pdf/2510.13359) [excerpt]. VL-CLIP: +18.6% clicks, +15.5% add to cart — [arXiv 2507.17080](https://arxiv.org/pdf/2507.17080) [excerpt]. Both compare new AI with old AI at huge scale, not AI with no module or with rules.
- ASOS shows at least one outfit on 90% of eligible products (57% a year before), "a combination of studio curated and AI-powered" — [ASOS FY26 results](https://www.asosplc.com/media/duwjosx5/fy26-results-rns-final.pdf) [opened]. No sales figure is given for outfits.

**Outfit compatibility**
- Colour rules alone: a hand-set engine scored **below** chance on 17,316 Polyvore outfits (AUC 0.398; chance 0.5) and only 0.578 after tuning on real outfits; the author cites 0.84 AUC for a method using three dominant colours per garment — [huemi PR 63](https://github.com/hoferan/huemi/pull/63) [opened; one developer; colour came from item names and covered 31.3% of items].
- Learned models: 0.95 AUC and 69.24% fill-in-the-blank — [arXiv 2511.07573](https://arxiv.org/pdf/2511.07573) [excerpt]. Frozen small features: 43.39% vs 25% chance — [fitway](https://github.com/ktnguyenx/fitway-polyvore-fitb) [excerpt].
- The classic repo is BSD-3-Clause (code) — [fashion-compatibility](https://github.com/mvasil/fashion-compatibility) [opened via API]; I did not find a clear commercial licence for the Polyvore images.

### Inferences
- **Do learned models beat simple colour rules?** On Polyvore, yes, clearly. But Polyvore is 2017 Western, luxury-leaning styling, with nothing to say about kurtas, sarees or dhaka. No source compares either with an owner's picks. An owner choosing 3 partners for 100 pieces is an afternoon's work and carries real taste, so picks win here.
- Colour rules must be modest: use them to avoid clashes and to prefer neutrals, never to claim "matches perfectly". The huemi result shows textbook colour-wheel rules can be worse than random.
- Suggested rule order: owner's picks; then complementary kind (top with bottom, then shoes, then bag); in stock; then same collection; then dye-hex distance (neutral with colour first).
- Output size: 500 vectors of 768 are 1.5 MB as floats, 384 KB as int8. Do not ship them. Ship 8 neighbour slugs per piece inside the server-rendered page: no extra JavaScript.
- Why embeddings wait: with about 10 pieces per rail, category + colour + price already gives a sensible list. Gains start when one kind has 30+ pieces.
- An offline script does not know when an owner uploads a new photo. With no job queue in the ERP, neighbours go stale; new pieces must fall back to rules.
- Cut-outs on plain white or transparent ground suit these models (they are trained on catalogue images). Transparent files must be flattened first in a temporary copy; the shown photo is untouched.

### Gaps
- Laptop CPU time was not verified (no install allowed). My estimate: well under a few seconds an image, so minutes for 500 pieces with two photos each.
- No study found that measures "similar" or "goes with" rails in a shop under 500 products.

## 2. Search in plain language, English, Nepali and romanised Nepali

### Takeaway
A good word list beats a model here. Use AI offline to grow the list, and consider a small LLM only for searches that return nothing.

### Cited Findings
- Romanised Nepali is hard even for good models. An independent student benchmark (906 government documents, 211 test queries): keyword search 0.190 nDCG@10, multilingual E5 0.348, best mix 0.365. In its adaptive system, romanised queries scored only 0.110, and 0.216 with automatic transliteration switched **off** — [benchmark](https://github.com/KKusumshrestha/Nepali-Multi-Script-Retrieval-Benchmark), [summary file](https://raw.githubusercontent.com/KKusumshrestha/Nepali-Multi-Script-Retrieval-Benchmark/main/results/evaluation_summary.csv), [per-script file](https://raw.githubusercontent.com/KKusumshrestha/Nepali-Multi-Script-Retrieval-Benchmark/main/results/per_script_ablation.csv) [opened]. Its data are CC BY-NC 4.0: do not reuse.
- A Nepali-tuned embedder does much better on romanised single words, 0.935 nDCG@10 vs 0.592 for BGE-M3 and 0.521 for E5-large; Apache-2.0, 744 M parameters, 1,489 MB, vectors 768/512/256 — [ngo-nepali-embed-v1](https://huggingface.co/nepalgetonline/ngo-nepali-embed-v1) [opened; author's own tests, on words not shop searches].
- Other text models: multilingual-e5-small MIT, 118 M, 118 MB int8 — [page](https://huggingface.co/intfloat/multilingual-e5-small); BGE-M3 MIT, 2.27 GB — [page](https://huggingface.co/BAAI/bge-m3); EmbeddingGemma 2 Apache-2.0, 1,489 MB — [page](https://huggingface.co/google/embeddinggemma-2); the older EmbeddingGemma 300M is under the Gemma licence and gated — [page](https://huggingface.co/google/embeddinggemma-300m) [all opened].
- Romanised Nepali has no standard spelling — [arXiv 2611.12628](https://arxiv.org/pdf/2611.12628) [excerpt].
- Query rewriting by an LLM in a real trial: +2.9% sales, +1.1% conversion, +2.0% clicks, across 1,849,382 shoppers on one cross-border platform — [arXiv 2510.12049](https://arxiv.org/html/2510.12049v3) [opened]. Personalised search at ASOS: +140 bps conversion — [ASOS FY26](https://www.asosplc.com/media/duwjosx5/fy26-results-rns-final.pdf) [opened]. Both have vast catalogues; small shops should expect less.
- Prices per million tokens: Claude Haiku 5.5 $0.10 in / $0.50 out; Sonnet 5.6 $2 / $10; batch half price; no free tier, minimum credit purchase $5 — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing) [opened]. Gemini 3.5 Flash-Lite $0.30 / $2.50; 3.1 Flash-Lite $0.25 / $1.50; 2.5 Flash-Lite $0.10 / $0.40; free tier exists but **its data are used to improve Google's products**; paid tier is not. Embedding 2: $0.20 per million text tokens, $0.00012 per image — [Gemini pricing](https://aistudio.google.com/docs/pricing) [opened].
- In the browser: Transformers.js 4.3.2 is Apache-2.0 — [npm](https://registry.npmjs.org/@huggingface/transformers/latest). Its web script is 456 KB minified and its WebAssembly runtime 14 to 28 MB before compression, before any model — [file list](https://data.jsdelivr.com/v1/packages/npm/@huggingface/transformers@4.3.2?structure=flat) [opened].
- Chrome's built-in language model does not run on Chrome for Android or iOS; it needs 22 GB free disk and more than 4 GB of video memory (or 16 GB RAM and 4 cores), and supports English, Spanish, Japanese, German and French, not Nepali. On Android, the Language Detector is available from Chrome 157 and the Translator from 161 on supported devices — [Chrome docs, updated 2026-12-02](https://developer.chrome.com/docs/ai/get-started) [opened].

### Inferences
- **"Red jacket for a wedding"** needs three small lists, not a model: colours (red, rato, रातो), kinds (jacket, coat), occasions (wedding, bihe, बिहे). Dye hex covers "maroon" and "wine" as near-red. A native speaker must check the lists.
- Occasion is missing data. No model can honestly know what is "for a wedding" unless the shop says so; let the owner tag it.
- Cost of the LLM fallback on Haiku 5.5 with 1,500 tokens in and 100 out: $0.0002 a search, $2 per 10,000; Sonnet 5.6 $0.004, $40 per 10,000 (my arithmetic).
- Fallback design: rules answer at once; only a zero-result search calls the model, with a short timeout (about 2 s); it may return only values from the shop's own lists (kind, colour, size, price range); the page shows the reading as removable filters ("Red, Jackets"). On any failure show nearest kinds and the WhatsApp link. Cache by query text.
- Best cheap loop: keep a private, anonymous count of searches with no result, and approve new words monthly. That needs a place to store counts (backend ask); until then the owner can only guess.

### Gaps
- Latency was not measured for any provider from Nepal. Whether each provider bills cards issued in Nepal was not checked.
- Haiku 5.5 and Gemini Flash-Lite were not tested on romanised Nepali; no independent shop-search benchmark exists that I could find.
- OpenAI's small-model prices could not be read from its [pricing page](https://developers.openai.com/api/docs/pricing) in this session.

## 3. Search with a photo

### Takeaway
Skip. Accuracy falls most on real phone photos, the phone download breaks the budget, and shoppers can already send a photo to the shop on WhatsApp.

### Cited Findings
- On the same garments, the best model drops from 75.7% to 50.5% (top 10) when the photo comes from a shopper instead of a catalogue; other models lose 29 to 45 points. Cropping to the garment wins back about a quarter of the gap — [The Photo Gap](https://arxiv.org/pdf/2611.41388) [opened].
- On-device size: 54 to 94 MB for the image half of the best model — [Marqo files](https://huggingface.co/Marqo/marqo-fashionSigLIP/tree/main) — plus the 14 to 28 MB runtime — [Transformers.js files](https://data.jsdelivr.com/v1/packages/npm/@huggingface/transformers@4.3.2?structure=flat) [opened].
- Zalando lists finding similar items from uploaded photos among common Assistant requests — [Zalando, 2026-11-11](https://corporate.zalando.com/en/technology/conversational-tool-lifestyle-agent-how-zalando-assistant-has-grown) [opened].

### Inferences
- With 500 pieces a shopper's exact garment is almost never in stock; the honest answer is "nearest kind and colour", which two taps on filters give.
- A server version would receive photos of people, sometimes at home: consent, deletion and cost duties for little gain.
- Cheap alternative: a line in search, "Have a photo? Send it to us on WhatsApp." The shopper attaches it by hand; a chat link can only prefill text (from memory, not checked).

### Gaps
- No numbers found for photo search in a small shop.

## 4. Styling assistant chat

### Takeaway
Big retailers report heavy use but almost no controlled sales proof. The best trial shows chat helps when **nobody else answers**. Here a person answers on WhatsApp, so build this only for closed hours, and later.

### Cited Findings
- Strongest evidence: a pre-sale chatbot raised conversion 21.7% (+1.31 points) and sales 16.3% among 44,614 shoppers. The control group saw an automatic "service unavailable" notice. AI plus a human hand-off raised sales 25% over no service — [arXiv 2510.12049](https://arxiv.org/html/2510.12049v3) [opened; 2023 to 2024, one platform].
- Zalando: 22 million visitors to the Assistant in 2026; over two questions per chat; 40% start from a suggested prompt; showing pieces in the shopper's size first raised add to cart 4% in an A/B test. No conversion figure for the Assistant and no mention of errors — [Zalando, 2026-11-11](https://corporate.zalando.com/en/technology/conversational-tool-lifestyle-agent-how-zalando-assistant-has-grown) [opened].
- Amazon credits Rufus with nearly $12 billion annualised incremental sales for 2025, with no public method; the 60% higher purchase rate is users vs non-users, so shoppers already keen to buy may explain it — [ppc.land](https://ppc.land/amazons-ai-shopping-assistant-drove-12-billion-in-sales-for-2025/), [cosupport.ai](https://cosupport.ai/articles/amazon-rufus) [excerpt]. A widely repeated "32% accuracy" figure had no traceable study: do not cite it.
- Ralph Lauren: no conversion, usage or sales figure for Ask Ralph; only that over half of use is outfit or styling help — [AIM Media House](https://aimmediahouse.com/ai-retail/ralph-laurens-earnings-call-just-confirmed-ask-ralph-is-central-to-its-ai-strategy), [Q3 FY26 call](https://www.fool.com/earnings/call-transcripts/2026/02/05/ralph-lauren-rl-q3-2026-earnings-call-transcript/) [excerpt].
- ASOS: its **service** assistant handled 4 million conversations, nearly two in three resolved without a person. No sales figure for its AI Stylist. Group conversion fell 20 bps in the year — [ASOS FY26](https://www.asosplc.com/media/duwjosx5/fy26-results-rns-final.pdf) [opened].
- Failures: a car dealer's bot was talked into "agreeing" to sell a car for $1 — [GenAI Security Lab](https://genaisecuritylab.com/incidents/chevrolet-dealer-chatbot-1-dollar) [excerpt]. Lenovo's bot turned one 400-character prompt into script injection and stolen staff session cookies (researcher demonstration, fixed) — [Security Boulevard](https://securityboulevard.com/2025/08/flaw-in-too-trusting-lenovo-chatbot-could-have-let-hackers-in/) [excerpt].

### Inferences
- Cost, my arithmetic: 500 pieces at about 40 tokens each fit in the prompt (20,000 tokens). Five turns, uncached: $0.011 on Haiku 5.5, $0.23 on Sonnet 5.6. Prompt caching cuts most of that. Per 1,000 chats: about $11 or $230 at most. Abuse, not normal use, is the budget risk.
- **Smallest safe design, if ever built:**
  1. The model returns only data: up to 3 piece ids and one short reason each. Code drops ids not in the live catalogue.
  2. Name, price, size and stock are drawn by the site from live data, never written by the model.
  3. No tools that change anything; no discounts, delivery promises, fabric or fit claims.
  4. Reply shown as plain text, never as HTML; no links or images from the model.
  5. Limits per visitor and a hard monthly spend cap; at the cap, show WhatsApp.
  6. Say plainly it is AI; a "Talk to the shop" button always visible.
  7. No names, phones or photos sent; use a paid tier that does not train on inputs.
- Prompt injection cannot be fully filtered out; the design above keeps the worst case to a silly suggestion.
- A no-AI version gives much of the value: three questions (who, what occasion, what colour) that end in a filtered rail.

### Gaps
- No independent accuracy test of Zalando, Rufus, ASOS or Ask Ralph found. No small-shop results found.

## 5. Virtual try-on

### Takeaway
Skip. It repaints the garment, which breaks the house rule, and most open models may not be used commercially.

### Cited Findings
- Non-commercial weights (CC BY-NC-SA 4.0): [CatVTON](https://huggingface.co/zhengchong/CatVTON), [IDM-VTON](https://huggingface.co/yisol/IDM-VTON), [OOTDiffusion](https://huggingface.co/levihsu/OOTDiffusion) [all opened].
- Newer and permissive on paper: FASHN VTON 1.5, Apache-2.0, 972 M parameters, 1.9 GB — [model page](https://huggingface.co/fashn-ai/fashn-vton-1.5) [opened]. But its human parser carries NVIDIA's SegFormer licence — [parser page](https://huggingface.co/fashn-ai/fashn-human-parser) — which allows use "non-commercially" only — [licence text](https://raw.githubusercontent.com/NVlabs/SegFormer/master/LICENSE) [opened]. So it is **not cleanly commercial**. That the pipeline downloads this parser by default is [excerpt].
- Leffa is MIT (7.2 GB per try-on checkpoint) — [model page](https://huggingface.co/franciszzj/Leffa) [opened]; a tracker advises checking the base models it loads. FitDiT, Voost, MagicTryOn and others are non-commercial; OmniTry needs a non-commercial FLUX model and 28 GB of video memory — [licence tracker, checked 2026-10-19](https://github.com/XQ0820/open-virtual-try-on-models) [opened].
- Google's photo-upload try-on works in 18 countries; Nepal is not one, India is — [Merchant help](https://support.google.com/merchants/answer/16159685) [excerpt]. Google's reported wording: the image "doesn't indicate fit, suggest a size" — [tailortalk quoting Google](https://tailortalk.ai/blogs/virtual-try-on-for-fashion-brands) [excerpt].
- For balance: ASOS says its tests showed higher conversion and revenue per customer and "a directional reduction in returns", with no numbers — [ASOS FY26](https://www.asosplc.com/media/duwjosx5/fy26-results-rns-final.pdf) [opened].

### Inferences
- **Conflicts, stated plainly:** house rule "garment photos are never AI-made or altered"; repo law 7 ("AI makes rooms… never a garment"); and honesty, since the picture suggests a fit it cannot know. Changing this needs the owner to change the law, not a workaround.
- A hidden conflict: if a shop ever sends a product feed for shoppers abroad, Google may add its try-on to those listings by default. The shop would need to ask support to opt out [excerpt].
- Lawful substitutes for "will it suit me?": a real size chart, the model's height and the size worn, a real on-body photo or short clip, and exchange terms.

### Gaps
- I could not open the try-on accuracy benchmark ([OpenVTON-Bench](https://arxiv.org/pdf/2601.22725), file too large), so I give no figures for lost logos, prints or texture.

## 6. AI that helps the owner (back office)

### Takeaway
This is the best use of AI here: it costs cents and mistakes are caught by a person. Drafts only, text only.

### Cited Findings
- Better descriptions sell: AI-written descriptions raised sales 2.1% across 4,772,937 shoppers, and 6.1% where the original had under 50 words; no significant gain for longer originals — [arXiv 2510.12049](https://arxiv.org/html/2510.12049v3) [opened].
- Tagging is useful but not trustworthy. Zero-shot test, 5,000 images (scores are F1, 0 to 1): shape, including neckline and sleeve length: 0.57 (Gemini 2.5 Flash-Lite) to 0.70 (2.5 Pro); pattern 0.42 to 0.56; **fabric 0.36 to 0.52, the worst**. Models invent a value when the attribute does not apply (mean 0.247 on "not applicable"). Real cost for 5,000 images: $2.91 (2.5 Flash-Lite), $6.79 (GPT-5 Nano), $64.43 (2.5 Pro) — [arXiv 2601.15711](https://arxiv.org/html/2601.15711v1) [opened; 2025 models].
- Nepali quality varies a lot. English to Nepali, weighted errors per 1,000 words: GPT-5.5 19.8, Claude Fable 5 20.1, Gemini 3.5 Flash 35.6, Claude Sonnet 5 46.5, GPT-4.1 66.6 — [Intento 2026](https://inten.to/state-of-translation-automation/languages/english-to-nepali-translation.html) [opened; judged by three LLMs, only 3,034 words].
- Image cost on Claude: one token per 28 x 28 px block, so 1000 x 1000 px is 1,296 tokens — [Claude vision docs](https://platform.claude.com/docs/en/build-with-claude/vision) [opened].

### Inferences
- **Cost per product** (two photos at 1000 px, 1,000 tokens of instructions, 1,500 out for both languages; my arithmetic from the prices above):

| Model | Per product | 500 products | 500 in batch |
|---|---|---|---|
| Claude Haiku 5.5 | $0.0011 | $0.55 | $0.28 |
| Claude Sonnet 5.6 | $0.022 | $11.09 | $5.55 |

  Nepali script uses more tokens than English, and any thinking tokens add more, so allow double.
- At these prices choose for Nepali quality, not price. Even the best score is roughly one error per 50 words, so a Nepali reader must approve every text.
- Working flow without backend change: a script reads the catalogue, writes a review sheet (photo, draft, blank "approved" column); only approved rows are pasted into the ERP. Later ask: a "Suggest" button in the ERP product form that fills an unsaved draft.
- Never let AI fill: fabric composition, weight, origin, care, size, fit, price, stock, or "handmade"-type claims. The owner types those from the label.
- **Where rules beat AI:** alt text (a template from data, "Black cotton kurta, front", is right every time); colour (the dye hex and name are already stored); photo checks. sharp, already installed, returns sharpness and dominant colour (`node_modules/sharp/lib/index.d.ts`), and `scripts/cutout-check.mjs` already checks cut-outs. Extend that with minimum size, blur and "garment touches the edge".

### Gaps
- No accuracy figures for Haiku 5.5, Gemini 3.x or GPT-6-era models on fashion tags; none for South Asian garments. Test on 30 of the shop's own pieces first.
- Terms on who owns or may publish generated text were not reviewed.

## 7. AI shopping agents and being found

### Takeaway
Keep the structured data and crawlable pages already built; that is enough. Feeds and agent checkout are mostly closed to a Nepal-only shop today.

### Cited Findings
- **llms.txt:** Google says you do not need AI text files and that Search ignores them; structured data is not required for its AI features but still recommended for rich results — [Google's AI guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) [opened]. Ahrefs (137,210 domains, May 2026): about 97% of such files were not requested that month — via [LetsLaunch](https://letslaunch.today/blog/llms-txt-does-it-work-2026) [excerpt].
- **Merchant Center in Nepal, sources conflict inside Google itself:** Nepal and NPR are **not** in the supported countries and currencies table — [Google help 160637](https://support.google.com/merchants/answer/160637?hl=en) [opened]. Nepal **is** in the list for local inventory *ads* (paid), and **not** in the list for *free* local listings — [Google help 14615117](https://support.google.com/merchants/answer/14615117?hl=en) [opened]. A local blog's October check also found no Nepal support — [arjankc](https://arjankc.com.np/blog/google-merchant-center-nepal-2026/) [excerpt].
- **ChatGPT:** shopping is live only for users in the US; OpenAI is moving away from Instant Checkout, and purchases finish on the merchant's own site; no fee on purchases — [chatgpt.com/merchants](https://chatgpt.com/merchants) [opened].
- **Agentic Commerce Protocol:** Apache-2.0, repo last pushed 2026-07-18 — [GitHub](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol) [opened via API].
- **Universal Commerce Protocol:** Apache-2.0, pushed 2026-12-22 — [GitHub](https://github.com/Universal-Commerce-Protocol/ucp) [opened via API]. It needs a Merchant Center account and feeds — [Google UCP docs](https://developers.google.com/merchant/ucp) [opened]. Reported open for the US, Canada and Australia only — [UCP France](https://universalcommerceprotocol.fr/en/resources/google-ucp-checkout-country-availability/) [excerpt].

### Inferences
- For a Nepal-only, cash-on-delivery shop, agent checkout has no route today: no supported country, no online payment, no public order API.
- Already right: JSON-LD, sitemap, server-rendered pages, and a robots file that allows all crawlers on live stores (`src/lib/seo.js`). Keep price, stock, sizes and return terms in both the HTML and the JSON-LD.
- A feed is a small generated route. Build it only when a shop really ships to a supported country, and read section 5's try-on note first.

### Gaps
- Whether a Nepal-registered business may open a Merchant Center account to sell abroad was not verified. Neither UCP's country list nor ACP's current version was confirmed on an official page.
