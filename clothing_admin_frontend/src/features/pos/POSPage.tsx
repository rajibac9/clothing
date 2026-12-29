import { useQuery } from "@tanstack/react-query";

import { posApi } from "@/api/services/pos";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useAuth } from "@/auth/AuthContext";
import { OpenRegisterPanel } from "./OpenRegisterPanel";
import { POSTerminal } from "./POSTerminal";

/** Resolves whether the current cashier already has an open session
 * (spec section 8: a cashier's own register state) before showing the
 * terminal -- opening a session is a real, required backend precondition
 * (apps.pos.services.sessions.open_session), never assumed client-side. */
export function POSPage() {
  const { user } = useAuth();

  const { data: sessions, isLoading } = useQuery({ queryKey: ["pos-sessions"], queryFn: posApi.listOpenSessions });

  if (isLoading) return <FullPageSpinner />;

  const mySession = sessions?.find((s) => s.cashier_email === user?.email);

  return (
    <div className="h-[calc(100vh-8rem)]">
      {mySession ? <POSTerminal session={mySession} /> : <OpenRegisterPanel />}
    </div>
  );
}
