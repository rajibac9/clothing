import { useMemo, useState } from "react";
import { ChevronDown, ChevronsLeft, ChevronsRight } from "lucide-react";
import { NavLink } from "react-router-dom";

import { NAVIGATION, type NavSection } from "@/app/config/navigation";
import { useTenant } from "@/app/providers/TenantProvider";
import { useCan } from "@/permissions/useCan";
import { cn } from "@/utils/cn";

const COLLAPSE_KEY = "erp.sidebarCollapsed";

function visibleSections(sections: NavSection[], can: (c: string) => boolean, canAny: (c: string[]) => boolean, isPlatformAdmin: boolean) {
  const allowed = (permission?: string | string[]) => {
    if (!permission) return true;
    return Array.isArray(permission) ? canAny(permission) : can(permission);
  };
  return sections
    .filter((s) => allowed(s.permission) && (!s.platformOnly || isPlatformAdmin))
    .map((s) => ({ ...s, items: s.items?.filter((i) => allowed(i.permission)) }))
    .filter((s) => !s.items || s.items.length > 0);
}

export function Sidebar({ mobileOpen, onCloseMobile }: { mobileOpen: boolean; onCloseMobile: () => void }) {
  const { can, canAny } = useCan();
  const { role } = useTenant();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const sections = useMemo(() => visibleSections(NAVIGATION, can, canAny, role === "superadmin"), [can, canAny, role]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      localStorage.setItem(COLLAPSE_KEY, prev ? "0" : "1");
      return !prev;
    });
  };

  const linkClasses = ({ isActive }: { isActive: boolean }) =>
    cn(
      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
      isActive ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100",
    );

  const content = (
    <nav className="flex h-full flex-col gap-1 overflow-y-auto px-2 py-3">
      {sections.map((section) => {
        const Icon = section.icon;
        const key = section.label ?? section.to ?? "root";

        if (!section.items) {
          return (
            <NavLink key={key} to={section.to!} className={linkClasses} onClick={onCloseMobile}>
              <Icon className="h-4.5 w-4.5 shrink-0" />
              {!collapsed && <span>{section.label ?? "Dashboard"}</span>}
            </NavLink>
          );
        }

        const isOpen = openGroup === key || !collapsed;
        return (
          <div key={key}>
            <button
              type="button"
              onClick={() => setOpenGroup((g) => (g === key ? null : key))}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100"
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">{section.label}</span>
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-180")} />
                </>
              )}
            </button>
            {!collapsed && isOpen && (
              <div className="ml-4 flex flex-col gap-0.5 border-l border-slate-100 pl-3">
                {section.items!.map((item) => (
                  <NavLink key={item.to} to={item.to} className={linkClasses} onClick={onCloseMobile}>
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-all md:flex",
          collapsed ? "w-16" : "w-64",
        )}
      >
        {content}
        <button
          type="button"
          onClick={toggleCollapsed}
          className="flex items-center justify-center gap-2 border-t border-slate-100 py-2.5 text-slate-400 hover:text-slate-600"
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
        </button>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={onCloseMobile} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">{content}</aside>
        </div>
      )}
    </>
  );
}
