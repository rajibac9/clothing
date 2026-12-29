import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";

export interface MoreAction {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** What somebody rarely does with a record. The page keeps one or two buttons in
 * the open; the rest, and everything that takes something away, is in here. */
export function MoreMenu({ actions, label = "More" }: { actions: (MoreAction | false | null | undefined)[]; label?: string }) {
  const shown = actions.filter((a): a is MoreAction => !!a);
  if (!shown.length) return null;
  return (
    <Dropdown
      trigger={({ open, toggle }) => (
        <Button type="button" variant="outline" aria-haspopup="true" aria-expanded={open} aria-label={label} title={label} className="w-10 px-0! [&_svg]:shrink-0" onClick={toggle}>
          <Ellipsis className="h-4 w-4" />
        </Button>
      )}
    >
      {(close) =>
        shown.map((a) => (
          <DropdownItem
            key={a.label}
            danger={a.danger}
            disabled={a.disabled}
            onClick={() => {
              close();
              a.onClick();
            }}
          >
            {a.icon}
            {a.label}
          </DropdownItem>
        ))
      }
    </Dropdown>
  );
}
