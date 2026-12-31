"""Meta Conversions API: server-side Purchase events.

The browser pixel sends the same Purchase with `eventID` set to the order id.
Meta discards the second of the two because event name and id match, so each
order counts once even when an ad blocker stops the browser copy.

Nothing here may affect an order: every failure is logged and swallowed.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import TYPE_CHECKING, Any

from fastapi import BackgroundTasks, Request

from app.core.config import get_settings
from app.core.rate_limit import client_address

if TYPE_CHECKING:
    from app.models.order import Order

logger = logging.getLogger("app.meta_capi")

# Written by the storefront when a visitor lands with ?fbclid=...; see
# frontend/src/components/analytics/ad-click-capture.tsx. Same format as `_fbc`.
CLICK_COOKIE = "rg_fbclick"
_FBC_PATTERN = re.compile(r"fb\.\d\.\d{10,16}\.([A-Za-z0-9_.\-]{1,500})")
_FBP_PATTERN = re.compile(r"fb\.\d\.\d{10,16}\.\d{1,30}")
_TIMEOUT_SECONDS = 10


def _hash(value: str) -> str:
    return hashlib.sha256(value.strip().lower().encode()).hexdigest()


def normalize_phone(phone: str) -> str | None:
    """Digits with country code, as Meta requires. Local numbers are Pakistani."""
    digits = re.sub(r"\D", "", phone)
    if digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0"):
        digits = "92" + digits[1:]
    elif len(digits) == 10 and digits.startswith("3") and not phone.strip().startswith("+"):
        digits = "92" + digits
    # "+92 (0)300 ..." keeps a trunk zero that is not part of the number.
    if digits.startswith("920"):
        digits = "92" + digits[3:]
    return digits or None


def click_id(request: Request) -> str | None:
    """The fbclid of the last Facebook/Instagram click, from this shop's own cookie."""
    match = _FBC_PATTERN.fullmatch(request.cookies.get(CLICK_COOKIE, ""))
    return match.group(1) if match else None


def _cookie(request: Request, name: str, pattern: re.Pattern[str]) -> str | None:
    value = request.cookies.get(name, "")
    return value if pattern.fullmatch(value) else None


def build_purchase(order: "Order", request: Request) -> dict[str, Any]:
    settings = get_settings()
    phone = normalize_phone(order.contact_phone or "")
    user_data = {
        "em": [_hash(order.contact_email)] if order.contact_email else None,
        "ph": [_hash(phone)] if phone else None,
        "client_ip_address": client_address(request),
        "client_user_agent": request.headers.get("user-agent"),
        "fbp": _cookie(request, "_fbp", _FBP_PATTERN),
        # Our own cookie covers visitors whose browser blocked Meta's script.
        "fbc": _cookie(request, "_fbc", _FBC_PATTERN)
        or _cookie(request, CLICK_COOKIE, _FBC_PATTERN),
    }
    body: dict[str, Any] = {
        "data": [
            {
                "event_name": "Purchase",
                "event_time": int(time.time()),
                "event_id": str(order.id),
                "action_source": "website",
                "event_source_url": f"{settings.frontend_base_url.rstrip('/')}/checkout",
                "user_data": {key: value for key, value in user_data.items() if value},
                "custom_data": {
                    "currency": settings.currency_code,
                    "value": float(order.total_amount),
                    "content_ids": list(
                        dict.fromkeys(str(item.product_id) for item in order.items if item.product_id)
                    ),
                    "content_type": "product",
                },
            }
        ]
    }
    if settings.meta_test_event_code:
        body["test_event_code"] = settings.meta_test_event_code
    return body


def send(body: dict[str, Any]) -> None:
    settings = get_settings()
    event_id = body["data"][0]["event_id"]
    query = urllib.parse.urlencode({"access_token": settings.meta_capi_token})
    # The URL holds the token, so it must never be logged.
    request = urllib.request.Request(
        f"https://graph.facebook.com/{settings.meta_api_version}/{settings.meta_pixel_id}/events?{query}",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=_TIMEOUT_SECONDS):
            pass
    except urllib.error.HTTPError as exc:
        detail = exc.read(1000).decode(errors="replace")
        logger.error("Meta rejected Purchase %s: %s %s", event_id, exc.code, detail)
    except Exception as exc:  # noqa: BLE001 - tracking must not surface anywhere
        logger.error("Could not send Purchase %s to Meta: %s", event_id, type(exc).__name__)


def queue_purchase(order: "Order", request: Request, background_tasks: BackgroundTasks) -> None:
    """Send the Purchase after the response. Does nothing until a token is set."""
    if not get_settings().meta_capi_token:
        return
    try:
        # Built now, while the request and database session are still open.
        background_tasks.add_task(send, build_purchase(order, request))
    except Exception:  # noqa: BLE001 - tracking must not fail checkout
        logger.exception("Could not build Meta Purchase for %s", order.order_number)
