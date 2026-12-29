import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useQueryTrouble } from "@/hooks/useQueryTrouble";

interface PanelProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: LucideIcon;
  /** The rows, or undefined while nobody knows. */
  rows: unknown[] | undefined;
  empty: { title: string; description?: string };
  children: ReactNode;
}

/** A short list on a card: its name, the button that adds one, and the rows.
 * "None yet" is only said when the server has said so. */
export function Panel({ title, description, action, icon, rows, empty, children }: PanelProps) {
  const { failed, waiting } = useQueryTrouble();
  if (rows && !rows.length)
    return (
      <Card>
        <EmptyState icon={icon} {...empty} action={action} />
      </Card>
    );
  return (
    <Card>
      <CardHeader title={title} description={description} action={action} />
      <CardBody>{rows ? children : failed.length && !waiting ? <p className="py-6 text-center text-sm text-slate-500">This didn&rsquo;t load.</p> : <TableSkeleton cols={4} rows={4} />}</CardBody>
    </Card>
  );
}
