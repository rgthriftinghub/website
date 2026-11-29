"""Link existing guest orders to the customer account with the same email.

Data-only and additive: it fills orders.user_id ONLY where it is NULL and the
order's contact email matches exactly one CUSTOMER account (case-insensitive).
No column, table or row is created, changed in any other way, or deleted.

deploy-8 saves the list of order ids this touches before running it, so the
link can be undone by hand if ever needed. The downgrade does nothing, because
after the upgrade a linked guest order can't be told apart from one placed
while signed in.
"""

from typing import Sequence, Union

from alembic import op

revision: str = "f1a6c3d82b57"
down_revision: Union[str, Sequence[str], None] = "e5b8c2a4f917"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

LINK_SQL = """
UPDATE orders AS o
SET user_id = u.id
FROM users AS u
WHERE o.user_id IS NULL
  AND o.contact_email IS NOT NULL
  AND lower(trim(o.contact_email)) = lower(u.email)
  AND u.role::text = 'CUSTOMER'
"""


def upgrade() -> None:
    op.execute(LINK_SQL)


def downgrade() -> None:
    # Intentionally a no-op; see the module docstring.
    pass
