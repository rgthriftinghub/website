"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MediaImage as Image } from "@/components/ui/media-image";
import { ApiClientError } from "@/lib/api/client";
import { uploadAdminProductImage } from "@/lib/api/catalog";
import type { Category } from "@/lib/api/types";
import {
  CATEGORY_CARDS_KEY,
  legacyCategoryCards,
  parseCategoryCards,
  saveAdminHomepageContent,
  serializeCategoryCards,
  type CategoryCardConfig,
  type HomepageContent,
} from "@/lib/homepage-content";

type Message = { tone: "ok" | "error"; text: string };

/**
 * Editor for the homepage "Shop by category" cards: add, edit, reorder and
 * remove. Removing a card only takes it off the homepage; the category and its
 * products are not changed. Used by admins and by staff with the settings
 * permission (the API enforces that).
 */
export function AdminCategoryCards({ saved, categories }: { saved: HomepageContent; categories: Category[] }) {
  const [cards, setCards] = useState<CategoryCardConfig[] | null>(null);
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const [dirty, setDirty] = useState(false);

  // Start from the saved list, or from what the homepage shows today.
  const initial = useMemo(
    () => parseCategoryCards(saved) ?? (categories.length ? legacyCategoryCards(categories, saved) : null),
    [saved, categories]
  );
  const list = cards ?? initial ?? [];
  const byId = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const available = categories.filter((category) => !list.some((card) => card.category_id === category.id));

  function update(next: CategoryCardConfig[]) {
    setCards(next);
    setDirty(true);
    setMessage(null);
  }
  const patch = (index: number, changes: Partial<CategoryCardConfig>) =>
    update(list.map((card, i) => (i === index ? { ...card, ...changes } : card)));

  function move(index: number, by: -1 | 1) {
    const target = index + by;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    update(next);
  }

  function remove(index: number) {
    const card = list[index];
    const name = card.title.trim() || byId.get(card.category_id)?.name || "this card";
    const ok = window.confirm(
      `Remove the "${name}" card from the homepage?\n\nThe category and its products stay in the shop. You can add the card back at any time. Press Save to publish.`
    );
    if (ok) update(list.filter((_, i) => i !== index));
  }

  function add() {
    if (!adding) return;
    update([...list, { category_id: adding, title: "", image: "", alt: "" }]);
    setAdding("");
  }

  async function upload(index: number, file: File | undefined) {
    if (!file) return;
    const key = `upload:${index}`;
    setBusy(key);
    setMessage(null);
    try {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
      const uploaded = await uploadAdminProductImage(file, (percent) => setBusy(`${key}:${percent}`));
      patch(index, { image: uploaded.image_url });
      setMessage({ tone: "ok", text: "Image uploaded. Press Save to publish it." });
    } catch (cause) {
      setMessage({ tone: "error", text: cause instanceof Error ? cause.message : "Could not upload the image." });
    } finally {
      setBusy("");
    }
  }

  async function save() {
    setBusy("save");
    setMessage(null);
    try {
      // "[]" (not an empty value) so that removing every card hides the section
      // instead of falling back to "show all categories".
      await saveAdminHomepageContent({ [CATEGORY_CARDS_KEY]: serializeCategoryCards(list) });
      setDirty(false);
      setMessage({ tone: "ok", text: "Category cards saved. The homepage updates within about a minute." });
    } catch (cause) {
      const text =
        cause instanceof ApiClientError && Array.isArray(cause.detail)
          ? cause.detail.map((entry) => (entry as { msg?: string }).msg).filter(Boolean).join("; ")
          : cause instanceof Error
            ? cause.message
            : "Could not save.";
      setMessage({ tone: "error", text: text || "Could not save." });
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="space-y-4 border border-line bg-paper p-5 lg:col-span-2">
      <div>
        <h2 className="font-display text-xl">Category cards</h2>
        <p className="mt-1 text-xs text-ink-muted">
          The cards under &ldquo;Shop by category&rdquo;, in homepage order. Removing a card only hides it on the
          homepage; the category and its products are not changed. Leave title or image empty to use the
          category&rsquo;s own.
        </p>
      </div>

      {!categories.length ? <p className="text-sm text-stone">Loading categories…</p> : null}
      {categories.length && list.length === 0 ? (
        <p className="text-sm text-ink-muted">No cards. The &ldquo;Shop by category&rdquo; section is hidden on the homepage.</p>
      ) : null}

      <ol className="space-y-3">
        {list.map((card, index) => {
          const category = byId.get(card.category_id);
          const preview = card.image || category?.image_url || "";
          const uploading = busy.startsWith(`upload:${index}`);
          return (
            <li key={`${card.category_id}-${index}`} className="grid gap-4 border border-line p-4 sm:grid-cols-[7rem_1fr_auto]">
              <div className="relative h-36 w-28 overflow-hidden border border-line bg-paper-alt">
                {preview ? <Image src={preview} alt="" fill sizes="112px" className="object-cover" /> : null}
              </div>

              <div className="space-y-3 text-sm">
                <p className="font-semibold">
                  {index + 1}. {category ? category.name : "Category no longer exists (hidden on the homepage)"}
                </p>
                <label className="block">
                  Card title
                  <input
                    value={card.title}
                    maxLength={160}
                    placeholder={category?.name ?? ""}
                    onChange={(event) => patch(index, { title: event.target.value })}
                    className="mt-1 block h-10 w-full border border-line px-3"
                  />
                </label>
                <label className="block">
                  Image description (alt text)
                  <input
                    value={card.alt}
                    maxLength={160}
                    placeholder={category?.name ?? ""}
                    onChange={(event) => patch(index, { alt: event.target.value })}
                    className="mt-1 block h-10 w-full border border-line px-3"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center border border-line-strong px-3 py-1.5 text-xs font-semibold uppercase tracking-wider hover:border-ink">
                    {uploading ? `Uploading ${busy.split(":")[2] ?? 0}%…` : card.image ? "Replace image" : "Upload image"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={Boolean(busy)}
                      onChange={(event) => {
                        void upload(index, event.target.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  {card.image ? (
                    <button type="button" className="text-xs underline" onClick={() => patch(index, { image: "" })}>
                      Use category image
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="flex gap-2 sm:flex-col">
                <button
                  type="button"
                  aria-label="Move up"
                  disabled={index === 0 || Boolean(busy)}
                  onClick={() => move(index, -1)}
                  className="grid size-9 place-items-center border border-line hover:border-ink disabled:opacity-30"
                >
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label="Move down"
                  disabled={index === list.length - 1 || Boolean(busy)}
                  onClick={() => move(index, 1)}
                  className="grid size-9 place-items-center border border-line hover:border-ink disabled:opacity-30"
                >
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label="Remove card from homepage"
                  disabled={Boolean(busy)}
                  onClick={() => remove(index)}
                  className="grid size-9 place-items-center border border-line text-danger hover:border-danger disabled:opacity-30"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      {available.length ? (
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="block">
            Add a card
            <select
              value={adding}
              onChange={(event) => setAdding(event.target.value)}
              className="mt-1 block h-10 min-w-56 border border-line bg-paper px-3"
            >
              <option value="">Choose a category…</option>
              {available.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <Button type="button" variant="secondary" disabled={!adding || Boolean(busy)} onClick={add}>
            Add card
          </Button>
        </div>
      ) : null}

      {message ? (
        <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm text-danger" : "text-sm text-green-800"}>
          {message.text}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <Button type="button" disabled={Boolean(busy) || !categories.length} onClick={() => void save()}>
          {busy === "save" ? "Saving…" : "Save category cards"}
        </Button>
        {dirty ? <span className="text-xs text-stone">Unsaved changes</span> : null}
      </div>
    </section>
  );
}
