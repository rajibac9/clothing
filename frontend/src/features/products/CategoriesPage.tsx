import { categoriesApi } from "@/api/services/products";
import { CatalogListPage } from "@/components/patterns/CatalogListPage";
import { PERMISSIONS } from "@/constants/permissions";

export function CategoriesPage() {
  return (
    <CatalogListPage
      title="Categories"
      description="Organize your products into browsable groups."
      queryKey="categories"
      permissionCreate={PERMISSIONS.category.create}
      permissionUpdate={PERMISSIONS.category.update}
      permissionDelete={PERMISSIONS.category.delete}
      listFn={categoriesApi.list}
      createFn={categoriesApi.create}
      updateFn={categoriesApi.update}
      removeFn={categoriesApi.remove}
      emptyTitle="No categories yet"
    />
  );
}
