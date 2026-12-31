import type { ReactNode } from "react";
import { connection } from "next/server";

import { AdClickCapture } from "@/components/analytics/ad-click-capture";
import { MetaPixel } from "@/components/analytics/meta-pixel";
import { StoreShell } from "@/components/layout/store-shell";

/**
 * Storefront pages render per request.
 *
 * Without this they would be prerendered during `next build`, when the API is
 * not reachable, baking an empty catalogue into the build.
 *
 * `connection()` is used instead of `dynamic = "force-dynamic"`: force-dynamic
 * also turns every fetch into `no-store`, which silently disabled the 30 second
 * catalogue cache and made every page view hit the API several times.
 * With `connection()` the page still renders per request, but fetches that set
 * `revalidate` are served from the data cache.
 */
export default async function StoreLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <>
      <MetaPixel />
      <AdClickCapture />
      <StoreShell>{children}</StoreShell>
    </>
  );
}
