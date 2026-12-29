import { PageHeader } from "@/components/layout/PageHeader";
import { StoresPanel } from "@/features/settings/StoresPanel";

export function EcommerceStoresPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Stores" description="Websites connected to this business." />
      <StoresPanel />
    </div>
  );
}
