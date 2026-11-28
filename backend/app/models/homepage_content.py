"""Admin-editable homepage texts and image paths, one row per content key."""
from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin
from sqlalchemy import String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column


class HomepageContent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "homepage_content"
    __table_args__ = (UniqueConstraint("key", name="uq_homepage_content_key"),)

    key: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    value: Mapped[str] = mapped_column(Text, nullable=False, default="")
