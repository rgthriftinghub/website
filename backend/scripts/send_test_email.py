"""Send one test email through the configured SMTP settings.

Run on the server from the backend folder, so the same .env is used:

    cd /var/www/backend && venv/bin/python scripts/send_test_email.py you@example.com

With no address it sends to SMTP_USER. Prints the exact SMTP error on failure.
The password is never printed.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings  # noqa: E402
from app.notifications import templates  # noqa: E402
from app.notifications.transports import EmailMessagePayload, SmtpEmailTransport  # noqa: E402


def main() -> int:
    settings = get_settings()
    to = sys.argv[1] if len(sys.argv) > 1 else settings.smtp_username
    if not to:
        print("Usage: python scripts/send_test_email.py you@example.com")
        return 2

    print(f"SMTP_HOST={settings.smtp_host} SMTP_PORT={settings.smtp_port}")
    print(f"SMTP_USER={settings.smtp_username} password set={'yes' if settings.smtp_password else 'NO'}")
    print(f"From: {settings.email_from_name} <{settings.mail_sender_address}>")
    print(f"Email transport used for orders: {settings.email_transport_name}")
    print(f"Store copy of new orders goes to: {settings.order_copy_recipient or '(off)'}")
    if not settings.smtp_host:
        print("SMTP_HOST is not set in .env")
        return 1

    sample = {
        "order_number": "RG-TEST-0001",
        "customer_name": "Test Customer",
        "items": [
            {"name": "Sample denim jacket", "variant": "Size M", "quantity": 1,
             "unit_price": "PKR 2,500", "line_total": "PKR 2,500"},
        ],
        "subtotal": "PKR 2,500",
        "shipping_amount": "PKR 250",
        "total_amount": "PKR 2,750",
        "payment_method_label": "Cash on Delivery",
        "shipping_address_lines": ["Test Customer", "House 1, Street 2", "Lahore, Punjab", "03001234567"],
    }
    rendered = templates.render("order_created", sample)
    message = EmailMessagePayload(
        to=to,
        subject=f"[TEST] {rendered.subject}",
        html_body=rendered.html,
        text_body=rendered.text,
    )
    try:
        SmtpEmailTransport().deliver(message)
    except Exception as exc:  # noqa: BLE001 - report the real reason to the operator
        print(f"FAILED: {type(exc).__name__}: {exc}")
        return 1
    print(f"OK: test email sent to {to}. Check the inbox (and spam folder).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
