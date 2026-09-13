import { PackageSearch } from "lucide-react";

import { Card, CardBody } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/layout/PageHeader";

/**
 * Honest placeholder (Development Rule: state plainly what isn't built
 * rather than fake it). Phase 24's own inspection found no order-sync
 * engine behind `Store`/`StoreAPICredential` -- there is no backend
 * endpoint yet for a website order landing back in the ERP (spec
 * sections 39-41's flow). This screen exists so the navigation entry
 * isn't a dead link, and will start listing real orders the moment that
 * backend capability exists.
 */
export function EcommerceOrdersPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="E-commerce Orders" description="Orders placed on your connected websites." />
      <Card>
        <CardBody>
          <EmptyState
            icon={PackageSearch}
            title="Order sync isn't built yet"
            description="This project's e-commerce module currently covers store connections and API credentials only -- no backend order-sync engine exists yet to pull orders from a connected website into the ERP. This page will populate automatically once that capability ships."
          />
        </CardBody>
      </Card>
    </div>
  );
}
