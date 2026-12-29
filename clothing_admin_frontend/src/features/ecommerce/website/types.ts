import type { WebsiteSettings } from "@/types/website";
import type { WebsiteDraft } from "../websiteDraft";

/** What every tab of the website page works on: one draft, saved together. */
export interface WebsiteTabProps {
  saved: WebsiteSettings;
  draft: WebsiteDraft;
  set: <K extends keyof WebsiteDraft>(key: K, value: WebsiteDraft[K]) => void;
}
