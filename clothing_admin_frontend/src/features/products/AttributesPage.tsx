import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";

import { attributeOptionsApi, attributesApi } from "@/api/services/products";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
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
        title: "Fabric, fit, season and more are ready",
      });
    },
    onError: (err) =>
      push({
        variant: "error",
        title: "They were not added",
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
      push({ variant: "success", title: "Added" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't add option", description: friendlyErrorMessage(err) }),
  });

  const removeOptionMutation = useMutation({
    mutationFn: (optionId: string) => attributeOptionsApi.remove(optionId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Removed" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't remove option", description: friendlyErrorMessage(err) }),
  });

  const removeAttributeMutation = useMutation({
    mutationFn: (attributeId: string) => attributesApi.remove(attributeId),
    onSuccess: () => {
      setDeleteAttrTarget(null);
      invalidate();
      push({ variant: "success", title: "Not used any more" });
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
          description={options.length === 1 ? "1 to choose from" : `${options.length} to choose from`}
          action={
            <Can code={PERMISSIONS.attribute.delete}>
              <button
                type="button"
                title="Stop using it"
                aria-label={`Stop using ${attr.name}`}
                onClick={() => setDeleteAttrTarget(attr)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-danger-50 hover:text-danger-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Can>
          }
        />
        <CardBody className="flex flex-1 flex-col justify-between gap-3">
          {attr.data_type === "choice" ? (
            <>
              <div className="flex flex-wrap gap-2">
                {options.length === 0 ? (
                  <span className="text-sm text-slate-500">Nothing to choose from yet.</span>
                ) : (
                  options.map((opt) => {
                    const swatch = showColorSwatches ? getColorSwatchStyle(opt.value) : null;
                    return (
                      <span key={opt.id} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 pl-3 text-sm font-medium text-slate-900">
                        {swatch && <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-300" style={{ background: swatch.background }} />}
                        {opt.value}
                        <Can code={PERMISSIONS.attributeOption.delete} fallback={<span className="w-1.5" />}>
                          <button
                            type="button"
                            title={`Remove ${opt.value}`}
                            aria-label={`Remove ${opt.value}`}
                            onClick={() => removeOptionMutation.mutate(opt.id)}
                            className="flex h-full w-8 items-center justify-center rounded-r-lg text-slate-400 hover:bg-danger-50 hover:text-danger-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </Can>
                      </span>
                    );
                  })
                )}
              </div>

              <Can code={PERMISSIONS.attributeOption.create}>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder={`Add another: ${
                      attr.code === "size"
                        ? "4XL, 44, Petite"
                        : showColorSwatches
                          ? "Wine, Mustard, Teal"
                          : "one more"
                    }`}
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
                    className="h-9 min-w-0 flex-1 px-3 text-sm"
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
        title="Sizes and colors"
        description="What a product can come in, and what else you say about it, like its fabric or fit."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Can code={PERMISSIONS.attribute.create}>
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Add your own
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
              placeholder="Search: XL, navy, silk"
            />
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
              title="No sizes or colors yet"
              description="Start with the usual sizes and colors, then add or remove what you like."
              action={
                <Can code={PERMISSIONS.attribute.create}>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                      Add the usual sizes and colors
                    </Button>
                    <Button
                      variant="outline"
                      loading={seedSpecsMutation.isPending}
                      onClick={() => seedSpecsMutation.mutate()}
                    >
                      Add fabric, fit and season
                    </Button>
                    <Button variant="outline" onClick={() => setCreateOpen(true)}>
                      Add your own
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
                <h2 className="wide text-lg font-semibold text-slate-900">What a shopper chooses</h2>
                <p className="text-sm text-slate-500">
                  Every combination is counted by itself: a red M and a red L are two pieces of stock.
                </p>
              </div>
            </div>
            {variantAttrs.length === 0 ? (
              <Card>
                <CardBody className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <p className="text-sm text-slate-500">{search ? "Nothing matches." : "No sizes or colors yet."}</p>
                  <Can code={PERMISSIONS.attribute.create}>
                    <Button size="sm" variant="outline" loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                      Add the usual ones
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
                <h2 className="wide text-lg font-semibold text-slate-900">What you say about a product</h2>
                <p className="text-sm text-slate-500">
                  It helps shoppers and your staff, and changes nothing in stock.
                </p>
              </div>
            </div>
            {specAttrs.length === 0 ? (
              <Card>
                <CardBody className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <p className="text-sm text-slate-500">
                    {search ? "Nothing matches." : "Fabric, fit, season, who it is for and when to wear it."}
                  </p>
                  <Can code={PERMISSIONS.attribute.create}>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={seedSpecsMutation.isPending}
                      onClick={() => seedSpecsMutation.mutate()}
                    >
                      Add them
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
        title={`Stop using ${deleteAttrTarget?.name}?`}
        description="Products keep what they have. New products cannot choose it any more."
        confirmLabel="Stop using it"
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
      push({ variant: "success", title: `${attr.name} added` });
      onCreated(attr);
    },
    onError: (err) =>
      push({ variant: "error", title: "It was not added", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Add your own"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim()} loading={createMutation.isPending} onClick={() => createMutation.mutate()}>
            Add it
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Input
          label="Name"
          required
          autoFocus
          placeholder="Sleeve length"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          label="How do you fill it in?"
          value={dataType}
          onChange={(e) => setDataType(e.target.value as "choice" | "text" | "number" | "boolean")}
          options={[
            { value: "choice", label: "Choose from a list" },
            { value: "text", label: "Write a few words" },
            { value: "number", label: "A number" },
            { value: "boolean", label: "Yes or no" },
          ]}
        />
        {dataType === "choice" && (
          <>
            <label className="flex items-start gap-2.5 rounded-lg border border-slate-300 p-3 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={isVariant}
                onChange={(e) => setIsVariant(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <span>
                <strong className="block text-slate-900">The shopper chooses it</strong>
                Like a size or a color: each one is counted by itself in stock.
              </span>
            </label>
            <Input
              label="The list"
              hint="Put a comma between them"
              placeholder="Short, elbow, long"
              value={initialOptions}
              onChange={(e) => setInitialOptions(e.target.value)}
            />
          </>
        )}
      </div>
    </Modal>
  );
}
