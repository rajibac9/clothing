/**
 * Dev tool: serve the derived fake ERP (tests/fixtures/erp-backend.js) over
 * HTTP so the whole app can run in BACKEND_MODE=erp without the real backend.
 * It is NOT the real backend; shapes are derived from the serializers.
 *
 * Usage: node scripts/fake-erp-server.mjs [port=8765]
 * Then:  BACKEND_MODE=erp DJANGO_API_BASE_URL=http://127.0.0.1:8765/api/v1/
 *        MEDIA_ORIGIN=http://127.0.0.1:8765 ERP_SERVICE_EMAIL=x ERP_SERVICE_PASSWORD=x
 *        ERP_TENANT_ID=11111111-1111-1111-1111-111111111111 STORE_HOSTS=closetnepal.com.np
 */

import { createServer } from "node:http";
import { createFakeErp } from "../tests/fixtures/erp-backend.js";

const port = Number(process.argv[2] ?? 8765);
const fake = createFakeErp();

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  // The fake answers absolute next-links on erp.test; rewrite them to this server.
  const url = `http://erp.test${req.url}`;
  const response = await fake.fetch(url, {
    method: req.method,
    headers: /** @type {Record<string, string>} */ (req.headers),
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  });
  const text = (await response.text()).replaceAll("http://erp.test", `http://127.0.0.1:${port}`);
  res.writeHead(response.status, { "Content-Type": "application/json" });
  res.end(text);
}).listen(port, "127.0.0.1", () => console.log(`fake ERP on http://127.0.0.1:${port}/api/v1/`));
