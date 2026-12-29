import { expect, test } from "vitest";

import type { Permission } from "@/types/roles";
import { permissionAreas } from "./permissionWords";

const p = (code: string): Permission => {
  const [module, resource, action] = code.split(".") as [string, string, string];
  return { code, name: `${action} ${resource}`, description: "", module, resource, action };
};
const ALL = ["settings.setting.view", "sales.order.cancel", "sales.order.view", "sales.credit_note.view", "newthing.box.open"].map(p);

test("the parts of the shop come in the order of the menu, and a new one is not lost", () => {
  expect(permissionAreas(ALL).map((a) => a.name)).toEqual(["Orders", "Settings", "Newthing"]);
});

test("looking comes before the rest", () => {
  expect(permissionAreas(ALL)[0]!.things[0]!.actions.map((a) => a.action)).toEqual(["view", "cancel"]);
});

test("a search looks in the words, not in the code", () => {
  expect(permissionAreas(ALL, "credit note").flatMap((a) => a.things.map((t) => t.name))).toEqual(["Credit note"]);
  expect(permissionAreas(ALL, "orders")).toHaveLength(1);
});
