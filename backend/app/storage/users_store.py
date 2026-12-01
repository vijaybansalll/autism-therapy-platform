"""Platform users store supporting Supabase Postgres and local JSON fallback."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from app.db.mappers import from_platform_user_row, to_platform_user_row
from app.db.supabase_client import (
    is_supabase_configured,
    postgrest_request,
    raise_for_postgrest,
)
from app.models.domain import PlatformUser, SubscriptionTier
from app.storage.json_store import JsonFileStore
from app.storage.paths import get_index_file_path
from app.utils.formatters import build_avatar_data_url

DEFAULT_USERS: list[dict[str, Any]] = [
    {
        "id": "usr-maya-01",
        "name": "Maya Patel",
        "email": "maya.patel@example.com",
        "avatarUrl": build_avatar_data_url("Maya Patel", 0),
        "role": "Parent / Caregiver",
        "childName": "Aarav",
        "childAge": "6 years",
        "subscriptionPlan": "intermediate",
        "status": "active",
        "sessionsCompleted": 14,
        "joinedAt": "2026-10-12T09:30:00.000Z",
    },
    {
        "id": "usr-daniel-02",
        "name": "Daniel Brooks",
        "email": "d.brooks@example.com",
        "avatarUrl": build_avatar_data_url("Daniel Brooks", 1),
        "role": "Father / Caregiver",
        "childName": "Liam",
        "childAge": "5 years",
        "subscriptionPlan": "basic",
        "status": "active",
        "sessionsCompleted": 6,
        "joinedAt": "2026-10-28T14:15:00.000Z",
    },
    {
        "id": "usr-priya-03",
        "name": "Priya Nair",
        "email": "priya.nair@example.com",
        "avatarUrl": build_avatar_data_url("Priya Nair", 2),
        "role": "Caregiver & Educator",
        "childName": "Ananya",
        "childAge": "8 years",
        "subscriptionPlan": "advance",
        "status": "active",
        "sessionsCompleted": 27,
        "joinedAt": "2026-09-18T11:00:00.000Z",
    },
    {
        "id": "usr-elena-04",
        "name": "Elena Gomez",
        "email": "elena.gomez@example.com",
        "avatarUrl": build_avatar_data_url("Elena Gomez", 3),
        "role": "Parent / Caregiver",
        "childName": "Mateo",
        "childAge": "7 years",
        "subscriptionPlan": "ultra",
        "status": "active",
        "sessionsCompleted": 39,
        "joinedAt": "2026-08-22T16:45:00.000Z",
    },
]


def _normalize_users_index(raw: Any) -> dict[str, Any]:
    raw_list = raw.get("users") if isinstance(raw, dict) else None
    source = raw_list if isinstance(raw_list, list) else DEFAULT_USERS
    normalized: list[dict[str, Any]] = []
    for idx, item in enumerate(source):
        if not isinstance(item, dict):
            continue
        user_copy = dict(item)
        if not user_copy.get("avatarUrl") and user_copy.get("name"):
            user_copy["avatarUrl"] = build_avatar_data_url(str(user_copy["name"]), idx)
        normalized.append(user_copy)
    return {"users": normalized}


_users_store: JsonFileStore[dict[str, Any]] = JsonFileStore(
    get_file_path=lambda: get_index_file_path("users.json"),
    create_default=lambda: {"users": list(DEFAULT_USERS)},
    normalize=_normalize_users_index,
)


async def list_platform_users() -> list[PlatformUser]:
    if is_supabase_configured():
        res = await postgrest_request(
            "GET",
            "platform_users",
            params={"select": "*", "order": "joined_at.desc"},
        )
        raise_for_postgrest(res, "Supabase listPlatformUsers failed")
        rows = res.json()
        return [
            from_platform_user_row(row, idx)
            for idx, row in enumerate(rows if isinstance(rows, list) else [])
        ]

    data = await _users_store.read()
    users = [PlatformUser.model_validate(u) for u in data["users"]]
    return sorted(users, key=lambda u: u.joinedAt, reverse=True)


async def create_platform_user(
    *,
    name: str,
    email: str,
    avatar_url: str | None = None,
    role: str | None = None,
    child_name: str | None = None,
    child_age: str | None = None,
    subscription_plan: SubscriptionTier | None = None,
) -> PlatformUser:
    clean_name = name.strip()
    now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")

    if is_supabase_configured():
        existing = await list_platform_users()
        new_user = PlatformUser(
            id=f"usr-{uuid.uuid4().hex[:8]}",
            name=clean_name,
            email=email.strip(),
            avatarUrl=avatar_url or build_avatar_data_url(clean_name, len(existing)),
            role=(role or "").strip() or "Parent / Caregiver",
            childName=(child_name or "").strip() or "Learner",
            childAge=(child_age or "").strip() or "6 years",
            subscriptionPlan=subscription_plan or "basic",
            status="active",
            sessionsCompleted=0,
            joinedAt=now_iso,
        )
        res = await postgrest_request(
            "POST",
            "platform_users",
            json_body=to_platform_user_row(new_user),
            prefer="return=representation",
        )
        raise_for_postgrest(res, "Supabase createPlatformUser failed")
        rows = res.json()
        row = rows[0] if isinstance(rows, list) and rows else to_platform_user_row(new_user)
        return from_platform_user_row(row, len(existing))

    state = await _users_store.read()
    new_user = PlatformUser(
        id=f"usr-{uuid.uuid4().hex[:8]}",
        name=clean_name,
        email=email.strip(),
        avatarUrl=avatar_url or build_avatar_data_url(clean_name, len(state["users"])),
        role=(role or "").strip() or "Parent / Caregiver",
        childName=(child_name or "").strip() or "Learner",
        childAge=(child_age or "").strip() or "6 years",
        subscriptionPlan=subscription_plan or "basic",
        status="active",
        sessionsCompleted=0,
        joinedAt=now_iso,
    )
    await _users_store.update(lambda curr: {"users": [new_user.model_dump(), *curr["users"]]})
    return new_user


async def update_platform_user(
    user_id: str, updater: Callable[[PlatformUser], PlatformUser]
) -> PlatformUser | None:
    if is_supabase_configured():
        res = await postgrest_request(
            "GET",
            "platform_users",
            params={"select": "*", "id": f"eq.{user_id}", "limit": "1"},
        )
        raise_for_postgrest(res, "Supabase fetch platform user failed")
        rows = res.json()
        if not rows:
            return None
        current = from_platform_user_row(rows[0])
        next_user = updater(current)
        upd_res = await postgrest_request(
            "PATCH",
            "platform_users",
            params={"id": f"eq.{user_id}"},
            json_body=to_platform_user_row(next_user),
            prefer="return=representation",
        )
        raise_for_postgrest(upd_res, "Supabase updatePlatformUser failed")
        upd_rows = upd_res.json()
        return from_platform_user_row(upd_rows[0]) if upd_rows else None

    updated_record: PlatformUser | None = None

    def _apply(curr: dict[str, Any]) -> dict[str, Any]:
        nonlocal updated_record
        users = list(curr["users"])
        for idx, raw in enumerate(users):
            if raw.get("id") == user_id:
                updated_record = updater(PlatformUser.model_validate(raw))
                users[idx] = updated_record.model_dump()
                return {"users": users}
        return curr

    await _users_store.update(_apply)
    return updated_record


async def delete_platform_user(user_id: str) -> bool:
    if is_supabase_configured():
        res = await postgrest_request(
            "DELETE",
            "platform_users",
            params={"id": f"eq.{user_id}", "select": "id"},
            prefer="return=representation",
        )
        raise_for_postgrest(res, "Supabase deletePlatformUser failed")
        rows = res.json()
        return bool(rows)

    deleted = False

    def _apply(curr: dict[str, Any]) -> dict[str, Any]:
        nonlocal deleted
        users = curr["users"]
        if not any(u.get("id") == user_id for u in users):
            return curr
        deleted = True
        return {"users": [u for u in users if u.get("id") != user_id]}

    await _users_store.update(_apply)
    return deleted


def reset_users_store_cache() -> None:
    _users_store.invalidate_cache()
