#!/usr/bin/env node
/**
 * Runs the real Django backend and its worker against a throwaway database, so
 * the `storefront` and `erp` drivers are tested on true responses
 * (docs/BACKEND_INTEGRATION.md §3, §4). Emails land in .sandbox/mail as files.
 *
 * Nothing in ../clothing/backend is written: the database cluster, media and
 * generated passwords live in .sandbox/ (git-ignored), on ports of their own.
 * Your own PostgreSQL server and databases are not touched.
 *
 *   npm run sandbox             start it (first run migrates and seeds, about a minute)
 *   npm run sandbox -- --fresh  rebuild the data first
 *
 * Then, in another terminal: npm run dev:sandbox, or npm run test:sandbox.
 * Needs: PostgreSQL's binaries (PG_BIN, or the newest under Program Files, or
 * on PATH) and the backend's own virtualenv. Stop with Ctrl+C.
 */

import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

const HERE = import.meta.dirname;
const REPO = resolve(HERE, "../..");
const BACKEND = resolve(REPO, "../clothing/backend");
const DIR = join(REPO, ".sandbox");
const DB_PORT = "5544";
const API_PORT = "8044";
const win = process.platform === "win32";
const PYTHON = join(BACKEND, win ? "venv/Scripts/python.exe" : "venv/bin/python");

function pgBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const root = "C:/Program Files/PostgreSQL";
  if (!win || !existsSync(root)) return "";
  const newest = readdirSync(root).filter((v) => /^\d+$/.test(v)).sort((a, b) => Number(b) - Number(a))[0];
  return newest ? join(root, newest, "bin") : "";
}
const PG = pgBin();

/** @param {string} cmd @param {string[]} args @param {import("node:child_process").SpawnSyncOptions} [opts] */
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts });
  if (r.status !== 0) {
    console.error(`✗ ${cmd} ${args.join(" ")}\n${r.stdout ?? ""}${r.stderr ?? r.error ?? ""}`);
    stop(1);
  }
  return String(r.stdout);
}
const pg = (/** @type {string} */ name) => (PG ? join(PG, name) : name);
const DATA = join(DIR, "pg");

let stopping = false;
/** @param {number} code */
function stop(code) {
  if (stopping) return;
  stopping = true;
  if (existsSync(join(DATA, "postmaster.pid"))) spawnSync(pg("pg_ctl"), ["-D", DATA, "-m", "immediate", "stop"], { stdio: "ignore" });
  process.exit(code);
}

if (!existsSync(PYTHON)) {
  console.error(`✗ backend virtualenv not found: ${PYTHON}`);
  process.exit(1);
}

const secretsFile = join(DIR, "secrets.json");
if (process.argv.includes("--fresh") && existsSync(DIR)) {
  if (existsSync(join(DATA, "postmaster.pid"))) spawnSync(pg("pg_ctl"), ["-D", DATA, "-m", "immediate", "stop"], { stdio: "ignore" });
  rmSync(DIR, { recursive: true, force: true });
}
const fresh = !existsSync(join(DIR, "storefront.env"));
if (fresh) rmSync(DIR, { recursive: true, force: true }); // a half-made one
mkdirSync(DIR, { recursive: true });
if (fresh) writeFileSync(secretsFile, JSON.stringify({ django: randomBytes(40).toString("hex"), owner: `Own-${randomBytes(12).toString("hex")}`, bot: `Bot-${randomBytes(12).toString("hex")}`, webhook: randomBytes(24).toString("hex") }));
const secrets = JSON.parse(readFileSync(secretsFile, "utf8"));

if (fresh) run(pg("initdb"), ["-D", DATA, "-U", "sandbox", "--auth=trust", "-E", "UTF8", "--locale=C", "--no-sync"]);
if (!existsSync(join(DATA, "postmaster.pid"))) {
  run(pg("pg_ctl"), ["-D", DATA, "-w", "-l", join(DIR, "pg.log"), "-o", `-p ${DB_PORT} -c listen_addresses=127.0.0.1 -c fsync=off`, "start"], { stdio: "ignore" });
}

const env = {
  ...process.env,
  DJANGO_SETTINGS_MODULE: "sandbox_settings",
  PYTHONPATH: [HERE, BACKEND].join(delimiter),
  PYTHONDONTWRITEBYTECODE: "1",
  PYTHONUTF8: "1",
  SANDBOX_DIR: DIR,
  SANDBOX_OWNER_PASSWORD: secrets.owner,
  SANDBOX_BOT_PASSWORD: secrets.bot,
  DJANGO_SECRET_KEY: secrets.django,
  DJANGO_DEBUG: "True",
  DJANGO_ALLOWED_HOSTS: "localhost,127.0.0.1",
  DJANGO_LOG_LEVEL: "WARNING",
  STOREFRONT_REVALIDATE_SECRET: secrets.webhook,
  SANDBOX_TENANT: "",
  POSTGRES_DB: "sandbox",
  POSTGRES_USER: "sandbox",
  POSTGRES_PASSWORD: "sandbox",
  POSTGRES_HOST: "127.0.0.1",
  POSTGRES_PORT: DB_PORT,
};
const manage = (/** @type {string[]} */ ...args) => run(PYTHON, [join(BACKEND, "manage.py"), ...args], { cwd: DIR, env });

if (fresh) {
  run(pg("createdb"), ["-h", "127.0.0.1", "-p", DB_PORT, "-U", "sandbox", "sandbox"]);
  console.log("▸ migrating the throwaway database");
  manage("migrate", "--no-input", "-v", "0");
  for (const c of ["seed_rbac", "seed_units", "seed_currencies"]) manage(c);
  console.log("▸ seeding Closet Nepal");
  const line = run(PYTHON, [join(HERE, "seed.py")], { cwd: DIR, env }).split("\n").find((l) => l.startsWith("SANDBOX "));
  const seeded = JSON.parse(String(line).slice(8));
  writeFileSync(
    join(DIR, "erp.env"),
    [
      "BACKEND_MODE=erp",
      "STORE_HOSTS=closet-nepal.test",
      "DEV_HOST_OVERRIDE=closet-nepal.test",
      `DJANGO_API_BASE_URL=http://127.0.0.1:${API_PORT}/api/v1`,
      `MEDIA_ORIGIN=http://127.0.0.1:${API_PORT}`,
      `ERP_SERVICE_EMAIL=${seeded.email}`,
      `ERP_SERVICE_PASSWORD=${secrets.bot}`,
      `ERP_TENANT_ID=${seeded.tenant}`,
      `REVALIDATE_SECRET=${secrets.webhook}`,
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(DIR, "storefront.env"),
    [
      "BACKEND_MODE=storefront",
      `STORE_CREDENTIALS_MAP='${JSON.stringify({ [seeded.host]: { key: seeded.key, tenant: seeded.tenant } })}'`,
      `DEV_HOST_OVERRIDE=${seeded.host}`,
      `DJANGO_API_BASE_URL=http://127.0.0.1:${API_PORT}/api/v1`,
      `MEDIA_ORIGIN=http://127.0.0.1:${API_PORT}`,
      `REVALIDATE_SECRET=${secrets.webhook}`,
      "",
    ].join("\n"),
  );
  console.log(`▸ ${seeded.products} products`);
}

// the shop whose QR payments go to the Fonepay on this computer: see sandbox_settings.py
env.SANDBOX_TENANT = /^ERP_TENANT_ID=(.+)$/m.exec(readFileSync(join(DIR, "erp.env"), "utf8"))?.[1] ?? "";
if (!fresh) manage("migrate", "--no-input", "-v", "0"); // the backend may have grown since

const server = spawn(PYTHON, [join(BACKEND, "manage.py"), "runserver", "--noreload", `127.0.0.1:${API_PORT}`], { cwd: DIR, env, stdio: "inherit" });
const worker = spawn(PYTHON, [join(BACKEND, "manage.py"), "storefront_worker"], { cwd: DIR, env, stdio: "inherit" });
// a courier that never sends a rider: see sandbox_settings.py
const courier = spawn(PYTHON, [join(BACKEND, "apps/shipping/tests/fake_courier.py"), "8045"], { cwd: DIR, env, stdio: "inherit" });
const bank = spawn(PYTHON, [join(BACKEND, "apps/payments/tests/fake_fonepay.py"), "8046"], { cwd: DIR, env, stdio: "inherit" });
const helpers = [worker, courier, bank];
server.on("exit", (code) => { helpers.forEach((h) => h.kill()); stop(code ?? 0); });
for (const s of /** @type {const} */ (["SIGINT", "SIGTERM"])) process.on(s, () => { helpers.forEach((h) => h.kill()); server.kill(); stop(0); });
console.log(`✓ backend sandbox on http://127.0.0.1:${API_PORT} (settings for the site: .sandbox/storefront.env)`);
