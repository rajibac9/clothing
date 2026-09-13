import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Package, Pencil } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { productsApi } from "@/api/services/products";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { formatDateTime, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [tab, setTab] = useState("overview");
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  const { data: product, isLoading } = useQuery({
    queryKey: ["products", id],
    queryFn: () => productsApi.get(id!),
  });

  const toggleActive = useMutation({
    mutationFn: () => (product?.status === "active" ? productsApi.deactivate(id!) : productsApi.activate(id!)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["products", id] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      setConfirmDeactivate(false);
      push({ variant: "success", title: "Product status updated" });
    },
  });

  if (isLoading || !product) return <FullPageSpinner />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={product.name}
        breadcrumbs={[{ label: "Products", to: "/app/products" }, { label: product.name }]}
        action={
          <>
            <Can code={PERMISSIONS.product.update}>
              <Button variant="outline" onClick={() => navigate(`/app/products/${id}/edit`)}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            </Can>
            <Can code={PERMISSIONS.product.activate}>
              <Button
                variant={product.status === "active" ? "outline" : "primary"}
                onClick={() => (product.status === "active" ? setConfirmDeactivate(true) : toggleActive.mutate())}
              >
                {product.status === "active" ? "Deactivate" : "Activate"}
              </Button>
            </Can>
          </>
        }
      />

      <div className="flex items-center gap-4">
        {product.primary_image ? (
          <img src={product.primary_image.image_url} alt="" className="h-16 w-16 rounded-lg object-cover" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-slate-100">
            <Package className="h-6 w-6 text-slate-400" />
          </div>
        )}
        <div>
          <p className="text-sm text-slate-500">{product.sku}</p>
          <Badge status={statusVariant(product.status)}>{product.status}</Badge>
        </div>
      </div>

      <Tabs
        items={[
          { key: "overview", label: "Information" },
          { key: "pricing", label: "Pricing" },
          { key: "images", label: "Images", count: product.images.length },
          { key: "attributes", label: "Attributes", count: product.attributes.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "overview" && (
        <Card>
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="SKU" value={product.sku} />
            <Field label="Barcode" value={product.barcode || "-"} />
            <Field label="Product Type" value={product.product_type} />
            <Field label="Has Variants" value={product.has_variants ? "Yes" : "No"} />
            <Field label="Created" value={formatDateTime(product.created_at)} />
            <Field label="Last Updated" value={formatDateTime(product.updated_at)} />
            <div className="sm:col-span-2">
              <Field label="Description" value={product.description || "No description provided."} />
            </div>
          </CardBody>
        </Card>
      )}

      {tab === "pricing" && (
        <Card>
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {product.cost_price !== undefined && <Field label="Cost Price" value={formatMoney(product.cost_price)} />}
            <Field label="Selling Price" value={formatMoney(product.selling_price)} />
            <Field label="Compare-at Price" value={product.compare_at_price ? formatMoney(product.compare_at_price) : "-"} />
            <Field label="Tax Inclusive" value={product.tax_inclusive ? "Yes" : "No"} />
          </CardBody>
        </Card>
      )}

      {tab === "images" && (
        <Card>
          <CardBody>
            {product.images.length === 0 ? (
              <p className="text-sm text-slate-500">No images uploaded yet.</p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {product.images.map((img) => (
                  <div key={img.id} className="relative">
                    <img src={img.image_url} alt={img.alt_text} className="aspect-square w-full rounded-lg object-cover" />
                    {img.is_primary && (
                      <span className="absolute left-1 top-1 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] text-white">
                        Primary
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "attributes" && (
        <Card>
          <CardBody>
            {product.attributes.length === 0 ? (
              <p className="text-sm text-slate-500">No attributes assigned.</p>
            ) : (
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {product.attributes.map((a) => (
                  <div key={a.attribute_code}>
                    <dt className="text-xs uppercase tracking-wide text-slate-400">{a.attribute_name}</dt>
                    <dd className="text-sm text-slate-800">{String(a.value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </CardBody>
        </Card>
      )}

      <ConfirmDialog
        open={confirmDeactivate}
        title="Deactivate product?"
        description={`"${product.name}" will no longer be available for sale until reactivated.`}
        confirmLabel="Deactivate"
        loading={toggleActive.isPending}
        onConfirm={() => toggleActive.mutate()}
        onCancel={() => setConfirmDeactivate(false)}
      />
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm text-slate-800">{value}</p>
    </div>
  );
}
