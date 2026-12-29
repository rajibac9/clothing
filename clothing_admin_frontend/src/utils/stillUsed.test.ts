import { expect, it } from "vitest";

import { stillUsed } from "./stillUsed";

const rows = [{ id: 1, is_active: true }, { id: 2, is_active: false }, { id: 3 }];

it("leaves out what was removed", () => {
  expect(stillUsed(rows).map((r) => r.id)).toEqual([1, 3]);
  expect(stillUsed(undefined)).toEqual([]);
});

it("keeps the one the open record has, so that saving does not clear it", () => {
  expect(stillUsed(rows, 2).map((r) => r.id)).toEqual([1, 2, 3]);
});
