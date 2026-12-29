import type { ShopDetail } from "@/types/platform";

/** What to say once a shop or an owner was saved: whether the owner's email went out too. */
export function toldToast(shop: ShopDetail, email: string, title: string) {
  if (shop.told) return { variant: "success" as const, title, description: `We emailed ${email.trim()}.` };
  return { variant: "error" as const, title: `${title}, but the email was not sent`, description: "Check the mail settings of the server, then press Send a new link." };
}
