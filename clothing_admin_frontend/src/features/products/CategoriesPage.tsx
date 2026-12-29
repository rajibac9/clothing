import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderTree, Pencil, Plus, Power, Sparkles, Tag, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { categoriesApi } from "@/api/services/products";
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
import type { Category } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";

export function CategoriesPage() {
  const list = useListState("sort_order");
  const queryClient = useQueryClient();
  const { push } = useToast();

  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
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
        title: "Fancy clothing categories ready",
        description: `Ensured ${seeded.length} apparel categories (Women's Wear, Men's Wear, Kids, Footwear & Accessories).`,
      });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't seed categories", description: friendlyErrorMessage(err) }),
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
        title: updated.is_active ? "Category activated" : "Category deactivated",
      });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't update status", description: friendlyErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => categoriesApi.remove(deleteTarget!.id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      push({ variant: "success", title: "Category deactivated" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't deactivate category", description: friendlyErrorMessage(err) }),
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
        const parent = cat.parent_id ? categoryById.get(cat.parent_id) : null;
        return (
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              {parent ? <Tag className="h-4 w-4" /> : <FolderTree className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {parent && (
                  <span className="text-xs font-medium text-slate-400">{parent.name} /</span>
                )}
                <span className="font-medium text-slate-900">{cat.name}</span>
              </div>
              {cat.description ? (
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{cat.description}</p>
              ) : (
                <p className="mt-0.5 font-mono text-[11px] text-slate-400">{cat.slug}</p>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "parent_id",
      header: "Level",
      render: (cat) =>
        cat.parent_id ? (
          <Badge status="neutral">Subcategory</Badge>
        ) : (
          <Badge status="info">Department</Badge>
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
        <Badge status={cat.is_active ? "success" : "neutral"}>{cat.is_active ? "Active" : "Inactive"}</Badge>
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
                className="rounded p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </Can>
          <Can code={PERMISSIONS.category.update}>
            <button
              type="button"
              title="Edit category"
              onClick={() => openEdit(cat)}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              title={cat.is_active ? "Deactivate category" : "Activate category"}
              onClick={() => toggleActiveMutation.mutate(cat)}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <Power className="h-4 w-4" />
            </button>
          </Can>
          <Can code={PERMISSIONS.category.delete}>
            {cat.is_active && (
              <button
                type="button"
                title="Deactivate category"
                onClick={() => setDeleteTarget(cat)}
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

  const allCount = allCategoriesData?.count ?? data?.count ?? 0;
  const activeCount = (allCategoriesData?.results ?? []).filter((c) => c.is_active).length;
  const departmentCount = (allCategoriesData?.results ?? []).filter((c) => !c.parent_id && c.is_active).length;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Clothing Categories"
        description="Organize departments and subcategories (e.g. Women's Wear → Party Dresses, Men's Wear → Jackets)."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Can code={PERMISSIONS.category.create}>
              <Button variant="outline" loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                <Sparkles className="h-4 w-4 text-brand-600" /> Seed Clothing Categories
              </Button>
              <Button onClick={() => openNew()}>
                <Plus className="h-4 w-4" /> Add Category
              </Button>
            </Can>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryTile label="Total Categories" value={allCount} hint="Departments & subcategories" />
        <SummaryTile label="Active Departments" value={departmentCount} hint="Top-level apparel groups" />
        <SummaryTile label="Active Categories" value={activeCount} hint="Visible in product forms & POS" />
      </div>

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
        emptyTitle="No clothing categories yet"
        emptyDescription="Seed standard fancy clothing departments & subcategories in one click, or create your own."
        emptyAction={
          <Can code={PERMISSIONS.category.create}>
            <div className="flex items-center gap-2">
              <Button loading={seedMutation.isPending} onClick={() => seedMutation.mutate()}>
                <Sparkles className="h-4 w-4" /> Seed Clothing Categories
              </Button>
              <Button variant="outline" onClick={() => openNew()}>
                <Plus className="h-4 w-4" /> Add Category
              </Button>
            </div>
          </Can>
        }
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search categories by name or description..."
            />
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
        title={modalItem === "new" ? "Add Clothing Category" : `Edit "${(modalItem as Category)?.name ?? ""}"`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalItem(null)}>
              Cancel
            </Button>
            <Button onClick={() => saveMutation.mutate()} loading={saveMutation.isPending} disabled={!name.trim()}>
              {modalItem === "new" ? "Create Category" : "Save Changes"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <Input
            label="Category Name"
            required
            autoFocus
            placeholder="e.g. Party Dresses, Designer Kurtis, Blazers"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label="Parent Department (Optional)"
            placeholder="None (Top-level department)"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            options={parentOptions}
          />
          <Textarea
            label="Description (Optional)"
            placeholder="Short note describing what styles belong in this category"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Input
            label="Display Order"
            type="number"
            hint="Lower numbers appear first in catalog filters"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Deactivate "${deleteTarget?.name}"?`}
        description="Existing products keep their category reference intact. You can reactivate this category anytime."
        confirmLabel="Deactivate"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function SummaryTile({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>
    </div>
  );
}
