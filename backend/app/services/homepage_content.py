"""Homepage content keys and their validation.

The storefront keeps the original hardcoded texts as fallbacks; a saved row
overrides one key. Saving an empty value removes the row, which restores the
fallback. Only the keys listed here can be stored.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.homepage_content import HomepageContent

IMAGE_MAX = 500
SHORT_MAX = 160
LONG_MAX = 1000

HERO_SLIDES = 5
ASSURANCES = 3
CATEGORY_CARDS = 6


def _build_fields() -> dict[str, int]:
    fields: dict[str, int] = {"hero.secondary_cta": SHORT_MAX}
    for n in range(1, HERO_SLIDES + 1):
        fields.update({
            f"hero.{n}.image": IMAGE_MAX, f"hero.{n}.alt": SHORT_MAX, f"hero.{n}.eyebrow": SHORT_MAX,
            f"hero.{n}.title": SHORT_MAX, f"hero.{n}.title_accent": SHORT_MAX,
            f"hero.{n}.body": LONG_MAX, f"hero.{n}.cta": SHORT_MAX,
        })
    for n in range(1, ASSURANCES + 1):
        fields.update({f"assurance.{n}.title": SHORT_MAX, f"assurance.{n}.body": LONG_MAX})
    for section in ("categories", "new_arrivals", "featured", "brands"):
        fields.update({f"{section}.eyebrow": SHORT_MAX, f"{section}.title": SHORT_MAX, f"{section}.description": LONG_MAX})
    for section in ("categories", "new_arrivals", "featured"):
        fields[f"{section}.link_label"] = SHORT_MAX
    fields["categories.card_button"] = SHORT_MAX
    for n in range(1, CATEGORY_CARDS + 1):
        fields.update({f"categories.card.{n}.image": IMAGE_MAX, f"categories.card.{n}.alt": SHORT_MAX, f"categories.card.{n}.title": SHORT_MAX})
    fields.update({
        "lookbook.eyebrow": SHORT_MAX, "lookbook.title": SHORT_MAX, "lookbook.title_accent": SHORT_MAX,
        "lookbook.body": LONG_MAX, "lookbook.button_women": SHORT_MAX, "lookbook.button_men": SHORT_MAX,
        "sale.eyebrow": SHORT_MAX, "sale.title": SHORT_MAX, "sale.body": LONG_MAX, "sale.link_label": SHORT_MAX,
        "closing.eyebrow": SHORT_MAX, "closing.title": SHORT_MAX, "closing.body": LONG_MAX, "closing.button": SHORT_MAX,
    })
    return fields


FIELDS: dict[str, int] = _build_fields()


def validate(values: dict[str, str]) -> list[dict]:
    """Return FastAPI-style error entries (loc/msg/type) for invalid values."""
    errors: list[dict] = []
    for key, raw in values.items():
        loc = ["body", "values", key]
        if key not in FIELDS:
            errors.append({"loc": loc, "msg": "Unknown homepage field", "type": "value_error"})
            continue
        value = raw.strip()
        if len(value) > FIELDS[key]:
            errors.append({"loc": loc, "msg": f"Must be at most {FIELDS[key]} characters", "type": "value_error"})
        elif key.endswith(".image") and value and not (value.startswith("/") or value.startswith("https://")):
            errors.append({"loc": loc, "msg": "Image must be an uploaded image path or an https:// URL", "type": "value_error"})
    return errors


def saved_values(db: Session) -> dict[str, str]:
    rows = db.execute(select(HomepageContent)).scalars()
    return {row.key: row.value for row in rows if row.key in FIELDS}


def save_values(db: Session, values: dict[str, str]) -> dict[str, str]:
    existing = {row.key: row for row in db.execute(
        select(HomepageContent).where(HomepageContent.key.in_(list(values)))
    ).scalars()}
    for key, raw in values.items():
        value = raw.strip()
        row = existing.get(key)
        if not value:
            if row is not None:
                db.delete(row)
        elif row is None:
            db.add(HomepageContent(key=key, value=value))
        else:
            row.value = value
    db.commit()
    return saved_values(db)
