// Tests against the real backend (scripts/sandbox/up.mjs must be running):
//   npm run sandbox        in one terminal
//   npm run test:sandbox   in another
import { mergeConfig } from "vitest/config";
import base from "./vitest.config.mjs";

const config = mergeConfig(base, { test: { testTimeout: 30_000, fileParallelism: false } });
config.test.include = ["tests/sandbox/**/*.test.js"];
export default config;
