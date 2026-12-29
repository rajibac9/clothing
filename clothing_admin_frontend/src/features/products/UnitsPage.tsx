import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power } from "lucide-react";
import { useState } from "react";

import { unitsApi } from "@/api/services/products";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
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
          <div>
            <p className="font-medium text-slate-900">{u.name}</p>
            {u.symbol && <p className="text-[13px] text-slate-500">{u.symbol}</p>}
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
      header: "Counted in",
      render: (u) => (
        <span className="text-xs text-slate-600">
          {u.decimal_precision ? `${u.decimal_precision} decimals` : "Whole numbers"}
        </span>
      ),
    },
    {
      key: "is_system",
      header: "Made by",
      render: (u) =>
        u.is_system ? (
          <span className="text-slate-500">
            Built in
          </span>
        ) : (
          <span className="text-slate-900">You</span>
        ),
    },
    {
      key: "is_active",
      header: "Status",
      render: (u) => (
        <StatusBadge value={u.is_active ? "active" : "inactive"} />
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (u) =>
        u.is_system ? (
          null
        ) : (
          <div className="flex justify-end gap-1">
            <Can code={PERMISSIONS.unit.update}>
              <button
                type="button"
                title="Edit"
              aria-label={`Edit ${u.name}`}
                onClick={() => openEdit(u)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                title={u.is_active ? "Stop using it" : "Use it again"}
              aria-label={`${u.is_active ? "Stop using" : "Use again"} ${u.name}`}
                onClick={() => (u.is_active ? setDeleteTarget(u) : toggleActiveMutation.mutate(u))}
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
        title="Units"
        description="How you count things: by the piece, the pair, the set or the meter."
        action={
          <Can code={PERMISSIONS.unit.create}>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Add a unit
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
        emptyTitle="No units yet"
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search units" />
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
        title={modalItem === "new" ? "New unit" : `${(modalItem as Unit)?.name ?? ""}`}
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
              {modalItem === "new" ? "Add unit" : "Save"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <Input
            label="Name"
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
            label="Short code"
            required
            disabled={modalItem !== "new"}
            placeholder="e.g. SET, PR, MTR, PCS"
            hint={modalItem === "new" ? "It cannot be changed later" : "It cannot be changed"}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Symbol"
              placeholder="e.g. pcs, m, pair"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            />
            <Select
              label="Parts of one"
              value={precision}
              onChange={(e) => setPrecision(e.target.value)}
              options={[
                { value: "0", label: "Only whole ones, like shirts" },
                { value: "2", label: "Two decimals, like 2.50 m of cloth" },
                { value: "3", label: "Three decimals" },
              ]}
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Stop using ${deleteTarget?.name}?`}
        description="Products counted in it stay as they are."
        confirmLabel="Stop using it"
        loading={toggleActiveMutation.isPending}
        onConfirm={() => deleteTarget && toggleActiveMutation.mutate(deleteTarget, { onSettled: () => setDeleteTarget(null) })}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
