import { useNavigate } from "react-router-dom";

import { OPEN_SHOP_KEY } from "@/api/tenantStore";

/** Go into a shop and work in it as its administrator. The server writes the visit down. */
export function useOpenShop() {
  const navigate = useNavigate();
  return (id: string, page = "/app/dashboard") => {
    localStorage.setItem(OPEN_SHOP_KEY, id);
    navigate(page);
  };
}
