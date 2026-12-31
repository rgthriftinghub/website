"use client";

import { useEffect } from "react";

const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/**
 * Remembers the `fbclid` Meta adds to links opened from Facebook or Instagram.
 *
 * Kept in a first-party cookie, in Meta's `_fbc` format, so the checkout request
 * carries it to the backend, which saves it on the order. The newest click wins.
 * The backend reads this cookie by name in app/services/meta_capi.py.
 */
export function AdClickCapture() {
  useEffect(() => {
    const fbclid = new URLSearchParams(window.location.search).get("fbclid");
    if (!fbclid || !/^[\w.-]{1,500}$/.test(fbclid)) return;
    // A refresh keeps the original click time.
    if (document.cookie.split("; ").some((c) => c.startsWith("rg_fbclick=") && c.endsWith(`.${fbclid}`))) return;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `rg_fbclick=fb.1.${Date.now()}.${fbclid}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  }, []);
  return null;
}
