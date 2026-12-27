"use client";

/**
 * Pick individual products for a sale campaign.
 *
 * Lists active products only: a campaign on an archived product would never be
 * seen. The selection is held by the parent form as id → name, so it survives
 * searching, changing category, and loading an existing campaign.
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { MediaImage } from "@/components/ui/media-image";
import { listProducts } from "@/lib/api/catalog";
import { formatPrice } from "@/lib/format";
import type { Category, ProductListItem } from "@/lib/api/types";

const FIELD =
  "w-full border border-line bg-paper px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-stone focus:border-gold";
const LABEL = "text-[11px] font-semibold uppercase tracking-[0.12em] text-stone";
const PAGE_SIZE = 24;
const SEARCH_DELAY_MS = 300;

export type PickedProducts = Record<string, string>;

export function AdminProductPicker({
  categories,
  picked,
  onChange,
}: {
  categories: Category[];
  picked: PickedProducts;
  onChange: (next: PickedProducts) => void;
}) {
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ProductListItem[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setApplied(search.trim());
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    listProducts({
      search: applied || undefined,
      category: category || undefined,
      page,
      page_size: PAGE_SIZE,
    })
      .then((result) => {
        if (cancelled) return;
        setFailed(false);
        setTotal(result.total);
        setItems((current) => (page === 1 ? result.items : [...current, ...result.items]));
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [applied, category, page]);

  function toggle(product: ProductListItem) {
    const next = { ...picked };
    if (product.id in next) delete next[product.id];
    else next[product.id] = product.name;
    onChange(next);
  }

  const pickedEntries = Object.entries(picked);
  const allShownPicked = items.length > 0 && items.every((product) => product.id in picked);

  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Find products</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              // Enter here must search, not save the campaign.
              if (event.key === "Enter") event.preventDefault();
            }}
            placeholder="Name or item code"
            className={FIELD}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Show from</span>
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
            className={FIELD}
          >
            <option value="">All categories</option>
            {categories.map((entry) => (
              <option key={entry.id} value={entry.slug}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {failed ? (
        <p role="alert" className="text-sm text-danger">
          Could not load products. Change the search to try again.
        </p>
      ) : total === null ? (
        <p className="text-sm text-stone">Loading products…</p>
      ) : total === 0 ? (
        <p className="text-sm text-stone">No products match.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <span>
              Showing {items.length} of {total}
            </span>
            <button
              type="button"
              className="font-semibold text-gold-deep hover:text-ink"
              onClick={() => {
                const next = { ...picked };
                for (const product of items) {
                  if (allShownPicked) delete next[product.id];
                  else next[product.id] = product.name;
                }
                onChange(next);
              }}
            >
              {allShownPicked ? "Unselect all shown" : "Select all shown"}
            </button>
          </div>
          <ul className="max-h-96 divide-y divide-line overflow-y-auto border border-line">
            {items.map((product) => {
              const image = product.images.find((entry) => entry.is_primary) ?? product.images[0];
              return (
                <li key={product.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-paper-alt">
                    <input
                      type="checkbox"
                      checked={product.id in picked}
                      onChange={() => toggle(product)}
                      className="accent-gold"
                    />
                    <span className="relative size-12 shrink-0 overflow-hidden bg-paper-alt">
                      {image ? (
                        <MediaImage
                          src={image.image_url}
                          alt=""
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">{product.name}</span>
                      <span className="block text-xs text-stone">
                        {[product.item_code, product.category?.name].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="text-sm tabular-nums text-ink">
                      {formatPrice(product.regular_price)}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {items.length < total ? (
            <Button type="button" variant="secondary" onClick={() => setPage((value) => value + 1)}>
              Show more
            </Button>
          ) : null}
        </>
      )}

      <div>
        <p className={LABEL} aria-live="polite">
          {pickedEntries.length} selected
        </p>
        {pickedEntries.length > 0 ? (
          <ul className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
            {pickedEntries.map(([id, name]) => (
              <li key={id}>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  onClick={() => {
                    const next = { ...picked };
                    delete next[id];
                    onChange(next);
                  }}
                  className="max-w-64 truncate border border-line bg-paper px-2 py-1 text-xs text-ink hover:border-danger"
                >
                  {name} ×
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-stone">Tick at least one product.</p>
        )}
      </div>
    </div>
  );
}
