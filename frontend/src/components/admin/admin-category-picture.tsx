"use client";

import { useState } from "react";

import { listCategories, updateAdminCategory, uploadAdminProductImage } from "@/lib/api/catalog";
import type { CategoryDetail } from "@/lib/api/types";
import {
  CATEGORY_CARDS_KEY,
  getAdminHomepageContent,
  getHomepageContent,
  legacyCategoryCards,
  parseCategoryCards,
  saveAdminHomepageContent,
  serializeCategoryCards,
} from "@/lib/homepage-content";

/**
 * "Change picture" / "Remove picture" for one parent category on the admin
 * Categories page. The picture is saved straight away as the category's own
 * image (used by its homepage card and its category page banner).
 *
 * A homepage card can carry its own picture (set under Homepage content →
 * Category cards), which wins over the category's image. When the person also
 * manages homepage content, that card picture is cleared so the newest picture
 * shows; otherwise they are told why the homepage still shows the old one.
 */
export function AdminCategoryPicture({
  category,
  canManageHomepage,
  className,
  onChanged,
  onError,
}: {
  category: CategoryDetail;
  canManageHomepage: boolean;
  className: string;
  onChanged: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState("");

  async function homepageNote(): Promise<string> {
    try {
      if (canManageHomepage) {
        const content = await getAdminHomepageContent();
        const saved = parseCategoryCards(content);
        const cards = saved ?? legacyCategoryCards(await listCategories(), content);
        const card = cards.find((entry) => entry.category_id === category.id);
        if (!card || !card.image.trim()) return "";
        const next = cards.map((entry) =>
          entry.category_id === category.id ? { ...entry, image: "", alt: "" } : entry
        );
        await saveAdminHomepageContent({ [CATEGORY_CARDS_KEY]: serializeCategoryCards(next) });
        return "";
      }
      const content = await getHomepageContent();
      const cards = parseCategoryCards(content) ?? legacyCategoryCards(await listCategories(), content);
      const card = cards.find((entry) => entry.category_id === category.id);
      return card?.image.trim()
        ? " The homepage card still uses its own picture from Homepage content. Ask the admin to clear it there."
        : "";
    } catch {
      return " The category page is updated, but the homepage card could not be checked. Look at Homepage content → Category cards.";
    }
  }

  async function change(file: File | undefined) {
    if (!file) return;
    setBusy("0");
    try {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file (JPG, PNG or WebP).");
      const uploaded = await uploadAdminProductImage(file, (percent) => setBusy(String(percent)));
      await updateAdminCategory(category.id, { image_url: uploaded.image_url });
      const note = await homepageNote();
      onChanged(`Picture for “${category.name}” changed. The shop shows it within about a minute.${note}`);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Could not change the picture.");
    } finally {
      setBusy("");
    }
  }

  async function remove() {
    if (!window.confirm(`Remove the picture for “${category.name}”? The homepage card goes back to its default picture.`)) return;
    setBusy("remove");
    try {
      await updateAdminCategory(category.id, { image_url: null });
      onChanged(`Picture for “${category.name}” removed.`);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Could not remove the picture.");
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <label className={`${className} cursor-pointer ${busy ? "pointer-events-none opacity-50" : ""}`}>
        {busy && busy !== "remove"
          ? `Uploading ${busy}%…`
          : category.image_url
            ? "Change picture"
            : "Add picture"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={Boolean(busy)}
          onChange={(event) => {
            void change(event.target.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </label>
      {category.image_url ? (
        <button type="button" className={className} disabled={Boolean(busy)} onClick={() => void remove()}>
          {busy === "remove" ? "Removing…" : "Remove picture"}
        </button>
      ) : null}
    </>
  );
}
