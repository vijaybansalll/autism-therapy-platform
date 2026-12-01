"""Row mappers translating between Postgres snake_case columns and camelCase API models."""

from __future__ import annotations

from typing import Any

from app.models.domain import (
    PlatformUser,
    PracticeSubmission,
    RatingTier,
    SubscriptionPlanMeta,
    SubscriptionTier,
    VideoAnalysis,
    VideoRecord,
)
from app.utils.formatters import build_avatar_data_url


def _as_subscription_tier(value: Any) -> SubscriptionTier | None:
    if value in ("basic", "intermediate", "advance", "ultra"):
        return value  # type: ignore[return-value]
    return None


def _as_rating_tier(value: Any) -> RatingTier:
    if value in ("poor", "average", "good", "excellent"):
        return value  # type: ignore[return-value]
    return "average"


def to_video_row(record: VideoRecord) -> dict[str, Any]:
    return {
        "id": record.id,
        "title": record.title,
        "description": record.description,
        "category": record.category,
        "subscription_type": record.subscriptionType,
        "target_age": record.targetAge,
        "therapy_goal": record.therapyGoal,
        "faqs": [faq.model_dump() for faq in (record.faqs or [])],
        "file_name": record.fileName,
        "mime_type": record.mimeType,
        "file_size": record.fileSize,
        "duration": record.duration,
        "width": record.width,
        "height": record.height,
        "stored_file_name": record.storedFileName,
        "poster_data_url": record.posterDataUrl,
        "status": record.status,
        "published": record.published,
        "scheduled_publish_at": record.scheduledPublishAt,
        "created_at": record.createdAt,
        "updated_at": record.updatedAt,
        "analysis": record.analysis.model_dump(exclude_none=True),
        "chapters": [ch.model_dump(exclude_none=True) for ch in record.chapters],
        "scene_samples": [s.model_dump(exclude_none=True) for s in record.sceneSamples],
    }


def from_video_row(row: dict[str, Any]) -> VideoRecord:
    status_val = row.get("status")
    status = status_val if status_val in ("analyzing", "error") else "ready"
    faqs_raw = row.get("faqs")
    chapters_raw = row.get("chapters")
    samples_raw = row.get("scene_samples")

    return VideoRecord.model_validate(
        {
            "id": row["id"],
            "title": row["title"],
            "description": row.get("description") or "",
            "category": row["category"],
            "subscriptionType": _as_subscription_tier(row.get("subscription_type")),
            "targetAge": row.get("target_age") or None,
            "therapyGoal": row.get("therapy_goal") or None,
            "faqs": faqs_raw if isinstance(faqs_raw, list) else None,
            "fileName": row["file_name"],
            "mimeType": row["mime_type"],
            "fileSize": int(row["file_size"]),
            "duration": float(row["duration"]),
            "width": int(row["width"]),
            "height": int(row["height"]),
            "storedFileName": row["stored_file_name"],
            "posterDataUrl": row.get("poster_data_url") or None,
            "status": status,
            "published": bool(row.get("published")),
            "scheduledPublishAt": row.get("scheduled_publish_at") or None,
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "analysis": VideoAnalysis.model_validate(row["analysis"]),
            "chapters": chapters_raw if isinstance(chapters_raw, list) else [],
            "sceneSamples": samples_raw if isinstance(samples_raw, list) else [],
        }
    )


def to_platform_user_row(user: PlatformUser) -> dict[str, Any]:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "avatar_url": user.avatarUrl,
        "role": user.role,
        "child_name": user.childName,
        "child_age": user.childAge,
        "subscription_plan": user.subscriptionPlan,
        "status": user.status,
        "sessions_completed": user.sessionsCompleted,
        "joined_at": user.joinedAt,
    }


def from_platform_user_row(row: dict[str, Any], index: int = 0) -> PlatformUser:
    return PlatformUser.model_validate(
        {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "avatarUrl": row.get("avatar_url") or build_avatar_data_url(row["name"], index),
            "role": row["role"],
            "childName": row["child_name"],
            "childAge": row["child_age"],
            "subscriptionPlan": _as_subscription_tier(row.get("subscription_plan")) or "basic",
            "status": "suspended" if row.get("status") == "suspended" else "active",
            "sessionsCompleted": int(row.get("sessions_completed") or 0),
            "joinedAt": row["joined_at"],
        }
    )


def to_practice_row(submission: PracticeSubmission) -> dict[str, Any]:
    return {
        "id": submission.id,
        "video_id": submission.videoId,
        "video_title": submission.videoTitle,
        "learner_name": submission.learnerName,
        "notes": submission.notes,
        "file_name": submission.fileName,
        "mime_type": submission.mimeType,
        "file_size": submission.fileSize,
        "duration": submission.duration,
        "stored_file_name": submission.storedFileName,
        "poster_data_url": submission.posterDataUrl,
        "overall_rating": submission.overallRating,
        "overall_score": submission.overallScore,
        "chapter_ratings": [cr.model_dump() for cr in submission.chapterRatings],
        "reviewed_by_admin": submission.reviewedByAdmin,
        "admin_note": submission.adminNote,
        "created_at": submission.createdAt,
        "updated_at": submission.updatedAt,
    }


def from_practice_row(row: dict[str, Any]) -> PracticeSubmission:
    ratings_raw = row.get("chapter_ratings")
    return PracticeSubmission.model_validate(
        {
            "id": row["id"],
            "videoId": row["video_id"],
            "videoTitle": row["video_title"],
            "learnerName": row["learner_name"],
            "notes": row.get("notes") or "",
            "fileName": row["file_name"],
            "mimeType": row["mime_type"],
            "fileSize": int(row["file_size"]),
            "duration": float(row["duration"]),
            "storedFileName": row["stored_file_name"],
            "posterDataUrl": row.get("poster_data_url") or None,
            "overallRating": _as_rating_tier(row.get("overall_rating")),
            "overallScore": float(row["overall_score"]),
            "chapterRatings": ratings_raw if isinstance(ratings_raw, list) else [],
            "reviewedByAdmin": bool(row.get("reviewed_by_admin")),
            "adminNote": row.get("admin_note") or None,
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }
    )


def to_plan_row(plan: SubscriptionPlanMeta) -> dict[str, Any]:
    return {
        "id": plan.id,
        "tier_label": plan.tierLabel,
        "title": plan.title,
        "description": plan.description,
        "monthly_price": plan.monthlyPrice,
        "annual_price": plan.annualPrice,
        "popular": bool(plan.popular),
        "cta_label": plan.ctaLabel,
        "benefits": plan.benefits,
        "max_therapies": plan.maxTherapies,
    }


def from_plan_row(row: dict[str, Any]) -> SubscriptionPlanMeta:
    raw_max = row.get("max_therapies")
    benefits_raw = row.get("benefits")
    return SubscriptionPlanMeta.model_validate(
        {
            "id": _as_subscription_tier(row.get("id")) or "basic",
            "tierLabel": row["tier_label"],
            "title": row["title"],
            "description": row["description"],
            "monthlyPrice": float(row["monthly_price"]),
            "annualPrice": float(row["annual_price"]),
            "popular": bool(row.get("popular")),
            "ctaLabel": row["cta_label"],
            "benefits": benefits_raw if isinstance(benefits_raw, list) else [],
            "maxTherapies": None if raw_max is None else int(raw_max),
        }
    )
