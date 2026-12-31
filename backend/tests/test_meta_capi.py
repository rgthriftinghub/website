"""Meta Conversions API Purchase events and the saved click id."""

import hashlib
import json
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.models.order import Order
from app.services import meta_capi
from tests import factories
from tests.test_guest_checkout import _payload

FBCLID = "IwAR0abc_DEF-123"
CLICK = f"fb.1.1767170000000.{FBCLID}"


def _sha(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


@pytest.fixture
def token(monkeypatch):
    monkeypatch.setattr(get_settings(), "meta_capi_token", "secret-token")


def _order(client, variant, cookies: str = ""):
    return client.post(
        "/api/v1/checkout/guest",
        json=_payload(variant.id),
        headers={"cookie": cookies, "user-agent": "TestBrowser/1.0"},
    )


@pytest.mark.parametrize(
    "raw",
    ["0300 1234567", "+92 300 1234567", "0092-300-1234567", "+92 (0)300 1234567", "3001234567"],
)
def test_phone_formats_normalize_to_one_number(raw):
    assert meta_capi.normalize_phone(raw) == "923001234567"


def test_foreign_phone_keeps_its_country_code():
    assert meta_capi.normalize_phone("+1 (650) 555-1212") == "16505551212"


def test_purchase_matches_order(client, db, monkeypatch, token):
    sent = []
    monkeypatch.setattr(meta_capi, "send", sent.append)
    _, variant = factories.make_shop_setup(db, price=Decimal("2500.00"))

    response = _order(client, variant, f"_fbp=fb.1.1767170000000.987654321; rg_fbclick={CLICK}")
    assert response.status_code == 201, response.text
    order = response.json()

    event = sent[0]["data"][0]
    assert event["event_id"] == order["id"]
    assert event["custom_data"]["value"] == float(order["total_amount"])
    assert event["custom_data"]["content_ids"] == [order["items"][0]["product_id"]]
    user_data = event["user_data"]
    assert user_data["em"] == [_sha("ayesha@example.com")]
    assert user_data["ph"] == [_sha("923001234567")]
    assert user_data["client_user_agent"] == "TestBrowser/1.0"
    assert user_data["fbp"] == "fb.1.1767170000000.987654321"
    assert user_data["fbc"] == CLICK
    assert "test_event_code" not in sent[0]
    # Contact details leave the server only as hashes.
    assert "ayesha" not in json.dumps(sent[0]).lower()


def test_click_id_is_saved_and_shown_to_staff_only(client, db):
    _, variant = factories.make_shop_setup(db)
    response = _order(client, variant, f"rg_fbclick={CLICK}")
    assert response.status_code == 201, response.text
    assert "fbclid" not in response.json() and "from_meta" not in response.json()
    assert db.execute(select(Order)).scalar_one().fbclid == FBCLID


def test_admin_sees_meta_flag(admin_client, db):
    _, variant = factories.make_shop_setup(db)
    placed = admin_client.post(
        "/api/v1/checkout/guest",
        json=_payload(variant.id),
        cookies={"rg_fbclick": CLICK},
    ).json()
    listing = admin_client.get("/api/v1/admin/orders").json()
    assert listing["items"][0]["from_meta"] is True
    assert admin_client.get(f"/api/v1/admin/orders/{placed['id']}").json()["from_meta"] is True


def test_malformed_cookie_is_ignored(client, db):
    _, variant = factories.make_shop_setup(db)
    assert _order(client, variant, "rg_fbclick=<script>" + "x" * 900).status_code == 201
    assert db.execute(select(Order)).scalar_one().fbclid is None


def test_nothing_is_sent_without_a_token(client, db, monkeypatch):
    sent = []
    monkeypatch.setattr(meta_capi, "send", sent.append)
    _, variant = factories.make_shop_setup(db)
    assert _order(client, variant).status_code == 201
    assert sent == []


def test_meta_failure_does_not_break_order_or_log_token(client, db, monkeypatch, token, caplog):
    def explode(request, timeout):
        raise OSError(f"cannot open {request.full_url}")

    monkeypatch.setattr(meta_capi.urllib.request, "urlopen", explode)
    _, variant = factories.make_shop_setup(db)
    assert _order(client, variant).status_code == 201
    assert "Could not send Purchase" in caplog.text
    assert "secret-token" not in caplog.text


def test_build_failure_does_not_break_order(client, db, monkeypatch, token):
    def explode(order, request):
        raise RuntimeError("bad data")

    monkeypatch.setattr(meta_capi, "build_purchase", explode)
    _, variant = factories.make_shop_setup(db)
    assert _order(client, variant).status_code == 201


def test_signed_in_checkout_sends_and_saves_too(customer_client, db, customer_user, monkeypatch, token):
    sent = []
    monkeypatch.setattr(meta_capi, "send", sent.append)
    _, variant = factories.make_shop_setup(db)
    address = factories.make_address(db, customer_user.id)
    factories.seed_cart(db, customer_user.id, variant.id, 1)
    response = customer_client.post(
        "/api/v1/checkout",
        json=factories.checkout_payload(address.id),
        cookies={"rg_fbclick": CLICK},
    )
    assert response.status_code == 201, response.text
    assert sent[0]["data"][0]["event_id"] == response.json()["id"]
    assert db.execute(select(Order)).scalar_one().fbclid == FBCLID
