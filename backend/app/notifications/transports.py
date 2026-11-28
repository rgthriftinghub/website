"""Email and WhatsApp transports.

Both are chosen by name from configuration, so swapping a provider is an
environment change rather than a code change. The default for each is a logging
transport that records what *would* be sent and sends nothing — appropriate for
development and honest about not being wired to a real provider.

No credentials are invented. A transport that lacks configuration refuses to
claim it delivered anything.
"""

from __future__ import annotations

import logging
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from typing import Protocol

from app.core.config import get_settings

logger = logging.getLogger("app.notifications.transport")


@dataclass(slots=True)
class EmailMessagePayload:
    to: str
    subject: str
    html_body: str
    text_body: str
    reply_to: str | None = None


class EmailTransport(Protocol):
    name: str

    @property
    def is_live(self) -> bool: ...

    def send(self, message: EmailMessagePayload) -> bool: ...


class LoggingEmailTransport:
    """Development transport. Records the message; delivers nothing."""

    name = "log"

    @property
    def is_live(self) -> bool:
        return False

    def send(self, message: EmailMessagePayload) -> bool:
        logger.info(
            "email (not sent: logging transport) to=%s subject=%r chars=%d",
            message.to,
            message.subject,
            len(message.html_body),
        )
        return False


class SmtpEmailTransport:
    """Real SMTP delivery (Hostinger: smtp.hostinger.com, 465 SSL or 587 STARTTLS).

    Selected when EMAIL_PROVIDER=smtp, or automatically once SMTP_HOST is set.
    `send` logs failures and reports not-sent; it never raises into the order
    flow. `deliver` raises, so the test-email script can show the real error.
    """

    name = "smtp"

    @property
    def is_live(self) -> bool:
        settings = get_settings()
        return bool(settings.smtp_host)

    @staticmethod
    def build_message(message: EmailMessagePayload) -> EmailMessage:
        settings = get_settings()
        email = EmailMessage()
        email["From"] = formataddr((settings.email_from_name, settings.mail_sender_address))
        email["To"] = message.to
        email["Subject"] = message.subject
        email["Date"] = formatdate(localtime=True)
        domain = settings.mail_sender_address.rpartition("@")[2] or None
        email["Message-ID"] = make_msgid(domain=domain)
        if message.reply_to:
            email["Reply-To"] = message.reply_to
        email.set_content(message.text_body)
        email.add_alternative(message.html_body, subtype="html")
        return email

    @staticmethod
    def _open(host: str, port: int, timeout: int) -> smtplib.SMTP:
        context = ssl.create_default_context()
        if port == 465:
            return smtplib.SMTP_SSL(host, port, timeout=timeout, context=context)
        server = smtplib.SMTP(host, port, timeout=timeout)
        if get_settings().smtp_use_tls:
            server.starttls(context=context)
        return server

    def deliver(self, message: EmailMessagePayload) -> None:
        settings = get_settings()
        if not settings.smtp_host:
            raise RuntimeError("SMTP_HOST is not set")
        email = self.build_message(message)
        ports = [settings.smtp_port]
        if settings.smtp_port == 465:
            ports.append(587)  # fallback when the SSL port is blocked

        last_error: Exception | None = None
        for port in ports:
            try:
                server = self._open(settings.smtp_host, port, settings.smtp_timeout_seconds)
            except (OSError, smtplib.SMTPException) as exc:
                last_error = exc
                logger.warning("SMTP connect to %s:%s failed: %s", settings.smtp_host, port, exc)
                continue
            with server:
                if settings.smtp_username and settings.smtp_password:
                    server.login(settings.smtp_username, settings.smtp_password)
                server.send_message(email)
            return
        assert last_error is not None
        raise last_error

    def send(self, message: EmailMessagePayload) -> bool:
        try:
            self.deliver(message)
        except Exception:
            # Credentials are never included in the log record.
            logger.exception("SMTP delivery failed to=%s subject=%r", message.to, message.subject)
            return False
        logger.info("email sent to=%s subject=%r", message.to, message.subject)
        return True


def build_email_transport() -> EmailTransport:
    if get_settings().email_transport_name == "smtp":
        return SmtpEmailTransport()
    return LoggingEmailTransport()


# --------------------------------------------------------------------- whatsapp
@dataclass(slots=True)
class WhatsAppMessagePayload:
    to: str
    body: str
    template: str | None = None


class WhatsAppTransport(Protocol):
    name: str

    @property
    def is_live(self) -> bool: ...

    def send(self, message: WhatsAppMessagePayload) -> bool: ...


class LoggingWhatsAppTransport:
    """Development transport.

    No paid WhatsApp Business provider is configured. Integrating one requires an
    approved WhatsApp Business account, message templates approved by Meta, and
    the provider's official API contract — none of which are available here, so
    this records the message instead of inventing an API call.
    """

    name = "log"

    @property
    def is_live(self) -> bool:
        return False

    def send(self, message: WhatsAppMessagePayload) -> bool:
        logger.info(
            "whatsapp (not sent: logging transport) to=%s template=%s body=%r",
            message.to,
            message.template,
            message.body[:200],
        )
        return False


def build_whatsapp_transport() -> WhatsAppTransport:
    """Return the configured transport.

    Only the logging transport exists. An unrecognised WHATSAPP_PROVIDER falls
    back to logging with a warning rather than silently doing nothing.
    """
    settings = get_settings()
    if settings.whatsapp_provider not in ("log", "", None):
        logger.warning(
            "WHATSAPP_PROVIDER=%r has no implementation; falling back to the logging transport",
            settings.whatsapp_provider,
        )
    return LoggingWhatsAppTransport()


class WhatsAppNotifier:
    """Event-shaped WhatsApp API, mirroring the spec's method names."""

    def __init__(self, transport: WhatsAppTransport | None = None) -> None:
        self._transport = transport or build_whatsapp_transport()

    @property
    def is_live(self) -> bool:
        return self._transport.is_live

    def _send(self, to: str | None, body: str, template: str) -> bool:
        if not to:
            return False
        return self._transport.send(
            WhatsAppMessagePayload(to=to, body=body, template=template)
        )

    def send_order_confirmation(self, to: str | None, order_number: str, total: str) -> bool:
        return self._send(
            to,
            f"RG Thrifting Hub: your order {order_number} is confirmed. Total {total}.",
            "order_confirmation",
        )

    def send_dispatch_notification(
        self, to: str | None, order_number: str, tracking: str | None
    ) -> bool:
        suffix = f" Tracking: {tracking}." if tracking else ""
        return self._send(
            to,
            f"RG Thrifting Hub: order {order_number} has been dispatched.{suffix}",
            "order_dispatched",
        )

    def send_delivery_notification(self, to: str | None, order_number: str) -> bool:
        return self._send(
            to,
            f"RG Thrifting Hub: order {order_number} has been delivered. Thank you!",
            "order_delivered",
        )

    def send_cancellation_notification(self, to: str | None, order_number: str) -> bool:
        return self._send(
            to,
            f"RG Thrifting Hub: order {order_number} has been cancelled.",
            "order_cancelled",
        )
