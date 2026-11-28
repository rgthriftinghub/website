"""Homepage content: public read, Admin/Manager (SETTINGS_MANAGE) edit."""
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.v1.dependencies import require_permission
from app.db.session import get_db
from app.models.enums import Permission
from app.models.user import User
from app.services import homepage_content as homepage_service

router = APIRouter()
admin_router = APIRouter()


class HomepageContentUpdate(BaseModel):
    values: dict[str, str]


@router.get("")
def public_homepage_content(response: Response, db: Session = Depends(get_db)) -> dict[str, str]:
    # Short shared cache: edits show within a minute without a DB hit per visitor.
    response.headers["Cache-Control"] = "public, max-age=30, stale-while-revalidate=30"
    return homepage_service.saved_values(db)


@admin_router.get("")
def admin_homepage_content(
    _actor: User = Depends(require_permission(Permission.SETTINGS_MANAGE)), db: Session = Depends(get_db)
) -> dict[str, str]:
    return homepage_service.saved_values(db)


@admin_router.put("")
def update_homepage_content(
    payload: HomepageContentUpdate,
    _actor: User = Depends(require_permission(Permission.SETTINGS_MANAGE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    errors = homepage_service.validate(payload.values)
    if errors:
        raise HTTPException(status_code=422, detail=errors)
    return homepage_service.save_values(db, payload.values)
