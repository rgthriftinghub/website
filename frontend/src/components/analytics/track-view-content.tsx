"use client";

import { useEffect } from "react";

import { trackProducts } from "@/lib/pixel";

/** Reports a product page view to the Meta Pixel. */
export function TrackViewContent({ productId, price }: { productId: string; price: string }) {
  useEffect(() => {
    trackProducts("ViewContent", [productId], Number(price));
  }, [productId, price]);
  return null;
}
