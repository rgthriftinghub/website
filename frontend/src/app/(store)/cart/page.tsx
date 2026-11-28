import type { Metadata } from "next";

import { CartView } from "@/components/cart/cart-view";

export const metadata: Metadata = {
  title: "Your Bag",
  description: "Review the pieces in your RG Thrifting Hub bag before checkout.",
  robots: { index: false },
};

// Open to everyone: visitors without an account keep their bag in the browser.
export default function CartPage() {
  return <CartView />;
}
