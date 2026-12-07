import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, Palette, Plus, Shirt, Sparkles, Tag, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";

import { attributeOptionsApi, attributesApi } from "@/api/services/products";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import type { AttributeDefinition } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";
import { getColorSwatchStyle, isColorAttribute } from "./colorSwatches";

export function AttributesPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newOptionValues, setNewOptionValues] = useState<Record<string, string>>({});
  const [deleteAttrTarget, setDeleteAttrTarget] = useState<AttributeDefinition | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["product-attributes", "all"],
    queryFn: () => attributesApi.list({ is_active: "true", page_size: 100 }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["product-attributes"] });
    void queryClient.invalidateQueries({ queryKey: ["attributes"] });
    void queryClient.invalidateQueries({ queryKey: ["variant-attributes"] });
  };

  const seedMutation = useMutation({
    mutationFn: () => attributesApi.seedRetailPresets(),
    onSuccess: () => {
      invalidate();
      push({
        variant: "success",
        title: "Size & Color presets ready",
        description: "Apparel sizes (XS–3XL, 28–42, Free Size) and 17 clothing colors are configured.",
      });
    },
    onError: (err) =>
      push({
        variant: "error",
        title: "Failed to seed presets",
        description: friendlyErrorMessage(err),
      }),
  });

  const seedSpecsMutation = useMutation({
    mutationFn: () => attributesApi.seedClothingSpecs(),
    onSuccess: () => {
      invalidate();
      push({
        variant: "success",
        title: "Clothing specification presets ready",
        description: "Fabric, Fit, Season, Collection / Gender, and Occasion attributes are ready to assign on products.",
      });
    },
    onError: (err) =>
      push({
        variant: "error",
        title: "Failed to seed clothing specs",
        description: friendlyErrorMessage(err),
      }),
  });

  const addOptionMutation = useMutation({
    mutationFn: ({ attributeId, value, sortOrder }: { attributeId: string; value: string; sortOrder: number }) =>
      attributeOptionsApi.create({
        attribute_id: attributeId,
        value: value.trim(),
        sort_order: sortOrder,
      }),
    onSuccess: (_opt, vars) => {
      setNewOptionValues((prev) => ({ ...prev, [vars.attributeId]: "" }));
      invalidate();
      push({ variant: "success", title: "Option added" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't add option", description: friendlyErrorMessage(err) }),
  });

  const removeOptionMutation = useMutation({
    mutationFn: (optionId: string) => attributeOptionsApi.remove(optionId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Option removed" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't remove option", description: friendlyErrorMessage(err) }),
  });

  const removeAttributeMutation = useMutation({
    mutationFn: (attributeId: string) => attributesApi.remove(attributeId),
    onSuccess: () => {
      setDeleteAttrTarget(null);
      invalidate();
      push({ variant: "success", title: "Attribute deactivated" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't remove attribute", description: friendlyErrorMessage(err) }),
  });

  const attributes = data?.results ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return attributes;
    return attributes.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        (a.options ?? []).some((o) => o.value.toLowerCase().includes(q)),
    );
  }, [attributes, search]);

  const variantAttrs = filtered.filter((a) => a.is_variant_attribute);
  const specAttrs = filtered.filter((a) => !a.is_variant_attribute);

  const renderAttributeCard = (attr: AttributeDefinition) => {
    const options = (attr.options ?? []).filter((o) => o.is_active !== false);
    const draftOption = newOptionValues[attr.id] ?? "";
    const showColorSwatches = isColorAttribute(attr.code) || isColorAttribute(attr.name);

    return (
      <Card key={attr.id} className="flex flex-col">
        <CardHeader
          title={attr.name}
          description={`${options.length} active option${options.length === 1 ? "" : "s"} • Code: ${attr.code}`}
          action={
            <div className="flex items-center gap-2">
              {attr.is_variant_attribute ? (
                <Badge status="info">Variant Dimension</Badge>
              ) : (
                <Badge status="neutral">Clothing Spec</Badge>
              )}
              <Can code={PERMISSIONS.attribute.delete}>
                <button
                  type="button"
                  title="Deactivate attribute"
                  onClick={() => setDeleteAttrTarget(attr)}
                  className="rounded p-1.5 text-slate-400 hover:bg-danger-50 hover:text-danger-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Can>
            </div>
          }
        />
        <CardBody className="flex flex-1 flex-col justify-between gap-3">
          {attr.data_type === "choice" ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {options.length === 0 ? (
                  <span className="text-xs text-slate-400">No options added yet.</span>
                ) : (
                  options.map((opt) => {
                    const swatch = showColorSwatches ? getColorSwatchStyle(opt.value) : null;
                    return (
                      <span
                        key={opt.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 shadow-2xs"
                      >
                        {swatch ? (
                          <span
                            className={`h-3 w-3 shrink-0 rounded-full ${swatch.isLight ? "border border-slate-300" : ""}`}
                            style={{ background: swatch.background }}
                          />
                        ) : (
                          <Tag className="h-3 w-3 text-slate-400" />
                        )}
                        {opt.value}
                        <Can code={PERMISSIONS.attributeOption.delete}>
                          <button
                            type="button"
                            title={`Remove ${opt.value}`}
                            onClick={() => removeOptionMutation.mutate(opt.id)}
                            className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-danger-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Can>
                      </span>
                    );
                  })
                )}
              </div>

              <Can code={PERMISSIONS.attributeOption.create}>
                <div className="mt-1 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <input
                    type="text"
                    placeholder={`Add ${attr.name} option (e.g. ${
                      attr.code === "size"
                        ? "4XL, 44, Petite"
                        : showColorSwatches
                          ? "Wine, Mustard, Teal"
                          : "New value"
                    })`}
                    value={draftOption}
                    onChange={(e) => setNewOptionValues((prev) => ({ ...prev, [attr.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && draftOption.trim()) {
                        e.preventDefault();
                        addOptionMutation.mutate({
                          attributeId: attr.id,
                          value: draftOption,
                          sortOrder: (options.length + 1) * 10,
                        });
                      }
                    }}
                    className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!draftOption.trim()}
                    loading={addOptionMutation.isPending}
                    onClick={() =>
                      addOptionMutation.mutate({
                        attributeId: attr.id,
                        value: draftOption,
                        sortOrder: (options.length + 1) * 10,
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
              </Can>
            </>
          ) : (
            <p className="text-xs text-slate-500">
              Free-form <span className="font-medium text-slate-700">{attr.data_type}</span> attribute. Values are
              entered directly on each product.
            </p>
          )}
        </CardBody>
      </Card>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Size, Color & Clothing Attributes"
        description="Configure Size × Color variant dimensions and apparel specifications (Fabric, Fit, Season, Occasion)."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Can code={PERMISSIONS.attribute.create}>
              <Button variant="outline" loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                <Palette className="h-4 w-4 text-brand-600" /> Seed Size &amp; Color
              </Button>
              <Button variant="outline" loading={seedSpecsMutation.isPending} onClick={() => seedSpecsMutation.mutate()}>
                <Shirt className="h-4 w-4 text-brand-600" /> Seed Clothing Specs
              </Button>
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> New Attribute
              </Button>
            </Can>
          </div>
        }
      />

      {isError && <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>}

      {attributes.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full max-w-sm">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search attributes or options (e.g. Silk, XL, Navy)..."
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
              {variantAttrs.length} Variant Dimension{variantAttrs.length === 1 ? "" : "s"}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
              {specAttrs.length} Clothing Spec{specAttrs.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : attributes.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={Layers}
              title="No clothing attributes configured yet"
              description="Load standard Size & Color presets for your variant matrix, plus Fabric, Fit, Season & Occasion specs in one click."
              action={
                <Can code={PERMISSIONS.attribute.create}>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                      <Sparkles className="h-4 w-4" /> Seed Size &amp; Color Presets
                    </Button>
                    <Button
                      variant="outline"
                      loading={seedSpecsMutation.isPending}
                      onClick={() => seedSpecsMutation.mutate()}
                    >
                      <Shirt className="h-4 w-4" /> Seed Clothing Specs
                    </Button>
                    <Button variant="outline" onClick={() => setCreateOpen(true)}>
                      <Plus className="h-4 w-4" /> Create Custom
                    </Button>
                  </div>
                </Can>
              }
            />
          </CardBody>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Variant Dimensions (Size × Color Matrix)</h2>
                <p className="text-xs text-slate-500">
                  Used to generate SKU combinations, matrix grids, and barcode hangtags on each product.
                </p>
              </div>
            </div>
            {variantAttrs.length === 0 ? (
              <Card>
                <CardBody className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <p className="text-sm text-slate-500">No variant dimensions match your filter.</p>
                  <Can code={PERMISSIONS.attribute.create}>
                    <Button size="sm" variant="outline" loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                      <Palette className="h-3.5 w-3.5" /> Seed Size &amp; Color
                    </Button>
                  </Can>
                </CardBody>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{variantAttrs.map(renderAttributeCard)}</div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Clothing Specifications</h2>
                <p className="text-xs text-slate-500">
                  Descriptive tags assigned to each style (Fabric, Fit, Season, Collection / Gender, Occasion).
                </p>
              </div>
            </div>
            {specAttrs.length === 0 ? (
              <Card>
                <CardBody className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <p className="text-sm text-slate-500">
                    No clothing specification attributes yet. Add Fabric, Fit, Season, Gender &amp; Occasion in one click.
                  </p>
                  <Can code={PERMISSIONS.attribute.create}>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={seedSpecsMutation.isPending}
                      onClick={() => seedSpecsMutation.mutate()}
                    >
                      <Shirt className="h-3.5 w-3.5" /> Seed Clothing Specs
                    </Button>
                  </Can>
                </CardBody>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{specAttrs.map(renderAttributeCard)}</div>
            )}
          </section>
        </div>
      )}

      {createOpen && (
        <CreateAttributeModal
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            invalidate();
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleteAttrTarget}
        title={`Deactivate "${deleteAttrTarget?.name}"?`}
        description="Existing products and variants keep their recorded values, but this attribute will be hidden from new selections."
        confirmLabel="Deactivate"
        loading={removeAttributeMutation.isPending}
        onConfirm={() => deleteAttrTarget && removeAttributeMutation.mutate(deleteAttrTarget.id)}
        onCancel={() => setDeleteAttrTarget(null)}
      />
    </div>
  );
}

function CreateAttributeModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (attr: AttributeDefinition) => void;
}) {
  const { push } = useToast();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [dataType, setDataType] = useState<"choice" | "text" | "number" | "boolean">("choice");
  const [isVariant, setIsVariant] = useState(false);
  const [initialOptions, setInitialOptions] = useState("");

  const createMutation = useMutation({
    mutationFn: async () => {
      const choices =
        dataType === "choice"
          ? initialOptions
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
      const attr = await attributesApi.create({
        name: name.trim(),
        code: code.trim() || undefined,
        data_type: dataType,
        choices,
        is_variant_attribute: dataType === "choice" ? isVariant : false,
        is_filterable: true,
      });

      if (dataType === "choice" && choices.length > 0) {
        for (let i = 0; i < choices.length; i++) {
          await attributeOptionsApi.create({
            attribute_id: attr.id,
            value: choices[i]!,
            sort_order: (i + 1) * 10,
          });
        }
      }
      return attr;
    },
    onSuccess: (attr) => {
      push({ variant: "success", title: `Created attribute "${attr.name}"` });
      onCreated(attr);
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't create attribute", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="New Clothing Attribute"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim()} loading={createMutation.isPending} onClick={() => createMutation.mutate()}>
            Create Attribute
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Input
          label="Attribute Name"
          required
          autoFocus
          placeholder="e.g. Fabric, Sleeve Length, Neckline, Pattern"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label="Code (Optional)"
          placeholder="Auto-generated from name (e.g. sleeve-length)"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Select
          label="Data Type"
          value={dataType}
          onChange={(e) => setDataType(e.target.value as "choice" | "text" | "number" | "boolean")}
          options={[
            { value: "choice", label: "Choice List (recommended for Fabric, Fit, Size, Color)" },
            { value: "text", label: "Free Text (e.g. Care Instructions)" },
            { value: "number", label: "Number (e.g. GSM / Length)" },
            { value: "boolean", label: "Yes / No (e.g. Dry Clean Only)" },
          ]}
        />
        {dataType === "choice" && (
          <>
            <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isVariant}
                onChange={(e) => setIsVariant(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <span>
                <strong className="block text-slate-900">Use as a Variant Dimension (SKU Matrix)</strong>
                Enable this only if each combination creates a separate stock SKU (like Size or Color). Leave unchecked
                for product specs like Fabric or Season.
              </span>
            </label>
            <Input
              label="Initial Options (comma-separated)"
              placeholder="e.g. Cotton, Silk, Chiffon, Velvet"
              value={initialOptions}
              onChange={(e) => setInitialOptions(e.target.value)}
            />
          </>
        )}
      </div>
    </Modal>
  );
}
