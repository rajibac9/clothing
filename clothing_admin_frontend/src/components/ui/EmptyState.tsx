import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  /** It is the whole page, so its title is the heading. */
  alone?: boolean;
}

/** Never a blank page: it says what belongs here and offers the next step. */
export function EmptyState({ icon: Icon = Inbox, title, description, action, alone }: EmptyStateProps) {
  const Title = alone ? "h1" : "p";
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      {/* A label with nothing on it yet. */}
      <span aria-hidden className="mb-1 flex h-14 w-20 items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-slate-400">
        <Icon className="h-6 w-6" strokeWidth={1.5} />
      </span>
      <div>
        <Title className={alone ? "wide text-xl font-semibold text-slate-900" : "text-base font-semibold text-slate-900"}>{title}</Title>
        {description && <p className="mx-auto mt-1 max-w-md text-sm text-pretty text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}
