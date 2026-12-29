import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pencil, Plus, Power, Ruler, Trash2 } from "lucide-react";
import { useState } from "react";

import { unitsApi } from "@/api/services/products";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useListState } from "@/hooks/useListState";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import type { Unit } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";

export function UnitsPage() {
  const list = useListState("name");
  const queryClient = useQueryClient();
  const { push } = useToast();

  const [statusFilter, setStatusFilter] = useUrlState("status");
  const [modalItem, setModalItem] = useState<Unit | null | "new">(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [symbol, setSymbol] = useState("");
  const [precision, setPrecision] = useState("0");
  const [deleteTarget, setDeleteTarget] = useState<Unit | null>(null);

  const params = {
    ...list.params,
    ...(statusFilter ? { is_active: statusFilter } : {}),
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["units", params],
    queryFn: () => unitsApi.list(params),
    placeholderData: (prev) => prev,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["units"] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      if (modalItem === "new") {
        const cleanCode = (code.trim() || name.trim().slice(0, 8)).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
        return unitsApi.create({
          name: name.trim(),
          code: cleanCode,
          symbol: symbol.trim(),
          decimal_precision: Number(precision) || 0,
        });
      }
      return unitsApi.update((modalItem as Unit).id, {
        name: name.trim(),
        symbol: symbol.trim(),
        decimal_precision: Number(precision) || 0,
      });
    },
    onSuccess: () => {
      invalidate();
      setModalItem(null);
      push({ variant: "success", title: modalItem === "new" ? "Unit created" : "Unit updated" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't save unit", description: friendlyErrorMessage(err) }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (unit: Unit) => unitsApi.update(unit.id, { is_active: !unit.is_active }),
    onSuccess: (updated) => {
      invalidate();
      push({
        variant: "success",
        title: updated.is_active ? "Unit activated" : "Unit deactivated",
      });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't update unit", description: friendlyErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => unitsApi.remove(deleteTarget!.id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      push({ variant: "success", title: "Unit deactivated" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't deactivate unit", description: friendlyErrorMessage(err) }),
  });

  const openNew = () => {
    setModalItem("new");
    setName("");
    setCode("");
    setSymbol("");
    setPrecision("0");
  };

  const openEdit = (unit: Unit) => {
    setModalItem(unit);
    setName(unit.name);
    setCode(unit.code);
    setSymbol(unit.symbol ?? "");
    setPrecision(String(unit.decimal_precision ?? 0));
  };

  const columns: Column<Unit>[] = [
    {
      key: "name",
      header: "Unit",
      sortable: true,
      render: (u) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Ruler className="h-4 w-4" />
          </div>
          <div>
            <p className="font-medium text-slate-900">{u.name}</p>
            {u.symbol && <p className="text-xs text-slate-400">Symbol: {u.symbol}</p>}
          </div>
        </div>
      ),
    },
    {
      key: "code",
      header: "Code",
      sortable: true,
      render: (u) => (
        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
          {u.code}
        </span>
      ),
    },
    {
      key: "decimal_precision",
      header: "Decimals", numeric: true,
      render: (u) => (
        <span className="text-xs text-slate-600">
          {u.decimal_precision ? `${u.decimal_precision} decimal(s)` : "Whole numbers"}
        </span>
      ),
    },
    {
      key: "is_system",
      header: "Scope",
      render: (u) =>
        u.is_system ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            <Lock className="h-3 w-3" /> System
          </span>
        ) : (
          <Badge status="info">Custom</Badge>
        ),
    },
    {
      key: "is_active",
      header: "Status",
      render: (u) => (
        <Badge status={u.is_active ? "success" : "neutral"}>{u.is_active ? "Active" : "Inactive"}</Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (u) =>
        u.is_system ? (
          <span className="text-xs text-slate-400">Built-in</span>
        ) : (
          <div className="flex justify-end gap-1">
            <Can code={PERMISSIONS.unit.update}>
              <button
                type="button"
                title="Edit unit"
                onClick={() => openEdit(u)}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                title={u.is_active ? "Deactivate unit" : "Activate unit"}
                onClick={() => toggleActiveMutation.mutate(u)}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <Power className="h-4 w-4" />
              </button>
            </Can>
            <Can code={PERMISSIONS.unit.delete}>
              {u.is_active && (
                <button
                  type="button"
                  title="Deactivate unit"
                  onClick={() => setDeleteTarget(u)}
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
        title="Units of Measure"
        description="Standard units for clothing inventory (Piece, Set, Pair, Meter for unstitched fabrics, Dozen)."
        action={
          <Can code={PERMISSIONS.unit.create}>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Add Custom Unit
            </Button>
          </Can>
        }
      />

      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(u) => u.id}
        isLoading={isLoading}
        isError={isError}
        error={error}
        count={data?.count ?? 0}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        ordering={list.ordering}
        onSort={list.toggleOrdering}
        emptyTitle="No units found"
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search units by name or code..." />
            <Select
              placeholder="All Statuses"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | "true" | "false");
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
        title={modalItem === "new" ? "Add Custom Unit" : `Edit "${(modalItem as Unit)?.name ?? ""}"`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalItem(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              loading={saveMutation.isPending}
              disabled={!name.trim() || (modalItem === "new" && !code.trim())}
            >
              {modalItem === "new" ? "Create Unit" : "Save Changes"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <Input
            label="Unit Name"
            required
            autoFocus
            placeholder="e.g. Set, Pair, Meter, Piece"
            value={name}
            onChange={(e) => {
              const val = e.target.value;
              setName(val);
              if (modalItem === "new" && !code) {
                setCode(val.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, ""));
              }
            }}
          />
          <Input
            label="Short Code"
            required
            disabled={modalItem !== "new"}
            placeholder="e.g. SET, PR, MTR, PCS"
            hint={modalItem === "new" ? "Unique identifier (cannot be changed later)" : "Code is fixed after creation"}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Symbol (Optional)"
              placeholder="e.g. pcs, m, pair"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            />
            <Select
              label="Decimal Precision"
              value={precision}
              onChange={(e) => setPrecision(e.target.value)}
              options={[
                { value: "0", label: "0 — Whole items (Piece, Set, Pair)" },
                { value: "2", label: "2 — Fractional (Meters of fabric)" },
                { value: "3", label: "3 — High precision" },
              ]}
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Deactivate "${deleteTarget?.name}"?`}
        description="Products already using this unit remain intact."
        confirmLabel="Deactivate"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
