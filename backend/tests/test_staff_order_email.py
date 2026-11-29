"""The store's new-order email must deep-link to that order's admin page."""

from app.core.config import get_settings
from app.notifications.templates import render_staff_new_order


def _context(**overrides):
    context = {
        "order_id": "0b9c6f0e-1111-4222-8333-444455556666",
        "order_number": "RG-1001",
        "customer_name": "Ali Khan",
        "contact_phone": "03001234567",
        "contact_email": "ali@example.com",
        "total_amount": "PKR 5,000",
        "subtotal": "PKR 4,800",
        "shipping_amount": "PKR 200",
        "shipping_address_lines": ["Ali Khan", "House 1, Street 2", "Lahore, Punjab"],
        "items": [
            {
                "name": "Denim Jacket",
                "variant_label": "M",
                "quantity": 1,
                "unit_price": "PKR 4,800",
                "line_total": "PKR 4,800",
            }
        ],
    }
    context.update(overrides)
    return context


def test_staff_email_links_to_the_order_detail_page():
    base = get_settings().frontend_base_url.rstrip("/")
    rendered = render_staff_new_order(_context())

    expected = f"{base}/admin/orders/0b9c6f0e-1111-4222-8333-444455556666"
    assert expected in rendered.html
    assert expected in rendered.text


def test_staff_email_includes_customer_address_items_and_total():
    rendered = render_staff_new_order(_context())

    for value in ("Ali Khan", "03001234567", "House 1, Street 2", "Lahore", "Denim Jacket", "PKR 5,000"):
        assert value in rendered.text
        assert value in rendered.html


def test_staff_email_without_order_id_falls_back_to_the_list():
    base = get_settings().frontend_base_url.rstrip("/")
    rendered = render_staff_new_order(_context(order_id=None))

    assert f"{base}/admin/orders" in rendered.text
    assert "/admin/orders/" not in rendered.text
