"""Sale campaigns through the admin API, and how the storefront reflects them."""

from datetime import timedelta
from decimal import Decimal

import pytest

from app.core.timezones import utc_now
from tests import factories

URL = "/api/v1/admin/sales"


@pytest.fixture
def product(db):
    category = factories.make_category(db)
    return factories.make_product(
        db,
        category=category,
        regular_price=Decimal("5000.00"),
        sale_price=None,
        variants=(("M", None, 3),),
    )


def payload(**overrides) -> dict:
    return {
        "name": "Eid Sale",
        "sale_type": "STANDARD",
        "discount_type": "PERCENTAGE",
        "discount_value": "20",
        "priority": 10,
        "is_active": True,
        "starts_at": (utc_now() - timedelta(minutes=5)).isoformat(),
        "ends_at": None,
        "targets": [{"target_type": "STORE"}],
        **overrides,
    }


def on_sale(client) -> list[dict]:
    return client.get("/api/v1/products?is_on_sale=true").json()["items"]


def test_sale_is_created_listed_and_shown_in_the_shop(admin_client, product):
    assert on_sale(admin_client) == []

    created = admin_client.post(URL, json=payload())
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["is_live"] is True
    assert body["is_scheduled"] is False
    assert body["affected_product_count"] == 1
    assert body["targets"][0]["label"] == "Entire store"

    listing = admin_client.get(URL)
    assert listing.status_code == 200, listing.text
    assert [(row["id"], row["is_live"], row["affected_product_count"]) for row in listing.json()["items"]] == [
        (body["id"], True, 1)
    ]

    shown = on_sale(admin_client)
    assert [(row["id"], row["effective_price"], row["is_on_sale"]) for row in shown] == [
        (str(product.id), "4000.00", True)
    ]


def test_sale_can_be_switched_off_on_and_deleted(admin_client, product):
    sale_id = admin_client.post(URL, json=payload()).json()["id"]

    off = admin_client.post(f"{URL}/{sale_id}/deactivate")
    assert off.status_code == 200 and off.json()["is_live"] is False
    assert on_sale(admin_client) == []

    on = admin_client.post(f"{URL}/{sale_id}/activate")
    assert on.status_code == 200 and on.json()["is_live"] is True
    assert len(on_sale(admin_client)) == 1

    assert admin_client.delete(f"{URL}/{sale_id}").status_code == 200
    assert admin_client.get(URL).json()["items"] == []
    assert on_sale(admin_client) == []


def test_edit_changes_the_discount_and_can_clear_the_end_date(admin_client, product):
    ends = (utc_now() + timedelta(days=1)).isoformat()
    sale_id = admin_client.post(URL, json=payload(ends_at=ends, badge_text="Eid")).json()["id"]

    edited = admin_client.put(f"{URL}/{sale_id}", json=payload(discount_value="50", badge_text=None))

    assert edited.status_code == 200, edited.text
    assert edited.json()["ends_at"] is None
    assert edited.json()["badge_text"] is None
    assert on_sale(admin_client)[0]["effective_price"] == "2500.00"


def test_scheduled_sale_is_listed_but_not_shown_in_the_shop(admin_client, product):
    starts = (utc_now() + timedelta(days=1)).isoformat()
    body = admin_client.post(URL, json=payload(starts_at=starts)).json()
    assert body["is_live"] is False
    assert body["is_scheduled"] is True
    assert on_sale(admin_client) == []


def test_category_sale_only_shows_products_in_that_category(admin_client, db, product):
    other = factories.make_product(
        db, category=factories.make_category(db), sale_price=None, variants=(("M", None, 3),)
    )
    target = {"target_type": "CATEGORY", "category_id": str(product.category_id)}
    body = admin_client.post(URL, json=payload(targets=[target])).json()

    assert body["targets"][0]["label"] == product.category.name
    assert [row["id"] for row in on_sale(admin_client)] == [str(product.id)]
    rest = admin_client.get("/api/v1/products?is_on_sale=false").json()["items"]
    assert [row["id"] for row in rest] == [str(other.id)]


def test_set_price_above_the_regular_price_is_not_a_discount(admin_client, product):
    admin_client.post(URL, json=payload(discount_type="CUSTOM_PRICE", discount_value="9000"))
    assert on_sale(admin_client) == []


def test_manual_sale_price_counts_as_on_sale(admin_client, db, product):
    product.sale_price = Decimal("4500.00")
    db.commit()
    assert [row["id"] for row in on_sale(admin_client)] == [str(product.id)]


def test_staff_without_permission_cannot_open_sales(staff_client):
    assert staff_client.get(URL).status_code == 403


def test_sale_on_selected_products_can_be_created_and_changed(admin_client, db, product):
    second, third = (
        factories.make_product(
            db, category=product.category, sale_price=None, variants=(("M", None, 3),)
        )
        for _ in range(2)
    )

    def targets(*rows):
        return [{"target_type": "PRODUCT", "product_id": str(row.id)} for row in rows]

    created = admin_client.post(URL, json=payload(targets=targets(product, second)))
    assert created.status_code == 200, created.text
    assert created.json()["affected_product_count"] == 2
    assert {row["id"] for row in on_sale(admin_client)} == {str(product.id), str(second.id)}

    # Keeping one product, dropping one, and adding one in a single save.
    edited = admin_client.put(
        f"{URL}/{created.json()['id']}", json=payload(targets=targets(second, third))
    )
    assert edited.status_code == 200, edited.text
    assert {row["id"] for row in on_sale(admin_client)} == {str(second.id), str(third.id)}
