#!/usr/bin/env node
/**
 * The site on the sandbox backend (up.mjs must be running), in its own build
 * folder so your .next is left alone.
 *   npm run dev:sandbox            http://localhost:3044
 *   npm run build:sandbox && npm run start:sandbox
 */

import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const REPO = resolve(import.meta.dirname, "../..");
const command = process.argv[2] ?? "dev";
const args = [join(REPO, "node_modules/next/dist/bin/next"), command, ...(command === "build" ? [] : ["-p", "3044"])];
const { status } = spawnSync(process.execPath, args, { cwd: REPO, stdio: "inherit", env: { ...process.env, NEXT_DIST_DIR: ".next-sandbox" } });
process.exit(status ?? 1);
