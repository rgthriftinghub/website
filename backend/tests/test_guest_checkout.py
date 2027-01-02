"""Guest checkout and the order confirmation email."""

from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models.order import Order
from app.notifications import templates
from app.services import notifications
from app.services.invoices import render_invoice_pdf
from tests import factories
from tests.conftest import create_user, sign_in
from app.models.enums import UserRole


class Recorder(notifications.LoggingNotificationService):
    def __init__(self) -> None:
        super().__init__()
        self.staff: list[tuple[str, dict]] = []

    def notify_staff_new_order(self, *, recipient, context):
        self.staff.append((recipient, context))


def _payload(variant_id, **overrides) -> dict:
    payload = {
        "items": [{"product_variant_id": str(variant_id), "quantity": 1}],
        "delivery": {
            "full_name": "Ayesha Khan",
            "phone": "0300 1234567",
            "address_line_1": "House 12, Street 4, Model Town",
            "city": "Lahore",
            "province": "Punjab",
        },
        "contact_email": "Ayesha@Example.com",
        "payment_method": "COD",
    }
    payload.update(overrides)
    return payload


def test_guest_places_order_without_token_and_emails_go_out(client, db):
    _, variant = factories.make_shop_setup(db, stock=3, price=Decimal("2500.00"))
    recorder = Recorder()
    notifications.set_notification_service(recorder)
    try:
        response = client.post("/api/v1/checkout/guest", json=_payload(variant.id))
    finally:
        notifications.set_notification_service(None)

    assert response.status_code == 201, response.text
    body = response.json()
    assert Decimal(body["subtotal"]) == Decimal("2500.00")
    assert Decimal(body["shipping_amount"]) == Decimal("250.00")
    assert Decimal(body["total_amount"]) == Decimal("2750.00")
    assert body["contact_email"] == "ayesha@example.com"
    assert body["shipping_address_snapshot"]["full_name"] == "Ayesha Khan"

    order = db.execute(select(Order).where(Order.order_number == body["order_number"])).scalar_one()
    assert order.user_id is None
    assert order.contact_phone == "0300 1234567"

    assert [(event, to) for event, to, _ in recorder.sent] == [
        (notifications.NotificationEvent.ORDER_CREATED, "ayesha@example.com")
    ]
    assert recorder.staff and recorder.staff[0][0] == "sales@rgthriftinghub.com"
    context = recorder.sent[0][2]
    assert context["customer_name"] == "Ayesha Khan"
    assert context["subtotal"] == "PKR 2,500"
    assert context["shipping_amount"] == "PKR 250"


@pytest.mark.parametrize("email", ["missing", None, "", "   "])
def test_guest_order_without_email(client, db, email):
    _, variant = factories.make_shop_setup(db)
    payload = _payload(variant.id, contact_email=email)
    if email == "missing":
        payload.pop("contact_email")
    recorder = Recorder()
    notifications.set_notification_service(recorder)
    try:
        response = client.post("/api/v1/checkout/guest", json=payload)
    finally:
        notifications.set_notification_service(None)
    assert response.status_code == 201, response.text
    assert response.json()["contact_email"] is None
    order = db.scalar(select(Order).where(Order.order_number == response.json()["order_number"]))
    assert order.contact_email is None
    # Nothing to send the customer, but the shop still hears about the order.
    assert [to for _, to, _ in recorder.sent] == [""]
    assert len(recorder.staff) == 1
    assert render_invoice_pdf(order).startswith(b"%PDF")


def test_guest_order_rejects_invalid_fields(client, db):
    _, variant = factories.make_shop_setup(db)
    assert client.post(
        "/api/v1/checkout/guest", json=_payload(variant.id, contact_email="not-an-email")
    ).status_code == 422
    bad_phone = _payload(variant.id)
    bad_phone["delivery"]["phone"] = "abc"
    assert client.post("/api/v1/checkout/guest", json=bad_phone).status_code == 422
    too_many = _payload(variant.id, items=[{"product_variant_id": str(variant.id), "quantity": 50}])
    assert client.post("/api/v1/checkout/guest", json=too_many).status_code == 422


def test_guest_cannot_set_prices(client, db):
    _, variant = factories.make_shop_setup(db, price=Decimal("5000.00"))
    payload = _payload(variant.id, subtotal="1.00", total_amount="1.00")
    payload["items"][0]["unit_price"] = "1.00"
    response = client.post("/api/v1/checkout/guest", json=payload)
    assert response.status_code == 201, response.text
    assert Decimal(response.json()["subtotal"]) == Decimal("5000.00")


def test_guest_order_beyond_stock_is_rejected(client, db):
    _, variant = factories.make_shop_setup(db, stock=1)
    payload = _payload(variant.id, items=[{"product_variant_id": str(variant.id), "quantity": 2}])
    response = client.post("/api/v1/checkout/guest", json=payload)
    assert response.status_code == 400
    assert db.execute(select(Order)).first() is None


def test_signed_in_shopper_using_guest_form_is_linked_to_account(client, db):
    user, password = create_user(db, UserRole.CUSTOMER)
    sign_in(client, user.email, password)
    _, variant = factories.make_shop_setup(db)
    response = client.post("/api/v1/checkout/guest", json=_payload(variant.id))
    assert response.status_code == 201, response.text
    order = db.execute(select(Order)).scalar_one()
    assert order.user_id == user.id


def test_guest_checkout_is_rate_limited(client, db):
    _, variant = factories.make_shop_setup(db, stock=0)
    codes = [
        client.post("/api/v1/checkout/guest", json=_payload(variant.id)).status_code
        for _ in range(11)
    ]
    assert codes[-1] == 429


def test_email_failure_does_not_break_guest_order(client, db):
    class Exploding:
        def notify(self, event, *, recipient, context):
            raise RuntimeError("smtp down")

        def notify_staff_new_order(self, *, recipient, context):
            raise RuntimeError("smtp down")

    _, variant = factories.make_shop_setup(db)
    notifications.set_notification_service(Exploding())
    try:
        response = client.post("/api/v1/checkout/guest", json=_payload(variant.id))
    finally:
        notifications.set_notification_service(None)
    assert response.status_code == 201


def test_confirmation_email_content_is_escaped_and_complete():
    rendered = templates.render(
        "order_created",
        {
            "order_number": "RG-20261128-0001",
            "customer_name": "<b>Ali</b>",
            "items": [{"name": "Jacket", "variant": "Size M", "quantity": 2,
                       "unit_price": "PKR 1,000", "line_total": "PKR 2,000"}],
            "subtotal": "PKR 2,000",
            "shipping_amount": "PKR 250",
            "total_amount": "PKR 2,250",
            "payment_method_label": "Cash on Delivery",
            "shipping_address_lines": ["Ali", "Street 1", "Lahore, Punjab"],
        },
    )
    assert rendered.subject == "Your RG Thrifting Hub order #RG-20261128-0001 is confirmed"
    assert "<b>Ali</b>" not in rendered.html and "&lt;b&gt;Ali&lt;/b&gt;" in rendered.html
    for text in ("Size M", "PKR 2,250", "Cash on Delivery", "Street 1", "contact you"):
        assert text in rendered.html
        assert text in rendered.text
