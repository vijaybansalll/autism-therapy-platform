"""Admin endpoints for subscription plans and platform users."""

from __future__ import annotations

import logging

from starlette.requests import Request
from starlette.routing import Route

from app.http.responses import api_error, api_json, read_json_body
from app.models.domain import (
    CreateUserRequest,
    PlanPatchRequest,
    UpdateUserRequest,
    ValidationError,
    parse_safe_id,
)
from app.storage.plans_store import (
    list_subscription_plans,
    update_subscription_plan_pricing,
)
from app.storage.users_store import (
    create_platform_user,
    delete_platform_user,
    list_platform_users,
    update_platform_user,
)

logger = logging.getLogger(__name__)


async def get_admin_plans(_request: Request):
    try:
        plans = await list_subscription_plans()
        return api_json({"plans": [p.model_dump() for p in plans]})
    except Exception as exc:
        logger.exception("Failed to list subscription plans: %s", exc)
        return api_error("Failed to load subscription plans.", 500)


async def patch_admin_plan(request: Request):
    try:
        ok, body = await read_json_body(request)
        if not ok:
            return body
        try:
            parsed = PlanPatchRequest.model_validate(body)
        except ValidationError as exc:
            return api_error("Invalid subscription plan payload", 400, exc.errors())

        patch_dict = {
            key: getattr(parsed, key)
            for key in parsed.model_fields_set
            if key != "id"
        }
        result = await update_subscription_plan_pricing(parsed.id, patch_dict)
        if not result:
            return api_error("Plan not found", 404)

        return api_json(
            {
                "plan": result["updated"].model_dump(),
                "plans": [p.model_dump() for p in result["plans"]],
            }
        )
    except Exception as exc:
        logger.exception("Failed to update subscription plan: %s", exc)
        return api_error("Failed to update subscription plan", 500)


async def get_admin_users(_request: Request):
    try:
        users = await list_platform_users()
        return api_json({"users": [u.model_dump() for u in users]})
    except Exception as exc:
        logger.exception("Failed to list platform users: %s", exc)
        return api_error("Failed to load platform users", 500)


async def post_admin_user(request: Request):
    try:
        ok, body = await read_json_body(request)
        if not ok:
            return body
        try:
            parsed = CreateUserRequest.model_validate(body)
        except ValidationError as exc:
            return api_error("Invalid user details", 400, exc.errors())

        user = await create_platform_user(
            name=parsed.name,
            email=parsed.email,
            avatar_url=parsed.avatarUrl,
            role=parsed.role,
            child_name=parsed.childName,
            child_age=parsed.childAge,
            subscription_plan=parsed.subscriptionPlan,
        )
        return api_json({"user": user.model_dump()}, status_code=201)
    except Exception as exc:
        logger.exception("Failed to create platform user: %s", exc)
        return api_error("Failed to create platform user", 500)


async def patch_admin_user(request: Request):
    try:
        user_id = parse_safe_id(request.path_params.get("raw_id"))
        if not user_id:
            return api_error("Invalid user ID", 400)

        ok, body = await read_json_body(request)
        if not ok:
            return body
        try:
            parsed = UpdateUserRequest.model_validate(body)
        except ValidationError as exc:
            return api_error("Invalid user update", 400, exc.errors())

        updated = await update_platform_user(
            user_id,
            lambda curr: curr.model_copy(
                update={
                    "name": parsed.name if parsed.name is not None else curr.name,
                    "email": parsed.email if parsed.email is not None else curr.email,
                    "role": parsed.role if parsed.role is not None else curr.role,
                    "childName": (
                        parsed.childName if parsed.childName is not None else curr.childName
                    ),
                    "childAge": (
                        parsed.childAge if parsed.childAge is not None else curr.childAge
                    ),
                    "subscriptionPlan": (
                        parsed.subscriptionPlan
                        if parsed.subscriptionPlan is not None
                        else curr.subscriptionPlan
                    ),
                    "status": parsed.status if parsed.status is not None else curr.status,
                }
            ),
        )
        if not updated:
            return api_error("User not found", 404)
        return api_json({"user": updated.model_dump()})
    except Exception as exc:
        logger.exception("Failed to update user: %s", exc)
        return api_error("Failed to update user", 500)


async def delete_admin_user(request: Request):
    try:
        user_id = parse_safe_id(request.path_params.get("raw_id"))
        if not user_id:
            return api_error("Invalid user ID", 400)

        deleted = await delete_platform_user(user_id)
        if not deleted:
            return api_error("User not found", 404)
        return api_json({"ok": True})
    except Exception as exc:
        logger.exception("Failed to delete user: %s", exc)
        return api_error("Failed to delete user.", 500)


routes = [
    Route("/api/admin/plans", get_admin_plans, methods=["GET"]),
    Route("/api/admin/plans", patch_admin_plan, methods=["PATCH"]),
    Route("/api/admin/users", get_admin_users, methods=["GET"]),
    Route("/api/admin/users", post_admin_user, methods=["POST"]),
    Route("/api/admin/users/{raw_id}", patch_admin_user, methods=["PATCH"]),
    Route("/api/admin/users/{raw_id}", delete_admin_user, methods=["DELETE"]),
]
