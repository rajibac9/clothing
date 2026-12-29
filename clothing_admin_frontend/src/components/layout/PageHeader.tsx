import { useEffect, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "@/utils/cn";

export interface Breadcrumb {
  label: string;
  to?: string;
}

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  breadcrumbs?: Breadcrumb[];
  /** A shop's weave or a photo, before the title. */
  mark?: ReactNode;
}

/** Title, trail and buttons at the top of every page. It also names the
 * browser tab, so that five open orders can be told apart. */
export function PageHeader({ title, description, action, breadcrumbs, mark }: PageHeaderProps) {
  const name = typeof title === "string" ? title : (breadcrumbs?.at(-1)?.label ?? "");
  useEffect(() => {
    if (!name) return;
    const before = document.title;
    document.title = name;
    return () => {
      document.title = before;
    };
  }, [name]);

  return (
    <div className="flex flex-col gap-2">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1 text-[13px] text-slate-500">
            {breadcrumbs.map((b, i) => (
              <li key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight aria-hidden className="h-3.5 w-3.5 text-slate-400" />}
                {b.to ? (
                  <Link to={b.to} className="hover:text-slate-900 hover:underline">
                    {b.label}
                  </Link>
                ) : (
                  <span aria-current="page">{b.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className={cn("min-w-0", mark && "flex items-center gap-3.5")}>
          {mark}
          <div className="min-w-0">
          <h1 className="wide text-[1.625rem] leading-tight font-semibold text-slate-900">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-sm text-pretty text-slate-500">{description}</p>}
          </div>
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
    </div>
  );
}
