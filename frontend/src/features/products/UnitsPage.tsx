import { unitsApi } from "@/api/services/products";
import { CatalogListPage } from "@/components/patterns/CatalogListPage";
import { PERMISSIONS } from "@/constants/permissions";
import type { Unit } from "@/types/products";

export function UnitsPage() {
  return (
    <CatalogListPage<Unit>
      title="Units"
      description="Units of measure used when tracking and selling stock."
      queryKey="units"
      permissionCreate={PERMISSIONS.unit.create}
      listFn={unitsApi.list}
      createFn={(payload) => unitsApi.create({ name: payload.name, code: payload.name.slice(0, 10).toUpperCase() })}
      extraColumns={[{ key: "code", header: "Code", render: (u) => u.code }]}
      emptyTitle="No units yet"
    />
  );
}
