import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useState } from "react";

import { brandsApi } from "@/api/services/products";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useListState } from "@/hooks/useListState";
import { Can } from "@/permissions/Can";
import type { Brand } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";

export function BrandsPage() {
  const list = useListState("name");
  const queryClient = useQueryClient();
  const { push } = useToast();

  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
  const [modalItem, setModalItem] = useState<Brand | null | "new">(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [logo, setLogo] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);

  const params = {
    ...list.params,
    ...(statusFilter ? { is_active: statusFilter } : {}),
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["brands", params],
    queryFn: () => brandsApi.list(params),
    placeholderData: (prev) => prev,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["brands"] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        website: website.trim(),
        logo: logo.trim(),
      };
      return modalItem === "new" ? brandsApi.create(payload) : brandsApi.update((modalItem as Brand).id, payload);
    },
    onSuccess: () => {
      invalidate();
      setModalItem(null);
      push({ variant: "success", title: modalItem === "new" ? "Brand created" : "Brand updated" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't save brand", description: friendlyErrorMessage(err) }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (brand: Brand) => brandsApi.update(brand.id, { is_active: !brand.is_active }),
    onSuccess: (updated) => {
      invalidate();
      push({
        variant: "success",
        title: updated.is_active ? "Brand activated" : "Brand deactivated",
      });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't update brand", description: friendlyErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => brandsApi.remove(deleteTarget!.id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      push({ variant: "success", title: "Brand deactivated" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't deactivate brand", description: friendlyErrorMessage(err) }),
  });

  const openNew = () => {
    setModalItem("new");
    setName("");
    setDescription("");
    setWebsite("");
    setLogo("");
  };

  const openEdit = (brand: Brand) => {
    setModalItem(brand);
    setName(brand.name);
    setDescription(brand.description ?? "");
    setWebsite(brand.website ?? "");
    setLogo(brand.logo ?? "");
  };

  const columns: Column<Brand>[] = [
    {
      key: "name",
      header: "Fashion Brand / Label",
      sortable: true,
      render: (b) => (
        <div className="flex items-center gap-3">
          {b.logo ? (
            <img
              src={b.logo}
              alt={b.name}
              className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold tracking-wider text-white">
              {b.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{b.name}</p>
            <p className="truncate text-xs text-slate-500">{b.description || b.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: "website",
      header: "Website",
      render: (b) =>
        b.website ? (
          <a
            href={b.website}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
          >
            Visit <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: "is_active",
      header: "Status",
      render: (b) => (
        <Badge status={b.is_active ? "success" : "neutral"}>{b.is_active ? "Active" : "Inactive"}</Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (b) => (
        <div className="flex justify-end gap-1">
          <Can code={PERMISSIONS.brand.update}>
            <button
              type="button"
              title="Edit brand"
              onClick={() => openEdit(b)}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              title={b.is_active ? "Deactivate brand" : "Activate brand"}
              onClick={() => toggleActiveMutation.mutate(b)}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <Power className="h-4 w-4" />
            </button>
          </Can>
          <Can code={PERMISSIONS.brand.delete}>
            {b.is_active && (
              <button
                type="button"
                title="Deactivate brand"
                onClick={() => setDeleteTarget(b)}
                className="rounded p-1.5 text-slate-400 hover:bg-danger-50 hover:text-danger-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Fashion Brands & Labels"
        description="Manage in-house labels, designer houses, and clothing brands carried in your store."
        action={
          <Can code={PERMISSIONS.brand.create}>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Add Brand
            </Button>
          </Can>
        }
      />

      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(b) => b.id}
        isLoading={isLoading}
        isError={isError}
        error={error}
        count={data?.count ?? 0}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        ordering={list.ordering}
        onSort={list.toggleOrdering}
        emptyTitle="No brands yet"
        emptyDescription="Add your store's in-house label or the clothing brands you stock."
        emptyAction={
          <Can code={PERMISSIONS.brand.create}>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Add Brand
            </Button>
          </Can>
        }
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search brands..." />
            <Select
              placeholder="All Statuses"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | "true" | "false");
                list.setPage(1);
              }}
              options={[
                { value: "true", label: "Active Only" },
                { value: "false", label: "Inactive Only" },
              ]}
            />
          </div>
        }
      />

      <Modal
        open={modalItem !== null}
        onClose={() => setModalItem(null)}
        title={modalItem === "new" ? "Add Fashion Brand" : `Edit "${(modalItem as Brand)?.name ?? ""}"`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalItem(null)}>
              Cancel
            </Button>
            <Button onClick={() => saveMutation.mutate()} loading={saveMutation.isPending} disabled={!name.trim()}>
              {modalItem === "new" ? "Create Brand" : "Save Changes"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <Input
            label="Brand / Label Name"
            required
            autoFocus
            placeholder="e.g. Zara, Fabindia, House of Kathmandu"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Textarea
            label="Description (Optional)"
            placeholder="Brief note about the brand or collection line"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Input
            label="Website URL (Optional)"
            type="url"
            placeholder="https://example.com"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
          <Input
            label="Logo Image URL (Optional)"
            type="url"
            placeholder="https://example.com/logo.png"
            value={logo}
            onChange={(e) => setLogo(e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Deactivate "${deleteTarget?.name}"?`}
        description="Existing products keep their brand reference intact. You can reactivate this brand anytime."
        confirmLabel="Deactivate"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
