import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { Row } from "@/api/services/reports";
import { Tabs } from "@/components/ui/Tabs";
import { ReportCard } from "./ReportCard";
import { ReportTable, type ReportColumn } from "./ReportTable";

export type ReportParams = Record<string, string | undefined>;

export interface ReportView {
  key: string;
  /** On the row of choices. */
  label: string;
  title: string;
  description?: string;
  load: (params: ReportParams) => Promise<Row[]>;
  columns: ReportColumn[];
  sort?: string;
  empty: string;
  /** Where the same rows come from as a file. */
  file?: { path: string; name: string };
}

/** Several ways to look at the same days: a row of choices and the one chosen. */
export function ReportViews({ views, params, permission }: { views: ReportView[]; params: ReportParams; permission: string }) {
  const [key, setKey] = useState(views[0].key);
  const view = views.find((v) => v.key === key) ?? views[0];
  return (
    <div className="flex flex-col gap-3">
      <Tabs inner items={views.map((v) => ({ key: v.key, label: v.label }))} active={view.key} onChange={setKey} />
      <OneReport key={view.key} view={view} params={params} permission={permission} />
    </div>
  );
}

export function OneReport({ view, params, permission }: { view: ReportView; params: ReportParams; permission: string }) {
  const { data, error } = useQuery({ queryKey: ["report", view.key, params], queryFn: () => view.load(params) });
  return (
    <ReportCard title={view.title} description={view.description} file={view.file && data?.length ? { ...view.file, params, permission } : undefined}>
      <ReportTable rows={data} error={error} columns={view.columns} sort={view.sort} empty={view.empty} />
    </ReportCard>
  );
}
