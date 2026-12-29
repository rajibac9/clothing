import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/layout/PageHeader";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { useListState } from "@/hooks/useListState";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { ListParams, PaginatedResponse } from "@/types/api";

interface CatalogItem {
  id: string;
  name: string;
  is_active?: boolean;
}

/** "Categories" -> "Category", "Brands" -> "Brand", "Units" -> "Unit" --
 * a plain `/s$/` strip mishandles the "-ies" plural (it produced the
 * real, shipped copy bug "Add Categorie" until this fix), so "-ies" is
 * special-cased before the generic trailing-"s" strip. */
function singularize(label: string): string {
  if (label.endsWith("ies")) return `${label.slice(0, -3)}y`;
  return label.replace(/s$/, "");
}

interface CatalogListPageProps<T extends CatalogItem> {
  title: string;
  description?: string;
  queryKey: string;
  permissionCreate?: string;
  permissionUpdate?: string;
  permissionDelete?: string;
  listFn: (params: ListParams) => Promise<PaginatedResponse<T>>;
  createFn?: (payload: { name: string }) => Promise<T>;
  updateFn?: (id: string, payload: { name: string }) => Promise<T>;
  removeFn?: (id: string) => Promise<void>;
  extraColumns?: Column<T>[];
  emptyTitle: string;
}

/**
 * Shared name-only CRUD pattern for the small reference catalogs
 * (categories, brands, units, ...) -- one implementation instead of
 * three near-identical hand-rolled pages.
 */
export function CatalogListPage<T extends CatalogItem>({
  title,
  description,
  queryKey,
  permissionCreate,
  permissionUpdate,
  permissionDelete,
  removeFn,
  createFn,
  updateFn,
  listFn,
  extraColumns = [],
  emptyTitle,
}: CatalogListPageProps<T>) {
  const list = useListState("name");
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalItem, setModalItem] = useState<T | null | "new">(null);
  const [name, setName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: [queryKey, list.params],
    queryFn: () => listFn(list.params),
    placeholderData: (prev) => prev,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: [queryKey] });

  const saveMutation = useMutation({
    mutationFn: () => (modalItem === "new" ? createFn!({ name }) : updateFn!((modalItem as T).id, { name })),
    onSuccess: () => {
      invalidate();
      setModalItem(null);
      push({ variant: "success", title: "Saved" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save", description: friendlyErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => removeFn!(deleteTarget!.id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      push({ variant: "success", title: "Deleted" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't delete", description: friendlyErrorMessage(err) }),
  });

  const openEdit = (item: T) => {
    setModalItem(item);
    setName(item.name);
  };
  const openNew = () => {
    setModalItem("new");
    setName("");
  };

  const columns: Column<T>[] = [
    { key: "name", header: "Name", render: (item) => <span className="font-medium text-slate-900">{item.name}</span> },
    ...extraColumns,
    ...(typeof (data?.results[0] as CatalogItem | undefined)?.is_active === "boolean"
      ? [
          {
            key: "is_active",
            header: "Status",
            render: (item: T) => <Badge status={item.is_active ? "success" : "neutral"}>{item.is_active ? "Active" : "Inactive"}</Badge>,
          } as Column<T>,
        ]
      : []),
    ...(updateFn || removeFn
      ? [
          {
            key: "actions",
            header: "",
            render: (item: T) => (
              <div className="flex justify-end gap-1">
                {updateFn && (
                  <Can code={permissionUpdate ?? ""}>
                    <button aria-label="Edit" title="Edit" type="button" onClick={() => openEdit(item)} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                      <Pencil className="h-4 w-4" />
                    </button>
                  </Can>
                )}
                {removeFn && (
                  <Can code={permissionDelete ?? permissionUpdate ?? ""}>
                    <button aria-label="Remove" title="Remove" type="button" onClick={() => setDeleteTarget(item)} className="rounded p-1.5 text-slate-400 hover:bg-danger-50 hover:text-danger-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </Can>
                )}
              </div>
            ),
            className: "text-right",
          } as Column<T>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={title}
        description={description}
        action={
          createFn && (
            <Can code={permissionCreate ?? ""}>
              <Button onClick={openNew}>
                <Plus className="h-4 w-4" /> Add {singularize(title)}
              </Button>
            </Can>
          )
        }
      />

      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(item) => item.id}
        isLoading={isLoading}
        isError={isError}
        error={error}
        count={data?.count ?? 0}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        emptyTitle={emptyTitle}
        toolbar={<SearchInput value={list.search} onChange={list.setSearch} />}
      />

      <Modal
        open={modalItem !== null}
        onClose={() => setModalItem(null)}
        title={modalItem === "new" ? `Add ${singularize(title)}` : `Edit ${singularize(title)}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalItem(null)}>
              Cancel
            </Button>
            <Button onClick={() => saveMutation.mutate()} loading={saveMutation.isPending} disabled={!name.trim()}>
              Save
            </Button>
          </>
        }
      >
        <Input label="Name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Delete ${deleteTarget?.name}?`}
        description="This cannot be undone."
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
