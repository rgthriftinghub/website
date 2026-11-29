/**
 * Admin-editable homepage content.
 *
 * Every editable block has a key here with its current hardcoded default. The
 * API returns only the keys someone has saved; anything missing falls back to
 * the default below, so the homepage looks the same until it is edited.
 */

import { apiRequest } from "@/lib/api/client";
import type { Category } from "@/lib/api/types";
import { HERO_SLIDES } from "@/lib/editorial";

export type HomepageContent = Record<string, string>;

export type HomepageField = {
  key: string;
  label: string;
  kind: "text" | "textarea" | "image";
  /** Shown when nothing is saved. Empty for images that follow live data. */
  fallback: string;
  hint?: string;
};

export type HomepageSection = { title: string; fields: HomepageField[] };

export const HERO_COUNT = HERO_SLIDES.length;

const ASSURANCE_DEFAULTS = [
  ["Honest grading", "New, Thrift or Export Quality — stated plainly on every product."],
  ["Checked by hand", "Inspected for wear, measured and photographed before listing."],
  ["Stock per size", "Availability is tracked for each waist and size, not guessed."],
] as const;

const t = (key: string, label: string, fallback: string, hint?: string): HomepageField => ({ key, label, kind: "text", fallback, hint });
const area = (key: string, label: string, fallback: string): HomepageField => ({ key, label, kind: "textarea", fallback });
const img = (key: string, label: string, fallback: string, hint: string): HomepageField => ({ key, label, kind: "image", fallback, hint });

export const HOMEPAGE_SECTIONS: HomepageSection[] = [
  ...HERO_SLIDES.map((slide, index) => {
    const n = index + 1;
    return {
      title: `Hero slide ${n}`,
      fields: [
        img(`hero.${n}.image`, "Banner image", "", "When empty, the default banner is used."),
        t(`hero.${n}.alt`, "Image description (alt text)", slide.alt),
        t(`hero.${n}.eyebrow`, "Small heading", slide.eyebrow),
        t(`hero.${n}.title`, "Headline", slide.title),
        t(`hero.${n}.title_accent`, "Headline (gold second line)", slide.titleAccent),
        area(`hero.${n}.body`, "Text", slide.body),
        t(`hero.${n}.cta`, "Button label", slide.cta),
      ],
    };
  }),
  { title: "Hero buttons", fields: [t("hero.secondary_cta", "Second button label (all slides)", "This week’s arrivals")] },
  {
    title: "Promise strip",
    fields: ASSURANCE_DEFAULTS.flatMap(([title, body], index) => [
      t(`assurance.${index + 1}.title`, `Point ${index + 1} title`, title),
      area(`assurance.${index + 1}.body`, `Point ${index + 1} text`, body),
    ]),
  },
  {
    title: "Shop by category",
    fields: [
      t("categories.eyebrow", "Small heading", "Departments"),
      t("categories.title", "Heading", "Shop by category"),
      area("categories.description", "Subtext", "Three departments, each curated separately and restocked every week."),
      t("categories.link_label", "Link label", "View all"),
      t("categories.card_button", "Card button label", "Shop now"),
    ],
  },
  {
    title: "Lookbook",
    fields: [
      t("lookbook.eyebrow", "Small heading", "Lookbook"),
      t("lookbook.title", "Heading", "Built around"),
      t("lookbook.title_accent", "Heading (gold second line)", "what you already own."),
      area("lookbook.body", "Text", "Hand-picked pieces, photographed as they are and ready to find a second life."),
      t("lookbook.button_women", "First button label", "Shop women"),
      t("lookbook.button_men", "Second button label", "Shop men"),
    ],
  },
  {
    title: "New arrivals",
    fields: [
      t("new_arrivals.eyebrow", "Small heading", "Just landed"),
      t("new_arrivals.title", "Heading", "New arrivals"),
      area("new_arrivals.description", "Subtext", "The most recent pieces to pass inspection."),
      t("new_arrivals.link_label", "Link label", "View all"),
    ],
  },
  {
    title: "Featured",
    fields: [
      t("featured.eyebrow", "Small heading", "Our picks"),
      t("featured.title", "Heading", "Featured this week"),
      area("featured.description", "Subtext", "Pieces we would keep for ourselves."),
      t("featured.link_label", "Link label", "View all"),
    ],
  },
  {
    title: "Sale banner",
    fields: [
      t("sale.eyebrow", "Small heading", "Reduced"),
      t("sale.title", "Heading", "Up to {percent}% off selected pieces", "{percent} is replaced with the biggest discount."),
      area("sale.body", "Text", "Marked down while stock lasts. Sizes are limited to what is on the rail."),
      t("sale.link_label", "Link label", "Shop all reduced"),
    ],
  },
  {
    title: "Brands",
    fields: [
      t("brands.eyebrow", "Small heading", "Labels"),
      t("brands.title", "Heading", "Discover the brands"),
      area("brands.description", "Subtext", "The labels that come through our doors most often."),
    ],
  },
  {
    title: "Closing banner",
    fields: [
      t("closing.eyebrow", "Small heading", "Visit the rail"),
      t("closing.title", "Heading", "Everything is one of a kind, so nothing waits long."),
      area("closing.body", "Text", "Browse the full catalogue and filter by size, waist, brand and condition to find pieces that actually fit."),
      t("closing.button", "Button label", "Browse all products"),
    ],
  },
];

export const HOMEPAGE_FIELDS: Record<string, HomepageField> = Object.fromEntries(
  HOMEPAGE_SECTIONS.flatMap((section) => section.fields.map((field) => [field.key, field]))
);

/** Saved value for a key, or its hardcoded default. */
export function homepageText(content: HomepageContent, key: string): string {
  const saved = content[key]?.trim();
  return saved ? saved : HOMEPAGE_FIELDS[key]?.fallback ?? "";
}

/** Public read, cached for 30 seconds so edits show within about a minute. */
export function getHomepageContent(): Promise<HomepageContent> {
  return apiRequest<HomepageContent>("/homepage-content", { revalidate: 30 });
}

export function getAdminHomepageContent(): Promise<HomepageContent> {
  return apiRequest<HomepageContent>("/admin/homepage-content");
}

export function saveAdminHomepageContent(values: HomepageContent): Promise<HomepageContent> {
  return apiRequest<HomepageContent>("/admin/homepage-content", { method: "PUT", body: { values } });
}

// ------------------------------------------------------------ category cards

/**
 * The "Shop by category" cards are saved as one JSON list under this key: the
 * order of the list is the order on the homepage, and a category that is not
 * in the list has no card. Removing a card never touches the category itself.
 *
 * Until the list is saved for the first time, the homepage shows every
 * category in catalogue order with the older per-position overrides
 * (`categories.card.N.*`), so nothing changes for visitors on deploy.
 */
export const CATEGORY_CARDS_KEY = "categories.cards";

export type CategoryCardConfig = {
  category_id: string;
  /** Empty means "use the category name". */
  title: string;
  /** Empty means "use the category's own image". */
  image: string;
  /** Empty means "use the category name". */
  alt: string;
};

/** The middle legacy card used the sweater plate unless someone changed it. */
const LEGACY_CARD_IMAGE_DEFAULTS: Record<number, [string, string]> = {
  2: ["/editorial/category-sweater.jpg", "Woman wearing a cream striped half-zip sweater"],
};

/** The saved list, or null when it has never been saved (or is unreadable). */
export function parseCategoryCards(content: HomepageContent): CategoryCardConfig[] | null {
  const raw = content[CATEGORY_CARDS_KEY]?.trim();
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null)
      .filter((entry) => typeof entry.category_id === "string" && entry.category_id)
      .map((entry) => ({
        category_id: String(entry.category_id),
        title: typeof entry.title === "string" ? entry.title : "",
        image: typeof entry.image === "string" ? entry.image : "",
        alt: typeof entry.alt === "string" ? entry.alt : "",
      }));
  } catch {
    return null;
  }
}

/** Card settings as they were before the list existed, one per category. */
export function legacyCategoryCards(categories: Category[], content: HomepageContent): CategoryCardConfig[] {
  return categories.map((category, index) => {
    const n = index + 1;
    const [image, alt] = LEGACY_CARD_IMAGE_DEFAULTS[n] ?? ["", ""];
    const saved = (key: string) => content[`categories.card.${n}.${key}`]?.trim() ?? "";
    return {
      category_id: category.id,
      title: saved("title"),
      image: saved("image") || image,
      alt: saved("alt") || alt,
    };
  });
}

/**
 * Cards to show on the homepage, in order. Cards for categories that no longer
 * exist (or are inactive) are skipped quietly.
 */
export function resolveCategoryCards(categories: Category[], content: HomepageContent): Array<CategoryCardConfig & { category: Category }> {
  const configs = parseCategoryCards(content) ?? legacyCategoryCards(categories, content);
  const byId = new Map(categories.map((category) => [category.id, category]));
  return configs.flatMap((config) => {
    const category = byId.get(config.category_id);
    return category && category.is_active !== false ? [{ ...config, category }] : [];
  });
}

export function serializeCategoryCards(cards: CategoryCardConfig[]): string {
  return JSON.stringify(
    cards.map(({ category_id, title, image, alt }) => ({
      category_id,
      title: title.trim(),
      image: image.trim(),
      alt: alt.trim(),
    }))
  );
}
