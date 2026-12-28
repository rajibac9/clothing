/**
 * /rack: the Rack (ADR 0022, 0023) as a preview for a store with another home.
 * For a store whose home is the Rack it redirects there: one address for it.
 */

import { notFound, redirect } from "next/navigation";
import { getWorld } from "@/lib/api-server.js";
import { rackDepartments } from "@/lib/rack-data.js";
import { RackHome } from "@/sections/rack/RackHome.jsx";

export const metadata = { title: "The rails", robots: { index: false } };

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function RackPage({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return null; // the layout already 404s
  if (world.story === "c-rack") redirect("/");
  if (!world.demo) notFound(); // a preview for demo stores, not a page of a real shop
  const departments = await rackDepartments(site);
  if (departments.length === 0) notFound();

  return (
    <main id="main">
      <RackHome world={world} host={site} departments={departments} />
    </main>
  );
}
