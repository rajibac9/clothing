import { brandsApi } from "@/api/services/products";
import { CatalogListPage } from "@/components/patterns/CatalogListPage";
import { PERMISSIONS } from "@/constants/permissions";

export function BrandsPage() {
  return (
    <CatalogListPage
      title="Brands"
      description="The brands carried across your catalog."
      queryKey="brands"
      permissionCreate={PERMISSIONS.brand.create}
      permissionUpdate={PERMISSIONS.brand.update}
      listFn={brandsApi.list}
      createFn={brandsApi.create}
      updateFn={brandsApi.update}
      removeFn={brandsApi.remove}
      emptyTitle="No brands yet"
    />
  );
}
