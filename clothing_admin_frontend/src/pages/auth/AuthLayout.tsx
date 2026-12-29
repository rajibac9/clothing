import { useEffect, type ReactNode } from "react";

import { ClothStack } from "@/components/shop/ClothStack";

/** Every page before the shop: the form, and beside it on a wide screen a shelf of cloth. */
export function AuthLayout({ title, description, children, footer }: { title: string; description?: ReactNode; children?: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | ERP for Nepal`;
  }, [title]);

  return (
    <div className="grid min-h-dvh grid-rows-[3.5rem_1fr] bg-surface lg:grid-cols-[minmax(30rem,1fr)_1.15fr] lg:grid-rows-1">
      <ClothStack className="overflow-hidden lg:order-2 lg:h-dvh" />
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <p className="wide text-sm font-semibold text-slate-900">ERP for Nepal</p>
        <div className="m-auto w-full max-w-sm py-10">
          <h1 className="wide text-3xl leading-tight font-semibold text-slate-900">{title}</h1>
          {description && <p className="mt-2 text-[15px] text-slate-500">{description}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-sm text-slate-500">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
