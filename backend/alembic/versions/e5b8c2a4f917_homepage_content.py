"""Add admin-editable homepage content, seeded with the current homepage texts."""

from typing import Sequence, Union
import uuid

from alembic import op
import sqlalchemy as sa

revision: str = "e5b8c2a4f917"
down_revision: Union[str, Sequence[str], None] = "d3f7a91c6b42"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Frozen copy of the homepage as it was hardcoded when this migration was written.
# Hero images and category card images/titles are deliberately not seeded (they
# keep following new arrivals and the category list), except the middle card.
SEED: dict[str, str] = {
    "hero.1.alt": "Outerwear collection",
    "hero.1.eyebrow": "Lahore · Est. 2026",
    "hero.1.title": "Worn once.",
    "hero.1.title_accent": "Wanted again.",
    "hero.1.body": "Hand-picked thrift and export-surplus clothing, inspected and graded piece by piece. Stock is tracked size by size — if a waist 32 shows as available, it is hanging on the rail.",
    "hero.1.cta": "Shop the collection",
    "hero.2.alt": "Women's denim",
    "hero.2.eyebrow": "Women · Denim",
    "hero.2.title": "Denim that",
    "hero.2.title_accent": "holds its shape.",
    "hero.2.body": "Straight legs, high rises and honest fades. Every waist measured by hand and listed exactly as it falls — 26 through 38.",
    "hero.2.cta": "Shop women's denim",
    "hero.3.alt": "Menswear",
    "hero.3.eyebrow": "Men",
    "hero.3.title": "The menswear",
    "hero.3.title_accent": "edit.",
    "hero.3.body": "Field jackets, oxford shirting and heavyweight sweats. Built to be worn hard and still look right.",
    "hero.3.cta": "Shop men",
    "hero.4.alt": "Winter collection",
    "hero.4.eyebrow": "Winter",
    "hero.4.title": "Coats with the",
    "hero.4.title_accent": "weight still in them.",
    "hero.4.body": "Wool, tweed and heavy knit — the pieces that outlast a season. Graded honestly, so you know what you are buying.",
    "hero.4.cta": "Shop winter",
    "hero.5.alt": "Baggy jeans",
    "hero.5.eyebrow": "Baggy fit",
    "hero.5.title": "Room to",
    "hero.5.title_accent": "move.",
    "hero.5.body": "Wide legs, dropped crotches and slouchy denim. The relaxed silhouette, in the sizes that actually run big.",
    "hero.5.cta": "Shop baggy jeans",
    "hero.secondary_cta": "This week’s arrivals",
    "assurance.1.title": "Honest grading",
    "assurance.1.body": "New, Thrift or Export Quality — stated plainly on every product.",
    "assurance.2.title": "Checked by hand",
    "assurance.2.body": "Inspected for wear, measured and photographed before listing.",
    "assurance.3.title": "Stock per size",
    "assurance.3.body": "Availability is tracked for each waist and size, not guessed.",
    "categories.eyebrow": "Departments",
    "categories.title": "Shop by category",
    "categories.description": "Three departments, each curated separately and restocked every week.",
    "categories.link_label": "View all",
    "categories.card_button": "Shop now",
    "categories.card.2.image": "/editorial/category-sweater.jpg",
    "categories.card.2.alt": "Woman wearing a cream striped half-zip sweater",
    "lookbook.eyebrow": "Lookbook",
    "lookbook.title": "Built around",
    "lookbook.title_accent": "what you already own.",
    "lookbook.body": "Hand-picked pieces, photographed as they are and ready to find a second life.",
    "lookbook.button_women": "Shop women",
    "lookbook.button_men": "Shop men",
    "new_arrivals.eyebrow": "Just landed",
    "new_arrivals.title": "New arrivals",
    "new_arrivals.description": "The most recent pieces to pass inspection.",
    "new_arrivals.link_label": "View all",
    "featured.eyebrow": "Our picks",
    "featured.title": "Featured this week",
    "featured.description": "Pieces we would keep for ourselves.",
    "featured.link_label": "View all",
    "sale.eyebrow": "Reduced",
    "sale.title": "Up to {percent}% off selected pieces",
    "sale.body": "Marked down while stock lasts. Sizes are limited to what is on the rail.",
    "sale.link_label": "Shop all reduced",
    "brands.eyebrow": "Labels",
    "brands.title": "Discover the brands",
    "brands.description": "The labels that come through our doors most often.",
    "closing.eyebrow": "Visit the rail",
    "closing.title": "Everything is one of a kind, so nothing waits long.",
    "closing.body": "Browse the full catalogue and filter by size, waist, brand and condition to find pieces that actually fit.",
    "closing.button": "Browse all products",
}


def upgrade() -> None:
    table = op.create_table(
        "homepage_content",
        sa.Column("key", sa.String(120), nullable=False),
        sa.Column("value", sa.Text(), nullable=False, server_default=""),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("key", name="uq_homepage_content_key"),
    )
    op.create_index("ix_homepage_content_key", "homepage_content", ["key"])
    op.bulk_insert(table, [{"id": uuid.uuid4(), "key": key, "value": value} for key, value in SEED.items()])


def downgrade() -> None:
    # Only drops the new table; no other table or row is touched.
    op.drop_index("ix_homepage_content_key", table_name="homepage_content")
    op.drop_table("homepage_content")
