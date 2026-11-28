from app.models.admin import StaffPermissionGrant
from app.models.enums import Permission, UserRole
from app.services import homepage_content as homepage_service
from tests.conftest import create_user, sign_in


def test_validate_reports_field_name_and_message():
    errors = homepage_service.validate({"nope": "x", "hero.1.title": "x" * 500, "hero.1.image": "javascript:alert(1)"})
    by_key = {error["loc"][-1]: error["msg"] for error in errors}
    assert by_key["nope"] == "Unknown homepage field"
    assert "at most" in by_key["hero.1.title"]
    assert "Image" in by_key["hero.1.image"]
    assert homepage_service.validate({"categories.title": "Shop by category", "categories.card.2.image": "/editorial/a.jpg"}) == []


def test_admin_saves_and_clears_homepage_content(admin_client):
    resp = admin_client.put("/api/v1/admin/homepage-content", json={"values": {"categories.title": "Shop by department"}})
    assert resp.status_code == 200, resp.text
    assert admin_client.get("/api/v1/homepage-content").json()["categories.title"] == "Shop by department"
    resp = admin_client.put("/api/v1/admin/homepage-content", json={"values": {"categories.title": ""}})
    assert "categories.title" not in resp.json()


def test_invalid_value_returns_field_error(admin_client):
    resp = admin_client.put("/api/v1/admin/homepage-content", json={"values": {"closing.title": "x" * 200}})
    assert resp.status_code == 422
    assert resp.json()["detail"][0]["loc"] == ["body", "values", "closing.title"]


def test_only_admin_or_manager_can_edit(client, db):
    staff, password = create_user(db, UserRole.STAFF)
    sign_in(client, staff.email, password)
    payload = {"values": {"closing.title": "Hi"}}
    assert client.put("/api/v1/admin/homepage-content", json=payload).status_code == 403
    db.add(StaffPermissionGrant(user_id=staff.id, permission=Permission.SETTINGS_MANAGE)); db.commit()
    assert client.put("/api/v1/admin/homepage-content", json=payload).status_code == 200
