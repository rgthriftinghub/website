import type { Metadata } from "next";

import { AddressBookView } from "@/components/account/address-book-view";
import { RequireAuth } from "@/components/providers/require-auth";

export const metadata: Metadata = {
  title: "Your addresses",
  robots: { index: false },
};

export default function AddressesPage() {
  return (
    <RequireAuth title="Sign in to manage addresses">
      <AddressBookView />
    </RequireAuth>
  );
}
