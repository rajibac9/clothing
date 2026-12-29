import { LogOut, Settings, User } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { initials } from "@/utils/format";

export function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  const name = `${user.first_name} ${user.last_name}`.trim() || user.email;

  return (
    <Dropdown
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label="User menu"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white"
        >
          {initials(name) || <User className="h-4 w-4" />}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="border-b border-slate-100 px-3 py-2">
            <p className="truncate text-sm font-medium text-slate-900">{name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <DropdownItem
            onClick={() => {
              close();
              navigate("/app/settings/preferences");
            }}
          >
            <Settings className="h-4 w-4" /> Preferences
          </DropdownItem>
          <DropdownItem
            danger
            onClick={async () => {
              close();
              await logout();
            }}
          >
            <LogOut className="h-4 w-4" /> Log out
          </DropdownItem>
        </>
      )}
    </Dropdown>
  );
}
