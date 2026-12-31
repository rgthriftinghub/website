"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import * as commerce from "@/lib/api/commerce";
import { getCurrentUser, logout } from "@/lib/api/catalog";
import { ApiClientError } from "@/lib/api/client";
import type { Cart, GuestCartLine, User } from "@/lib/api/types";

/**
 * Shared session, bag, and wishlist state.
 *
 * These all depend on the HTTP-only session cookie, which only the browser can
 * send, so they are loaded client-side once and shared through context instead
 * of being refetched by every component that needs a count.
 */
interface StoreState {
  user: User | null;
  isAuthenticated: boolean;
  /** True until the first session check resolves, so UI can avoid flashing. */
  isLoading: boolean;
  cart: Cart | null;
  cartCount: number;
  /** The visitor's bag lines when shopping without an account. */
  guestBagLines: () => GuestCartLine[];
  /** Empty the browser-held bag after a guest order is placed. */
  clearGuestBag: () => void;
  wishlistIds: Set<string>;
  wishlistCount: number;
  refreshSession: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addToCart: (variantId: string, quantity?: number) => Promise<void>;
  updateCartItem: (itemId: string, quantity: number) => Promise<void>;
  removeCartItem: (itemId: string) => Promise<void>;
  toggleWishlist: (productId: string) => Promise<boolean>;
  isWishlisted: (productId: string) => boolean;
  signOut: () => Promise<void>;
}

const StoreContext = createContext<StoreState | null>(null);
const GUEST_WISHLIST_KEY = "rgthriftinghub-guest-wishlist";

function guestWishlistIds(): Set<string> {
  try {
    const value = localStorage.getItem(GUEST_WISHLIST_KEY);
    const parsed: unknown = value ? JSON.parse(value) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string").slice(0, 50) : []);
  } catch {
    return new Set();
  }
}

const GUEST_BAG_KEY = "rgthriftinghub-guest-bag";
const MAX_GUEST_LINES = 50;
const MAX_LINE_QUANTITY = 10;

/**
 * Bag for visitors without an account, kept in localStorage as variant ids and
 * quantities only. Prices and stock always come from the backend preview.
 */
function readGuestBag(): GuestCartLine[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(GUEST_BAG_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (line): line is GuestCartLine =>
          typeof line?.product_variant_id === "string" &&
          Number.isInteger(line?.quantity) &&
          line.quantity > 0
      )
      .map((line) => ({
        product_variant_id: line.product_variant_id,
        quantity: Math.min(line.quantity, MAX_LINE_QUANTITY),
      }))
      .slice(0, MAX_GUEST_LINES);
  } catch {
    return [];
  }
}

function writeGuestBag(lines: GuestCartLine[]): void {
  try {
    if (lines.length) localStorage.setItem(GUEST_BAG_KEY, JSON.stringify(lines));
    else localStorage.removeItem(GUEST_BAG_KEY);
  } catch {
    // Storage can be unavailable (private mode); the bag then lasts for the visit.
  }
}

async function priceGuestBag(): Promise<Cart> {
  const lines = readGuestBag();
  try {
    return await commerce.previewGuestCart(lines);
  } catch (error) {
    // A product removed from the catalogue makes the preview fail; drop lines
    // one by one so the rest of the bag still shows.
    if (error instanceof ApiClientError && error.status === 404 && lines.length) {
      const kept: GuestCartLine[] = [];
      for (const line of lines) {
        try {
          await commerce.previewGuestCart([...kept, line]);
          kept.push(line);
        } catch {
          // skip the missing product
        }
      }
      writeGuestBag(kept);
      return commerce.previewGuestCart(kept);
    }
    throw error;
  }
}

/** Move a guest bag into the account cart after signing in. */
async function mergeGuestBagIntoAccount(): Promise<void> {
  const lines = readGuestBag();
  if (!lines.length) return;
  for (const line of lines) {
    // A line the account cart refuses (sold out, already there) is dropped.
    await commerce.addToCart(line.product_variant_id, line.quantity).catch(() => undefined);
  }
  writeGuestBag([]);
}

export function useStore(): StoreState {
  const context = useContext(StoreContext);
  if (context === null) {
    throw new Error("useStore must be used inside StoreProvider");
  }
  return context;
}

/** A promise that opens once, for actions that must wait for the first load. */
function createGate(): { opened: Promise<void>; open: () => void } {
  let open = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [cart, setCart] = useState<Cart | null>(null);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  // Until the first session check finishes, `user`, the bag, and the wishlist
  // are unknown. A tap in that window must wait: acting at once would treat a
  // signed-in shopper as a guest, and the load would then overwrite the result.
  // The refs give a waiting action the loaded values, not those it closed over.
  const [firstLoad] = useState(createGate);
  const userRef = useRef<User | null>(null);
  const wishlistRef = useRef<Set<string>>(new Set());

  const applyUser = useCallback((next: User | null) => {
    userRef.current = next;
    setUser(next);
  }, []);
  const applyWishlist = useCallback((next: Set<string>) => {
    wishlistRef.current = next;
    setWishlistIds(next);
  }, []);

  const loadCustomerData = useCallback(async () => {
    const [cartResult, wishlistResult] = await Promise.allSettled([
      commerce.getCart(),
      commerce.getWishlistIds(),
    ]);
    setCart(cartResult.status === "fulfilled" ? cartResult.value : null);
    applyWishlist(
      wishlistResult.status === "fulfilled" ? new Set(wishlistResult.value) : new Set()
    );
  }, [applyWishlist]);

  const refreshSession = useCallback(async () => {
    try {
      const signedIn = await getCurrentUser();
      applyUser(signedIn);
      const guests = guestWishlistIds();
      const failed = (await Promise.all([...guests].map(async (id) =>
        (await commerce.addToWishlist(id).then(() => false).catch(() => true)) ? id : null
      ))).filter((id): id is string => id !== null);
      if (failed.length) localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(failed));
      else localStorage.removeItem(GUEST_WISHLIST_KEY);
      await mergeGuestBagIntoAccount();
      await loadCustomerData();
    } catch {
      // Keep anonymous wishlist selections and the bag in browser storage.
      applyUser(null);
      setCart(await priceGuestBag().catch(() => null));
      applyWishlist(guestWishlistIds());
    } finally {
      setIsLoading(false);
    }
  }, [loadCustomerData, applyUser, applyWishlist]);

  // The initial load runs as a guarded promise chain rather than calling the
  // async `refreshSession` directly, so no state is set after unmount and the
  // effect never appears to set state synchronously.
  useEffect(() => {
    let cancelled = false;
    getCurrentUser()
      .then(async (signedIn) => {
        if (cancelled) return;
        applyUser(signedIn);
        const guests = guestWishlistIds();
        const failed = (await Promise.all([...guests].map(async (id) =>
          (await commerce.addToWishlist(id).then(() => false).catch(() => true)) ? id : null
        ))).filter((id): id is string => id !== null);
        if (failed.length) localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(failed));
        else localStorage.removeItem(GUEST_WISHLIST_KEY);
        await mergeGuestBagIntoAccount();
        await loadCustomerData();
      })
      .catch(async () => {
        if (cancelled) return;
        applyUser(null);
        applyWishlist(guestWishlistIds());
        const guestCart = await priceGuestBag().catch(() => null);
        if (!cancelled) setCart(guestCart);
      })
      .finally(() => {
        if (cancelled) return;
        setIsLoading(false);
        firstLoad.open();
      });
    return () => {
      cancelled = true;
    };
  }, [loadCustomerData, applyUser, applyWishlist, firstLoad]);

  const refreshCart = useCallback(async () => {
    try {
      setCart(user ? await commerce.getCart() : await priceGuestBag());
    } catch {
      setCart(null);
    }
  }, [user]);

  // Account cart mutations return the whole updated cart, so state stays in
  // step with the backend without a follow-up request. Guest mutations update
  // the browser bag and re-price it on the server.
  const addToCart = useCallback(
    async (variantId: string, quantity = 1) => {
      await firstLoad.opened;
      if (userRef.current) {
        setCart(await commerce.addToCart(variantId, quantity));
        return;
      }
      const previous = readGuestBag();
      const lines = previous.map((line) => ({ ...line }));
      const existing = lines.find((line) => line.product_variant_id === variantId);
      if (existing) existing.quantity = Math.min(existing.quantity + quantity, MAX_LINE_QUANTITY);
      else if (lines.length < MAX_GUEST_LINES) lines.push({ product_variant_id: variantId, quantity });
      else throw new ApiClientError("Your bag is full.", 400);
      const priced = await commerce.previewGuestCart(lines);
      const line = priced.items.find((item) => item.product_variant_id === variantId);
      if (line && !line.is_available) {
        // Match the account cart: refuse rather than store an unbuyable line.
        throw new ApiClientError(line.unavailable_reason ?? "This item is not available.", 400);
      }
      writeGuestBag(lines);
      setCart(priced);
    },
    [firstLoad]
  );

  const updateCartItem = useCallback(
    async (itemId: string, quantity: number) => {
      if (user) {
        setCart(await commerce.updateCartItem(itemId, quantity));
        return;
      }
      // Guest bag lines are identified by their variant id.
      const lines = readGuestBag().map((line) =>
        line.product_variant_id === itemId
          ? { ...line, quantity: Math.max(1, Math.min(quantity, MAX_LINE_QUANTITY)) }
          : line
      );
      writeGuestBag(lines);
      setCart(await commerce.previewGuestCart(lines));
    },
    [user]
  );

  const removeCartItem = useCallback(
    async (itemId: string) => {
      if (user) {
        setCart(await commerce.removeCartItem(itemId));
        return;
      }
      const lines = readGuestBag().filter((line) => line.product_variant_id !== itemId);
      writeGuestBag(lines);
      setCart(await commerce.previewGuestCart(lines));
    },
    [user]
  );

  const guestBagLines = useCallback(() => readGuestBag(), []);

  const clearGuestBag = useCallback(() => {
    writeGuestBag([]);
    setCart((current) =>
      current
        ? { ...current, items: [], item_count: 0, has_unavailable_items: false }
        : current
    );
  }, []);

  const toggleWishlist = useCallback(
    async (productId: string): Promise<boolean> => {
      // What the shopper asked for, judged by the heart they saw when tapping.
      const save = !wishlistIds.has(productId);
      await firstLoad.opened;
      if (wishlistRef.current.has(productId) === save) return save;

      if (userRef.current) {
        if (save) await commerce.addToWishlist(productId);
        else await commerce.removeFromWishlist(productId);
      }
      const next = new Set(wishlistRef.current);
      if (!save) next.delete(productId);
      else if (userRef.current || next.size < 50) next.add(productId);
      if (!userRef.current) localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify([...next]));
      applyWishlist(next);
      return save;
    },
    [wishlistIds, firstLoad, applyWishlist]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistIds.has(productId),
    [wishlistIds]
  );

  const signOut = useCallback(async () => {
    // Clear local state regardless of the response: the cookie is gone either
    // way, so the UI must not keep showing a signed-in bag.
    await logout().catch(() => undefined);
    localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify([...wishlistIds].slice(0, 50)));
    applyUser(null);
    setCart(await priceGuestBag().catch(() => null));
    applyWishlist(new Set(wishlistIds));
  }, [wishlistIds, applyUser, applyWishlist]);

  const value = useMemo<StoreState>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      cart,
      cartCount: cart?.item_count ?? 0,
      guestBagLines,
      clearGuestBag,
      wishlistIds,
      wishlistCount: wishlistIds.size,
      refreshSession,
      refreshCart,
      addToCart,
      updateCartItem,
      removeCartItem,
      toggleWishlist,
      isWishlisted,
      signOut,
    }),
    [
      user,
      isLoading,
      cart,
      guestBagLines,
      clearGuestBag,
      wishlistIds,
      refreshSession,
      refreshCart,
      addToCart,
      updateCartItem,
      removeCartItem,
      toggleWishlist,
      isWishlisted,
      signOut,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Human-readable message from an API failure, for inline form errors. */
export function errorMessage(error: unknown, fallback = "Something went wrong."): string {
  if (error instanceof ApiClientError) return error.message;
  return fallback;
}
