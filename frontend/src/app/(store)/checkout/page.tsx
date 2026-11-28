import type { Metadata } from "next";

import { CheckoutView } from "@/components/checkout/checkout-view";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Complete your RG Thrifting Hub order.",
  robots: { index: false },
};

// No account needed. Signed-in customers use their saved addresses; everyone
// else fills in delivery details on the page.
export default function CheckoutPage() {
  return <CheckoutView />;
}
