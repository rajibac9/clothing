import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power } from "lucide-react";
import { useMemo, useState } from "react";

import { categoriesApi } from "@/api/services/products";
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
import type { Category } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";

export function CategoriesPage() {
  const list = useListState("sort_order");
  const queryClient = useQueryClient();
  const { push } = useToast();

  const [statusFilter, setStatusFilter] = useUrlState("status");
  const [modalItem, setModalItem] = useState<Category | null | "new">(null);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const params = {
    ...list.params,
    ...(statusFilter ? { is_active: statusFilter } : {}),
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["categories", params],
    queryFn: () => categoriesApi.list(params),
    placeholderData: (prev) => prev,
  });

  // Full list for resolving parent category names & parent selector options.
  const { data: allCategoriesData } = useQuery({
    queryKey: ["categories", "options"],
    queryFn: () => categoriesApi.list({ page_size: 200 }),
  });

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of allCategoriesData?.results ?? []) {
      map.set(c.id, c);
    }
    return map;
  }, [allCategoriesData]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["categories"] });
  };

  const seedMutation = useMutation({
    mutationFn: () => categoriesApi.seedClothingPresets(),
    onSuccess: (seeded) => {
      invalidate();
      push({
        variant: "success",
        title: `${seeded.length} categories are ready`,
      });
    },
    onError: (err) =>
      push({ variant: "error", title: "The categories were not added", description: friendlyErrorMessage(err) }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        parent_id: parentId || null,
        sort_order: Number(sortOrder) || 0,
      };
      return modalItem === "new"
        ? categoriesApi.create(payload)
        : categoriesApi.update((modalItem as Category).id, payload);
    },
    onSuccess: () => {
      invalidate();
      setModalItem(null);
      push({ variant: "success", title: modalItem === "new" ? "Category created" : "Category updated" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't save category", description: friendlyErrorMessage(err) }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (cat: Category) => categoriesApi.update(cat.id, { is_active: !cat.is_active }),
    onSuccess: (updated) => {
      invalidate();
      push({
        variant: "success",
        title: updated.is_active ? "In use again" : "Not used any more",
      });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't update status", description: friendlyErrorMessage(err) }),
  });

  const openNew = (defaultParentId = "") => {
    setModalItem("new");
    setName("");
    setParentId(defaultParentId);
    setDescription("");
    setSortOrder("0");
  };

  const openEdit = (cat: Category) => {
    setModalItem(cat);
    setName(cat.name);
    setParentId(cat.parent_id ?? "");
    setDescription(cat.description ?? "");
    setSortOrder(String(cat.sort_order ?? 0));
  };

  const parentOptions = useMemo(() => {
    const editingId = modalItem && modalItem !== "new" ? modalItem.id : null;
    return (allCategoriesData?.results ?? [])
      .filter((c) => c.id !== editingId && c.is_active)
      .map((c) => {
        const grandParent = c.parent_id ? categoryById.get(c.parent_id) : null;
        return {
          value: c.id,
          label: grandParent ? `${grandParent.name} → ${c.name}` : c.name,
        };
      });
  }, [allCategoriesData, categoryById, modalItem]);

  const columns: Column<Category>[] = [
    {
      key: "name",
      header: "Category",
      sortable: true,
      render: (cat) => {
        return (
          <div className="flex items-start gap-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-slate-900">{cat.name}</span>
              </div>
              {cat.description ? (
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{cat.description}</p>
              ) : (
                null
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "parent_id",
      header: "Kind",
      render: (cat) =>
        cat.parent_id ? (
          <span className="text-slate-500">Inside {categoryById.get(cat.parent_id)?.name ?? "another"}</span>
        ) : (
          <span className="text-slate-900">Department</span>
        ),
    },
    {
      key: "sort_order",
      header: "Order",
      sortable: true,
      render: (cat) => <span className="font-mono text-xs text-slate-500">{cat.sort_order ?? 0}</span>,
    },
    {
      key: "is_active",
      header: "Status",
      render: (cat) => (
        <StatusBadge value={cat.is_active ? "active" : "inactive"} />
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (cat) => (
        <div className="flex justify-end gap-1">
          <Can code={PERMISSIONS.category.create}>
            {!cat.parent_id && (
              <button
                type="button"
                title={`Add subcategory under ${cat.name}`}
                onClick={() => openNew(cat.id)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </Can>
          <Can code={PERMISSIONS.category.update}>
            <button
              type="button"
              title="Edit"
              aria-label={`Edit ${cat.name}`}
              onClick={() => openEdit(cat)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              title={cat.is_active ? "Stop using it" : "Use it again"}
              aria-label={`${cat.is_active ? "Stop using" : "Use again"} ${cat.name}`}
              onClick={() => (cat.is_active ? setDeleteTarget(cat) : toggleActiveMutation.mutate(cat))}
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
        title="Categories"
        description="Where a shopper looks: Women, then Dresses. The website builds its menu from these."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Can code={PERMISSIONS.category.create}>
              <Button variant="outline" loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                Add the usual ones
              </Button>
              <Button onClick={() => openNew()}>
                <Plus className="h-4 w-4" /> Add category
              </Button>
            </Can>
          </div>
        }
      />

      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(c) => c.id}
        isLoading={isLoading}
        isError={isError}
        error={error}
        count={data?.count ?? 0}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        ordering={list.ordering}
        onSort={list.toggleOrdering}
        emptyTitle="No categories yet"
        emptyDescription="Start with the usual ones (women, men, kids, shoes and bags) and change them, or write your own."
        emptyAction={
          <Can code={PERMISSIONS.category.create}>
            <div className="flex items-center gap-2">
              <Button loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                Add the usual ones
              </Button>
              <Button variant="outline" onClick={() => openNew()}>
                <Plus className="h-4 w-4" /> Add category
              </Button>
            </div>
          </Can>
        }
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search categories"
            />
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
        title={modalItem === "new" ? "New category" : `${(modalItem as Category)?.name ?? ""}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalItem(null)}>
              Cancel
            </Button>
            <Button onClick={() => saveMutation.mutate()} loading={saveMutation.isPending} disabled={!name.trim()}>
              {modalItem === "new" ? "Add category" : "Save"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <Input
            label="Name"
            required
            autoFocus
            placeholder="e.g. Party Dresses, Designer Kurtis, Blazers"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label="Inside"
            placeholder="Nothing, it stands on its own"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            options={parentOptions}
          />
          <Textarea
            label="Description"
            placeholder="What belongs in it"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Input
            label="Place in the menu"
            type="number"
            hint="1 comes before 2"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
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
