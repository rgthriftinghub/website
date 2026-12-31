"""Record the Facebook/Instagram click id an order came from.

Additive: one nullable column. Existing orders keep NULL.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a7d2e9b4c615"
down_revision: Union[str, Sequence[str], None] = "f1a6c3d82b57"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("orders", sa.Column("fbclid", sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column("orders", "fbclid")
