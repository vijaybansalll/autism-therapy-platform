"""Subscription plans store with canonical defaults merged over Supabase/JSON overrides."""

from __future__ import annotations

from typing import Any

from app.db.mappers import from_plan_row, to_plan_row
from app.db.supabase_client import (
    is_supabase_configured,
    postgrest_request,
    raise_for_postgrest,
)
from app.models.domain import SUBSCRIPTION_PLANS, SubscriptionPlanMeta, SubscriptionTier
from app.storage.json_store import JsonFileStore
from app.storage.paths import get_index_file_path


def _apply_plan_patch(
    current: SubscriptionPlanMeta, patch: dict[str, Any]
) -> SubscriptionPlanMeta:
    updates = current.model_dump()

    for str_key in ("tierLabel", "title", "description", "ctaLabel"):
        val = patch.get(str_key)
        if isinstance(val, str) and val.strip():
            updates[str_key] = val.strip()

    for price_key in ("monthlyPrice", "annualPrice"):
        val = patch.get(price_key)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            updates[price_key] = max(0.0, round(float(val), 2))

    if isinstance(patch.get("popular"), bool):
        updates["popular"] = patch["popular"]

    if isinstance(patch.get("benefits"), list):
        cleaned = [b.strip() for b in patch["benefits"] if isinstance(b, str) and b.strip()]
        if cleaned:
            updates["benefits"] = cleaned

    if "maxTherapies" in patch:
        raw_max = patch["maxTherapies"]
        if raw_max is None:
            updates["maxTherapies"] = None
        elif isinstance(raw_max, (int, float)) and not isinstance(raw_max, bool):
            updates["maxTherapies"] = max(1, round(float(raw_max)))

    return SubscriptionPlanMeta.model_validate(updates)


def _merge_with_base_plans(stored: list[dict[str, Any]]) -> list[SubscriptionPlanMeta]:
    by_id = {item.get("id"): item for item in stored if isinstance(item, dict) and item.get("id")}
    merged: list[SubscriptionPlanMeta] = []
    for base in SUBSCRIPTION_PLANS:
        override = by_id.get(base.id)
        merged.append(_apply_plan_patch(base, override) if override else base)
    return merged


def _normalize_plans_index(raw: Any) -> dict[str, Any]:
    stored = raw.get("plans") if isinstance(raw, dict) else []
    items = stored if isinstance(stored, list) else []
    return {"plans": [p.model_dump() for p in _merge_with_base_plans(items)]}


_plans_store: JsonFileStore[dict[str, Any]] = JsonFileStore(
    get_file_path=lambda: get_index_file_path("plans.json"),
    create_default=lambda: {"plans": [p.model_dump() for p in SUBSCRIPTION_PLANS]},
    normalize=_normalize_plans_index,
)


async def list_subscription_plans() -> list[SubscriptionPlanMeta]:
    if is_supabase_configured():
        res = await postgrest_request("GET", "subscription_plans", params={"select": "*"})
        raise_for_postgrest(res, "Supabase listSubscriptionPlans failed")
        rows = res.json()
        mapped = [from_plan_row(r).model_dump() for r in rows] if isinstance(rows, list) else []
        return _merge_with_base_plans(mapped)

    data = await _plans_store.read()
    return [SubscriptionPlanMeta.model_validate(p) for p in data["plans"]]


async def update_subscription_plan_pricing(
    plan_id: SubscriptionTier, patch: dict[str, Any]
) -> dict[str, Any] | None:
    if is_supabase_configured():
        plans = await list_subscription_plans()
        current = next((p for p in plans if p.id == plan_id), None)
        if not current:
            return None

        updated_item = _apply_plan_patch(current, patch)
        res = await postgrest_request(
            "POST",
            "subscription_plans",
            params={"on_conflict": "id"},
            json_body=to_plan_row(updated_item),
            prefer="resolution=merge-duplicates,return=representation",
        )
        raise_for_postgrest(res, "Supabase updateSubscriptionPlanPricing failed")
        return {
            "updated": updated_item,
            "plans": [updated_item if p.id == plan_id else p for p in plans],
        }

    updated_item: SubscriptionPlanMeta | None = None

    def _apply(state: dict[str, Any]) -> dict[str, Any]:
        nonlocal updated_item
        current_plans = [SubscriptionPlanMeta.model_validate(p) for p in state["plans"]]
        next_plans: list[dict[str, Any]] = []
        for plan in current_plans:
            if plan.id == plan_id:
                updated_item = _apply_plan_patch(plan, patch)
                next_plans.append(updated_item.model_dump())
            else:
                next_plans.append(plan.model_dump())
        return {"plans": next_plans}

    next_state = await _plans_store.update(_apply)
    if updated_item is None:
        return None
    return {
        "updated": updated_item,
        "plans": [SubscriptionPlanMeta.model_validate(p) for p in next_state["plans"]],
    }


def reset_plans_store_cache() -> None:
    _plans_store.invalidate_cache()
