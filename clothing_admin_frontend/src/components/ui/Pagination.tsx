import { ChevronLeft, ChevronRight } from "lucide-react";

import { formatNumber } from "@/utils/format";

import { Button } from "./Button";

interface PaginationProps {
  page: number;
  pageSize: number;
  count: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageSize, count, onPageChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const from = count === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(count, page * pageSize);

  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-2.5 text-[13px] tabular-nums text-slate-500">
      <p>
        <span className="font-medium text-slate-700">
          {formatNumber(from)}–{formatNumber(to)}
        </span>{" "}
        of <span className="font-medium text-slate-700">{formatNumber(count)}</span>
      </p>
      {totalPages > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-1.5">
          <span className="mr-1.5 hidden sm:inline">
            Page {page} of {totalPages}
          </span>
          <Button variant="outline" size="sm" className="px-2" aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" className="px-2" aria-label="Next page" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </nav>
      )}
    </div>
  );
}
