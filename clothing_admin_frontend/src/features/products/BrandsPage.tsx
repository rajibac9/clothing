import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pencil, Plus, Power } from "lucide-react";
import { useState } from "react";

import { brandsApi } from "@/api/services/products";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useListState } from "@/hooks/useListState";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import type { Brand } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";

export function BrandsPage() {
  const list = useListState("name");
  const queryClient = useQueryClient();
  const { push } = useToast();

  const [statusFilter, setStatusFilter] = useUrlState("status");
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
      header: "Brand",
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
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-sm font-semibold text-slate-600">
              {b.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{b.name}</p>
            <p className="truncate text-xs text-slate-500">{b.description}</p>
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
        <StatusBadge value={b.is_active ? "active" : "inactive"} />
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
              title="Edit"
              aria-label={`Edit ${b.name}`}
              onClick={() => openEdit(b)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              title={b.is_active ? "Stop using it" : "Use it again"}
              aria-label={`${b.is_active ? "Stop using" : "Use again"} ${b.name}`}
              onClick={() => (b.is_active ? setDeleteTarget(b) : toggleActiveMutation.mutate(b))}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Power className="h-4 w-4" />
            </button>
          </Can>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Brands"
        description="Your own label, and the brands you sell."
        action={
          <Can code={PERMISSIONS.brand.create}>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Add brand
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
        emptyDescription="Add your own label first. A product can then say whose it is."
        emptyAction={
          <Can code={PERMISSIONS.brand.create}>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Add brand
            </Button>
          </Can>
        }
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search brands" />
            <Select
              placeholder="All"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | "true" | "false");
              }}
              options={[
                { value: "true", label: "Active" },
                { value: "false", label: "Not used" },
              ]}
            />
          </div>
        }
      />

      <Modal
        open={modalItem !== null}
        onClose={() => setModalItem(null)}
        title={modalItem === "new" ? "New brand" : `${(modalItem as Brand)?.name ?? ""}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalItem(null)}>
              Cancel
            </Button>
            <Button onClick={() => saveMutation.mutate()} loading={saveMutation.isPending} disabled={!name.trim()}>
              {modalItem === "new" ? "Add brand" : "Save"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <Input
            label="Name"
            required
            autoFocus
            placeholder="e.g. Zara, Fabindia, House of Kathmandu"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Textarea
            label="Description"
            placeholder="One line about it"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Input
            label="Website"
            type="url"
            placeholder="https://example.com"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
          <Input
            label="Link to the logo"
            type="url"
            placeholder="https://example.com/logo.png"
            value={logo}
            onChange={(e) => setLogo(e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Stop using ${deleteTarget?.name}?`}
        description="Its products stay as they are, and you can use it again any time."
        confirmLabel="Stop using it"
        loading={toggleActiveMutation.isPending}
        onConfirm={() => deleteTarget && toggleActiveMutation.mutate(deleteTarget, { onSettled: () => setDeleteTarget(null) })}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
