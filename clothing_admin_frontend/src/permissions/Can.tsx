import type { ReactNode } from "react";

import { useCan } from "./useCan";

interface CanProps {
  /** A single permission code, or an array (any one matching passes). */
  code: string | string[];
  children: ReactNode;
  fallback?: ReactNode;
}

/** Declarative permission gate for menu items, buttons, and page sections. */
export function Can({ code, children, fallback = null }: CanProps) {
  const { can, canAny } = useCan();
  const allowed = Array.isArray(code) ? canAny(code) : can(code);
  return allowed ? <>{children}</> : <>{fallback}</>;
}
