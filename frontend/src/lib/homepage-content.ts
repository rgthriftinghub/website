/**
 * Admin-editable homepage content.
 *
 * Every editable block has a key here with its current hardcoded default. The
 * API returns only the keys someone has saved; anything missing falls back to
 * the default below, so the homepage looks the same until it is edited.
 */

import { apiRequest } from "@/lib/api/client";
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
export const CATEGORY_CARD_COUNT = 6;

const ASSURANCE_DEFAULTS = [
  ["Honest grading", "New, Thrift or Export Quality — stated plainly on every product."],
  ["Checked by hand", "Inspected for wear, measured and photographed before listing."],
  ["Stock per size", "Availability is tracked for each waist and size, not guessed."],
] as const;

/** The middle category card uses the sweater plate unless someone changes it. */
const CARD_IMAGE_DEFAULTS: Record<number, [string, string]> = {
  2: ["/editorial/category-sweater.jpg", "Woman wearing a cream striped half-zip sweater"],
};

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
  ...Array.from({ length: CATEGORY_CARD_COUNT }, (_, index) => {
    const n = index + 1;
    const [image, alt] = CARD_IMAGE_DEFAULTS[n] ?? ["", ""];
    return {
      title: `Category card ${n}`,
      fields: [
        img(`categories.card.${n}.image`, "Card image", image, "When empty, the card uses the category's own image."),
        t(`categories.card.${n}.alt`, "Image description (alt text)", alt, "When empty, the category name is used."),
        t(`categories.card.${n}.title`, "Card title", "", "When empty, the category name is used."),
      ],
    };
  }),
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
