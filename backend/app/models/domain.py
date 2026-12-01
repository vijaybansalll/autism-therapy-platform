"""Pure-Python typed domain models, strict validators, and shared therapy constants."""

from __future__ import annotations

import dataclasses
import json
import math
import re
from dataclasses import dataclass, field, fields
from typing import Any, Literal, Self

SubscriptionTier = Literal["basic", "intermediate", "advance", "ultra"]
RatingTier = Literal["poor", "average", "good", "excellent"]

SAFE_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,80}$")
ALLOWED_VIDEO_EXTENSIONS_RE = re.compile(r"\.(mp4|webm|mov|m4v|mkv|avi)$", re.IGNORECASE)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

SUBSCRIPTION_TIERS: tuple[SubscriptionTier, ...] = (
    "basic",
    "intermediate",
    "advance",
    "ultra",
)
RATING_TIERS: tuple[RatingTier, ...] = ("poor", "average", "good", "excellent")

TIER_TO_SCORE: dict[RatingTier, int] = {
    "poor": 35,
    "average": 58,
    "good": 78,
    "excellent": 94,
}


class ValidationError(ValueError):
    """Structured validation error mirroring field-level error reporting."""

    def __init__(self, issues: list[dict[str, Any]]) -> None:
        self._issues = issues
        summary = "; ".join(
            f"{'.'.join(str(p) for p in i.get('loc', []))}: {i.get('msg')}"
            for i in issues
        )
        super().__init__(summary or "Validation failed")

    def errors(self) -> list[dict[str, Any]]:
        return self._issues


def parse_safe_id(raw_id: str | None) -> str | None:
    """Validates resource identifiers to prevent path traversal or injection."""
    if not isinstance(raw_id, str):
        return None
    if SAFE_ID_RE.fullmatch(raw_id):
        return raw_id
    return None


def score_to_rating_tier(score: float) -> RatingTier:
    if score >= 85:
        return "excellent"
    if score >= 68:
        return "good"
    if score >= 48:
        return "average"
    return "poor"


def is_improper_practice_checkpoint(
    alignment_score: float, missing_elements: list[str] | None = None
) -> bool:
    return alignment_score < 75 or bool(missing_elements)


def normalize_subscription_tier(raw: str | None) -> SubscriptionTier:
    if raw in SUBSCRIPTION_TIERS:
        return raw  # type: ignore[return-value]
    return "basic"


def _err(field_name: str, msg: str) -> ValidationError:
    return ValidationError([{"loc": [field_name], "msg": msg}])


def _req_str(
    data: dict[str, Any],
    key: str,
    *,
    strip: bool = False,
    min_len: int = 0,
    max_len: int | None = None,
) -> str:
    val = data.get(key)
    if not isinstance(val, str):
        raise _err(key, "Expected string")
    text = val.strip() if strip else val
    if len(text) < min_len:
        raise _err(key, f"Must be at least {min_len} character(s)")
    if max_len is not None and len(text) > max_len:
        raise _err(key, f"Must be at most {max_len} characters")
    return text


def _opt_str(
    data: dict[str, Any],
    key: str,
    *,
    strip: bool = False,
    min_len: int | None = None,
    max_len: int | None = None,
) -> str | None:
    if key not in data or data[key] is None:
        return None
    return _req_str(
        data,
        key,
        strip=strip,
        min_len=min_len if min_len is not None else 0,
        max_len=max_len,
    )


def _req_float(
    data: dict[str, Any],
    key: str,
    *,
    ge: float | None = None,
    gt: float | None = None,
    le: float | None = None,
) -> float:
    val = data.get(key)
    if not isinstance(val, (int, float)) or isinstance(val, bool) or not math.isfinite(val):
        raise _err(key, "Expected finite number")
    num = float(val)
    if ge is not None and num < ge:
        raise _err(key, f"Must be >= {ge}")
    if gt is not None and num <= gt:
        raise _err(key, f"Must be > {gt}")
    if le is not None and num > le:
        raise _err(key, f"Must be <= {le}")
    return num


def _opt_float(
    data: dict[str, Any],
    key: str,
    *,
    ge: float | None = None,
    le: float | None = None,
) -> float | None:
    if key not in data or data[key] is None:
        return None
    return _req_float(data, key, ge=ge, le=le)


def _req_int(
    data: dict[str, Any], key: str, *, ge: int | None = None, le: int | None = None
) -> int:
    val = data.get(key)
    if not isinstance(val, int) or isinstance(val, bool):
        raise _err(key, "Expected integer")
    if ge is not None and val < ge:
        raise _err(key, f"Must be >= {ge}")
    if le is not None and val > le:
        raise _err(key, f"Must be <= {le}")
    return val


def _opt_int(
    data: dict[str, Any], key: str, *, ge: int | None = None, le: int | None = None
) -> int | None:
    if key not in data or data[key] is None:
        return None
    return _req_int(data, key, ge=ge, le=le)


def _opt_bool(data: dict[str, Any], key: str) -> bool | None:
    if key not in data or data[key] is None:
        return None
    val = data[key]
    if not isinstance(val, bool):
        raise _err(key, "Expected boolean")
    return val


def _req_list(
    data: dict[str, Any],
    key: str,
    *,
    min_len: int = 0,
    max_len: int | None = None,
) -> list[Any]:
    val = data.get(key)
    if not isinstance(val, list):
        raise _err(key, "Expected array")
    if len(val) < min_len:
        raise _err(key, f"Must have at least {min_len} item(s)")
    if max_len is not None and len(val) > max_len:
        raise _err(key, f"Must have at most {max_len} items")
    return val


def _serialize_value(value: Any, *, exclude_none: bool) -> Any:
    if isinstance(value, BaseSchema):
        return value.model_dump(exclude_none=exclude_none)
    if isinstance(value, list):
        return [_serialize_value(item, exclude_none=exclude_none) for item in value]
    if isinstance(value, dict):
        return {
            k: _serialize_value(v, exclude_none=exclude_none)
            for k, v in value.items()
            if not (exclude_none and v is None)
        }
    return value


class BaseSchema:
    """Lightweight dataclass schema helper supporting Pydantic-like dump/copy/validate."""

    def model_dump(self, *, exclude_none: bool = False) -> dict[str, Any]:
        result: dict[str, Any] = {}
        for f in fields(self):  # type: ignore[arg-type]
            if f.name.startswith("_"):
                continue
            val = getattr(self, f.name)
            if exclude_none and val is None:
                continue
            result[f.name] = _serialize_value(val, exclude_none=exclude_none)
        return result

    def model_copy(self, *, update: dict[str, Any] | None = None) -> Self:
        return dataclasses.replace(self, **(update or {}))  # type: ignore[arg-type]

    @classmethod
    def model_validate(cls, raw: Any) -> Self:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise ValidationError([{"loc": [], "msg": "Expected JSON object"}])
        valid_names = {f.name for f in fields(cls) if not f.name.startswith("_")}  # type: ignore[arg-type]
        kwargs = {k: v for k, v in raw.items() if k in valid_names}
        return cls(**kwargs)


@dataclass(slots=True)
class SceneSample(BaseSchema):
    timestamp: float
    deltaScore: float
    audioEnergy: float | None = None
    thumbnailDataUrl: str | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> SceneSample:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("sceneSample", "Expected object")
        return cls(
            timestamp=_req_float(raw, "timestamp", ge=0),
            deltaScore=_req_float(raw, "deltaScore"),
            audioEnergy=_opt_float(raw, "audioEnergy"),
            thumbnailDataUrl=_opt_str(raw, "thumbnailDataUrl"),
        )


def parse_scene_samples_json(raw: Any) -> list[SceneSample]:
    """Safely parses sceneSamples JSON form field, capping at 48 valid entries."""
    if not isinstance(raw, str) or not raw.strip():
        return []
    try:
        parsed = json.loads(raw)
    except Exception:
        return []
    if not isinstance(parsed, list):
        return []

    valid: list[SceneSample] = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        ts = item.get("timestamp")
        delta = item.get("deltaScore")
        if (
            isinstance(ts, (int, float))
            and not isinstance(ts, bool)
            and math.isfinite(ts)
            and ts >= 0
            and isinstance(delta, (int, float))
            and not isinstance(delta, bool)
            and math.isfinite(delta)
        ):
            valid.append(SceneSample.model_validate(item))
        if len(valid) >= 48:
            break
    return valid


@dataclass(slots=True)
class Breakpoint(BaseSchema):
    id: str
    timestamp: float
    label: str
    note: str = ""

    @classmethod
    def model_validate(cls, raw: Any) -> Breakpoint:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("breakpoint", "Expected object")
        return cls(
            id=_req_str(raw, "id", min_len=1, max_len=80),
            timestamp=_req_float(raw, "timestamp", ge=0),
            label=_req_str(raw, "label", min_len=1, max_len=160),
            note=_opt_str(raw, "note", max_len=500) or "",
        )


@dataclass(slots=True)
class Chapter(BaseSchema):
    id: str
    index: int
    title: str
    summary: str = ""
    startTime: float = 0.0
    endTime: float = 0.0
    keyPoints: list[str] = field(default_factory=list)
    breakpoints: list[Breakpoint] = field(default_factory=list)
    sceneScore: float = 0.3
    thumbnailDataUrl: str | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> Chapter:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("chapter", "Expected object")
        kps_raw = _req_list(raw, "keyPoints", max_len=10) if "keyPoints" in raw else []
        kps = [str(kp)[:300] for kp in kps_raw]
        bps_raw = _req_list(raw, "breakpoints", max_len=20) if "breakpoints" in raw else []
        bps = [Breakpoint.model_validate(bp) for bp in bps_raw]
        return cls(
            id=_req_str(raw, "id", min_len=1, max_len=80),
            index=_req_int(raw, "index", ge=1),
            title=_req_str(raw, "title", min_len=1, max_len=200),
            summary=_opt_str(raw, "summary", max_len=1500) or "",
            startTime=_req_float(raw, "startTime", ge=0),
            endTime=_req_float(raw, "endTime", ge=0),
            keyPoints=kps,
            breakpoints=bps,
            sceneScore=_req_float(raw, "sceneScore", ge=0, le=1),
            thumbnailDataUrl=_opt_str(raw, "thumbnailDataUrl"),
        )


@dataclass(slots=True)
class VideoCaptionCue(BaseSchema):
    id: str
    startTime: float
    endTime: float
    text: str

    @classmethod
    def model_validate(cls, raw: Any) -> VideoCaptionCue:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("caption", "Expected object")
        return cls(
            id=_req_str(raw, "id"),
            startTime=_req_float(raw, "startTime", ge=0),
            endTime=_req_float(raw, "endTime", ge=0),
            text=_req_str(raw, "text"),
        )


@dataclass(slots=True)
class VideoAnalysis(BaseSchema):
    overview: str
    detectedTopics: list[str]
    pacing: str
    totalBreakpoints: int
    sceneChangesDetected: int
    analysisMethod: Literal["multimodal-ai", "scene-telemetry-engine"]
    analyzedAt: str
    captions: list[VideoCaptionCue] | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> VideoAnalysis:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("analysis", "Expected object")
        caps_raw = raw.get("captions")
        caps = (
            [VideoCaptionCue.model_validate(c) for c in caps_raw]
            if isinstance(caps_raw, list)
            else None
        )
        method = (
            "multimodal-ai"
            if raw.get("analysisMethod") == "multimodal-ai"
            else "scene-telemetry-engine"
        )
        return cls(
            overview=str(raw.get("overview") or ""),
            detectedTopics=[str(t) for t in (raw.get("detectedTopics") or [])],
            pacing=str(raw.get("pacing") or ""),
            totalBreakpoints=int(raw.get("totalBreakpoints") or 0),
            sceneChangesDetected=int(raw.get("sceneChangesDetected") or 0),
            analysisMethod=method,
            analyzedAt=str(raw.get("analyzedAt") or ""),
            captions=caps,
        )


@dataclass(slots=True)
class TherapyFaq(BaseSchema):
    id: str
    question: str
    answer: str

    @classmethod
    def model_validate(cls, raw: Any) -> TherapyFaq:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("faq", "Expected object")
        return cls(
            id=_req_str(raw, "id", min_len=1, max_len=80),
            question=_req_str(raw, "question", min_len=1, max_len=500),
            answer=_req_str(raw, "answer", min_len=1, max_len=3000),
        )


@dataclass(slots=True)
class VideoRecord(BaseSchema):
    id: str
    title: str
    category: str
    fileName: str
    mimeType: str
    fileSize: int
    duration: float
    width: int
    height: int
    storedFileName: str
    createdAt: str
    updatedAt: str
    analysis: VideoAnalysis
    description: str = ""
    subscriptionType: SubscriptionTier | None = None
    targetAge: str | None = None
    therapyGoal: str | None = None
    faqs: list[TherapyFaq] | None = None
    posterDataUrl: str | None = None
    status: Literal["ready", "analyzing", "error"] = "ready"
    published: bool = False
    scheduledPublishAt: str | None = None
    chapters: list[Chapter] = field(default_factory=list)
    sceneSamples: list[SceneSample] = field(default_factory=list)

    @classmethod
    def model_validate(cls, raw: Any) -> VideoRecord:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("video", "Expected object")
        sub_type = raw.get("subscriptionType")
        tier: SubscriptionTier | None = (
            sub_type if sub_type in SUBSCRIPTION_TIERS else None  # type: ignore[assignment]
        )
        raw_status = raw.get("status")
        status: Literal["ready", "analyzing", "error"] = (
            raw_status if raw_status in ("analyzing", "error") else "ready"  # type: ignore[assignment]
        )
        faqs_raw = raw.get("faqs")
        faqs = [TherapyFaq.model_validate(f) for f in faqs_raw] if isinstance(faqs_raw, list) else None
        chapters = [Chapter.model_validate(c) for c in (raw.get("chapters") or [])]
        samples = [SceneSample.model_validate(s) for s in (raw.get("sceneSamples") or [])]
        return cls(
            id=str(raw["id"]),
            title=str(raw["title"]),
            description=str(raw.get("description") or ""),
            category=str(raw["category"]),
            subscriptionType=tier,
            targetAge=raw.get("targetAge"),
            therapyGoal=raw.get("therapyGoal"),
            faqs=faqs,
            fileName=str(raw["fileName"]),
            mimeType=str(raw["mimeType"]),
            fileSize=int(raw["fileSize"]),
            duration=float(raw["duration"]),
            width=int(raw["width"]),
            height=int(raw["height"]),
            storedFileName=str(raw["storedFileName"]),
            posterDataUrl=raw.get("posterDataUrl"),
            status=status,
            published=bool(raw.get("published")),
            scheduledPublishAt=raw.get("scheduledPublishAt"),
            createdAt=str(raw["createdAt"]),
            updatedAt=str(raw["updatedAt"]),
            analysis=VideoAnalysis.model_validate(raw["analysis"]),
            chapters=chapters,
            sceneSamples=samples,
        )


@dataclass(slots=True)
class SubscriptionPlanMeta(BaseSchema):
    id: SubscriptionTier
    tierLabel: str
    title: str
    description: str
    monthlyPrice: float
    annualPrice: float
    ctaLabel: str
    benefits: list[str]
    popular: bool | None = None
    maxTherapies: int | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> SubscriptionPlanMeta:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("plan", "Expected object")
        plan_id = raw.get("id")
        if plan_id not in SUBSCRIPTION_TIERS:
            raise _err("id", "Invalid subscription tier")
        raw_max = raw.get("maxTherapies")
        return cls(
            id=plan_id,  # type: ignore[arg-type]
            tierLabel=str(raw["tierLabel"]),
            title=str(raw["title"]),
            description=str(raw["description"]),
            monthlyPrice=float(raw["monthlyPrice"]),
            annualPrice=float(raw["annualPrice"]),
            popular=raw.get("popular"),
            ctaLabel=str(raw["ctaLabel"]),
            benefits=[str(b) for b in (raw.get("benefits") or [])],
            maxTherapies=None if raw_max is None else int(raw_max),
        )


SUBSCRIPTION_PLANS: list[SubscriptionPlanMeta] = [
    SubscriptionPlanMeta(
        id="basic",
        tierLabel="Tier 01 · Starter",
        title="Basic",
        description="Essential guided therapy videos and structured playback for families getting started at home.",
        monthlyPrice=19,
        annualPrice=15,
        ctaLabel="Enroll in Basic",
        benefits=[
            "Access to foundational therapy video library",
            "Guided captions & accessible playback controls",
            "Standard AI Support text chat assistance",
            "Single learner profile with session history",
        ],
        maxTherapies=4,
    ),
    SubscriptionPlanMeta(
        id="intermediate",
        tierLabel="Tier 02 · Popular",
        title="Intermediate",
        description="Interactive video practice, voice-enabled AI coaching, and live session progress feedback.",
        monthlyPrice=39,
        annualPrice=31,
        popular=True,
        ctaLabel="Enroll in Intermediate",
        benefits=[
            "Full library of structured therapy modules",
            "AI Support with Voice & image-based Q&A",
            "Live webcam practice with automated alignment feedback",
            "Real-time camera framing & lighting checks",
            "Weekly progress summary for caregivers",
        ],
        maxTherapies=None,
    ),
    SubscriptionPlanMeta(
        id="advance",
        tierLabel="Tier 03 · Clinical",
        title="Advance",
        description="Deep skill comparison, unlimited practice uploads, and personalized therapy pacing insights.",
        monthlyPrice=69,
        annualPrice=55,
        ctaLabel="Enroll in Advance",
        benefits=[
            "Unlimited practice video submissions & scoring",
            "Priority multimodal AI Support for photos & clips",
            "Detailed session-by-chapter accuracy breakdowns",
            "Up to 3 learner profiles under one family account",
            "Therapist review notes & milestone tracking",
        ],
        maxTherapies=None,
    ),
    SubscriptionPlanMeta(
        id="ultra",
        tierLabel="Tier 04 · All-Access",
        title="Ultra",
        description="Complete clinical-grade suite with dedicated therapist collaboration and priority support.",
        monthlyPrice=119,
        annualPrice=95,
        ctaLabel="Enroll in Ultra",
        benefits=[
            "Everything in Advance with unlimited learner profiles",
            "1-on-1 monthly clinician review & custom step plans",
            "Custom therapy playlists tailored to child goals",
            "Downloadable progress reports for schools & specialists",
            "24/7 priority AI & specialist care concierge",
        ],
        maxTherapies=None,
    ),
]


@dataclass(slots=True)
class PlatformUser(BaseSchema):
    id: str
    name: str
    email: str
    role: str
    childName: str
    childAge: str
    joinedAt: str
    avatarUrl: str | None = None
    subscriptionPlan: SubscriptionTier = "basic"
    status: Literal["active", "suspended"] = "active"
    sessionsCompleted: int = 0

    @classmethod
    def model_validate(cls, raw: Any) -> PlatformUser:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("user", "Expected object")
        plan = raw.get("subscriptionPlan")
        status: Literal["active", "suspended"] = (
            "suspended" if raw.get("status") == "suspended" else "active"
        )
        return cls(
            id=str(raw["id"]),
            name=str(raw["name"]),
            email=str(raw["email"]),
            avatarUrl=raw.get("avatarUrl"),
            role=str(raw["role"]),
            childName=str(raw["childName"]),
            childAge=str(raw["childAge"]),
            subscriptionPlan=plan if plan in SUBSCRIPTION_TIERS else "basic",  # type: ignore[arg-type]
            status=status,
            sessionsCompleted=int(raw.get("sessionsCompleted") or 0),
            joinedAt=str(raw["joinedAt"]),
        )


@dataclass(slots=True)
class ChapterRating(BaseSchema):
    chapterId: str
    chapterIndex: int
    chapterTitle: str
    startTime: float
    endTime: float
    rating: RatingTier
    matchScore: float
    feedback: str

    @classmethod
    def model_validate(cls, raw: Any) -> ChapterRating:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("chapterRating", "Expected object")
        rating = raw.get("rating")
        return cls(
            chapterId=str(raw["chapterId"]),
            chapterIndex=int(raw["chapterIndex"]),
            chapterTitle=str(raw["chapterTitle"]),
            startTime=float(raw["startTime"]),
            endTime=float(raw["endTime"]),
            rating=rating if rating in RATING_TIERS else "average",  # type: ignore[arg-type]
            matchScore=float(raw["matchScore"]),
            feedback=str(raw.get("feedback") or ""),
        )


@dataclass(slots=True)
class PracticeSubmission(BaseSchema):
    id: str
    videoId: str
    videoTitle: str
    learnerName: str
    fileName: str
    mimeType: str
    fileSize: int
    duration: float
    storedFileName: str
    overallRating: RatingTier
    overallScore: float
    createdAt: str
    updatedAt: str
    notes: str = ""
    posterDataUrl: str | None = None
    chapterRatings: list[ChapterRating] = field(default_factory=list)
    reviewedByAdmin: bool = False
    adminNote: str | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> PracticeSubmission:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("submission", "Expected object")
        rating = raw.get("overallRating")
        return cls(
            id=str(raw["id"]),
            videoId=str(raw["videoId"]),
            videoTitle=str(raw["videoTitle"]),
            learnerName=str(raw["learnerName"]),
            notes=str(raw.get("notes") or ""),
            fileName=str(raw["fileName"]),
            mimeType=str(raw["mimeType"]),
            fileSize=int(raw["fileSize"]),
            duration=float(raw["duration"]),
            storedFileName=str(raw["storedFileName"]),
            posterDataUrl=raw.get("posterDataUrl"),
            overallRating=rating if rating in RATING_TIERS else "average",  # type: ignore[arg-type]
            overallScore=float(raw["overallScore"]),
            chapterRatings=[
                ChapterRating.model_validate(cr) for cr in (raw.get("chapterRatings") or [])
            ],
            reviewedByAdmin=bool(raw.get("reviewedByAdmin")),
            adminNote=raw.get("adminNote"),
            createdAt=str(raw["createdAt"]),
            updatedAt=str(raw["updatedAt"]),
        )


@dataclass(slots=True)
class SupportCitation(BaseSchema):
    timestamp: float
    label: str
    chapterId: str


@dataclass(slots=True)
class PracticeMismatchItem(BaseSchema):
    id: str
    timestamp: float
    chapterIndex: int
    chapterTitle: str
    alignmentScore: float
    issue: str
    suggestion: str
    webcamSnapshot: str
    breakpointId: str | None = None
    breakpointLabel: str | None = None
    visualMatchScore: float | None = None
    ragSimilarityScore: float | None = None
    videoMovement: float | None = None
    webcamMovement: float | None = None
    matchedElements: list[str] | None = None
    missingElements: list[str] | None = None
    improvementPoints: list[str] | None = None
    videoSnapshot: str | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> PracticeMismatchItem:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("mismatch", "Expected object")
        return cls(
            id=_req_str(raw, "id", min_len=1),
            breakpointId=_opt_str(raw, "breakpointId", max_len=80),
            breakpointLabel=_opt_str(raw, "breakpointLabel", max_len=160),
            timestamp=_req_float(raw, "timestamp", ge=0),
            chapterIndex=_req_int(raw, "chapterIndex", ge=1),
            chapterTitle=_req_str(raw, "chapterTitle"),
            alignmentScore=_req_float(raw, "alignmentScore", ge=0, le=100),
            visualMatchScore=_opt_float(raw, "visualMatchScore", ge=0, le=100),
            ragSimilarityScore=_opt_float(raw, "ragSimilarityScore", ge=0, le=100),
            videoMovement=_opt_float(raw, "videoMovement", ge=0, le=100),
            webcamMovement=_opt_float(raw, "webcamMovement", ge=0, le=100),
            matchedElements=(
                [str(e)[:120] for e in _req_list(raw, "matchedElements", max_len=10)]
                if raw.get("matchedElements") is not None
                else None
            ),
            missingElements=(
                [str(e)[:120] for e in _req_list(raw, "missingElements", max_len=10)]
                if raw.get("missingElements") is not None
                else None
            ),
            issue=_req_str(raw, "issue"),
            suggestion=_req_str(raw, "suggestion"),
            improvementPoints=(
                [str(p)[:500] for p in _req_list(raw, "improvementPoints", max_len=6)]
                if raw.get("improvementPoints") is not None
                else None
            ),
            webcamSnapshot=_req_str(raw, "webcamSnapshot"),
            videoSnapshot=_opt_str(raw, "videoSnapshot"),
        )


@dataclass(slots=True)
class LivePracticeAnalysis(BaseSchema):
    sessionId: str
    videoId: str
    videoTitle: str
    completedAt: str
    sampleCount: int
    overallScore: float
    overallRating: RatingTier
    summary: str
    improvementPoints: list[str] | None = None
    mismatches: list[PracticeMismatchItem] = field(default_factory=list)

    @classmethod
    def model_validate(cls, raw: Any) -> LivePracticeAnalysis:
        if isinstance(raw, cls):
            return raw
        if not isinstance(raw, dict):
            raise _err("analysis", "Expected object")
        vid = _req_str(raw, "videoId")
        if not parse_safe_id(vid):
            raise _err("videoId", "Invalid resource identifier")
        rating = raw.get("overallRating")
        if rating not in RATING_TIERS:
            raise _err("overallRating", "Invalid rating tier")
        mismatches_raw = _req_list(raw, "mismatches", max_len=10)
        return cls(
            sessionId=_req_str(raw, "sessionId", min_len=1, max_len=80),
            videoId=vid,
            videoTitle=_req_str(raw, "videoTitle", min_len=1, max_len=200),
            completedAt=_req_str(raw, "completedAt", min_len=1),
            sampleCount=_req_int(raw, "sampleCount", ge=0),
            overallScore=_req_float(raw, "overallScore", ge=0, le=100),
            overallRating=rating,  # type: ignore[arg-type]
            summary=_opt_str(raw, "summary", max_len=2500) or "",
            improvementPoints=(
                [str(p)[:500] for p in _req_list(raw, "improvementPoints", max_len=8)]
                if raw.get("improvementPoints") is not None
                else None
            ),
            mismatches=[PracticeMismatchItem.model_validate(m) for m in mismatches_raw],
        )


# --- Request Validation Models ---


@dataclass(slots=True)
class UploadUrlRequest(BaseSchema):
    fileName: str
    contentType: str | None
    fileSize: float

    @classmethod
    def model_validate(cls, raw: Any) -> UploadUrlRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        return cls(
            fileName=_req_str(raw, "fileName", strip=True, min_len=1, max_len=260),
            contentType=_opt_str(raw, "contentType", strip=True, max_len=120),
            fileSize=_req_float(raw, "fileSize", gt=0),
        )


@dataclass(slots=True)
class CloudVideoMetadataRequest(BaseSchema):
    id: str
    storedFileName: str
    fileName: str
    fileSize: float
    mimeType: str | None = None
    title: str | None = None
    description: str | None = None
    category: str | None = None
    subscriptionType: str | None = None
    targetAge: str | None = None
    therapyGoal: str | None = None
    duration: float | None = None
    width: float | None = None
    height: float | None = None
    published: bool | None = None
    posterDataUrl: str | None = None
    sceneSamples: list[SceneSample] | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> CloudVideoMetadataRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        samples_raw = raw.get("sceneSamples")
        samples = (
            [SceneSample.model_validate(s) for s in _req_list(raw, "sceneSamples")]
            if samples_raw is not None
            else None
        )
        return cls(
            id=_req_str(raw, "id", strip=True, min_len=1),
            storedFileName=_req_str(raw, "storedFileName", strip=True, min_len=1, max_len=260),
            fileName=_req_str(raw, "fileName", strip=True, min_len=1, max_len=260),
            mimeType=_opt_str(raw, "mimeType", strip=True, max_len=120),
            fileSize=_req_float(raw, "fileSize", gt=0),
            title=_opt_str(raw, "title", strip=True),
            description=_opt_str(raw, "description", strip=True),
            category=_opt_str(raw, "category", strip=True),
            subscriptionType=_opt_str(raw, "subscriptionType", strip=True),
            targetAge=_opt_str(raw, "targetAge", strip=True),
            therapyGoal=_opt_str(raw, "therapyGoal", strip=True),
            duration=_opt_float(raw, "duration"),
            width=_opt_float(raw, "width"),
            height=_opt_float(raw, "height"),
            published=_opt_bool(raw, "published"),
            posterDataUrl=_opt_str(raw, "posterDataUrl", strip=True),
            sceneSamples=samples,
        )


@dataclass(slots=True)
class VideoPatchRequest(BaseSchema):
    title: str | None = None
    description: str | None = None
    category: str | None = None
    subscriptionType: SubscriptionTier | None = None
    targetAge: str | None = None
    therapyGoal: str | None = None
    faqs: list[TherapyFaq] | None = None
    published: bool | None = None
    scheduledPublishAt: str | None = None
    chapters: list[Chapter] | None = None
    action: Literal["reanalyze"] | None = None
    model_fields_set: frozenset[str] = field(default_factory=frozenset, repr=False)

    @classmethod
    def model_validate(cls, raw: Any) -> VideoPatchRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        sub = raw.get("subscriptionType")
        if sub is not None and sub not in SUBSCRIPTION_TIERS:
            raise _err("subscriptionType", "Invalid subscription tier")
        action = raw.get("action")
        if action is not None and action != "reanalyze":
            raise _err("action", "Unsupported action")
        faqs = (
            [TherapyFaq.model_validate(f) for f in _req_list(raw, "faqs", max_len=30)]
            if raw.get("faqs") is not None
            else None
        )
        chapters = (
            [Chapter.model_validate(c) for c in _req_list(raw, "chapters", max_len=30)]
            if raw.get("chapters") is not None
            else None
        )
        return cls(
            title=_opt_str(raw, "title", min_len=1, max_len=200),
            description=_opt_str(raw, "description", max_len=3000),
            category=_opt_str(raw, "category", max_len=120),
            subscriptionType=sub,  # type: ignore[arg-type]
            targetAge=_opt_str(raw, "targetAge", max_len=80),
            therapyGoal=_opt_str(raw, "therapyGoal", max_len=400),
            faqs=faqs,
            published=_opt_bool(raw, "published"),
            scheduledPublishAt=_opt_str(raw, "scheduledPublishAt"),
            chapters=chapters,
            action=action,  # type: ignore[arg-type]
            model_fields_set=frozenset(raw.keys()),
        )


@dataclass(slots=True)
class PlanPatchRequest(BaseSchema):
    id: SubscriptionTier
    tierLabel: str | None = None
    title: str | None = None
    description: str | None = None
    monthlyPrice: float | None = None
    annualPrice: float | None = None
    popular: bool | None = None
    ctaLabel: str | None = None
    benefits: list[str] | None = None
    maxTherapies: int | None = None
    model_fields_set: frozenset[str] = field(default_factory=frozenset, repr=False)

    @classmethod
    def model_validate(cls, raw: Any) -> PlanPatchRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        plan_id = raw.get("id")
        if plan_id not in SUBSCRIPTION_TIERS:
            raise _err("id", "Invalid subscription tier")
        benefits = None
        if raw.get("benefits") is not None:
            raw_b = _req_list(raw, "benefits", min_len=1, max_len=12)
            benefits = []
            for idx, item in enumerate(raw_b):
                if not isinstance(item, str) or not item.strip() or len(item.strip()) > 200:
                    raise _err(f"benefits.{idx}", "Invalid benefit text")
                benefits.append(item.strip())
        return cls(
            id=plan_id,  # type: ignore[arg-type]
            tierLabel=_opt_str(raw, "tierLabel", strip=True, min_len=1, max_len=80),
            title=_opt_str(raw, "title", strip=True, min_len=1, max_len=80),
            description=_opt_str(raw, "description", strip=True, min_len=1, max_len=400),
            monthlyPrice=_opt_float(raw, "monthlyPrice", ge=0, le=99999),
            annualPrice=_opt_float(raw, "annualPrice", ge=0, le=99999),
            popular=_opt_bool(raw, "popular"),
            ctaLabel=_opt_str(raw, "ctaLabel", strip=True, min_len=1, max_len=80),
            benefits=benefits,
            maxTherapies=_opt_int(raw, "maxTherapies", ge=1, le=999),
            model_fields_set=frozenset(raw.keys()),
        )


@dataclass(slots=True)
class CreateUserRequest(BaseSchema):
    name: str
    email: str
    avatarUrl: str | None = None
    role: str | None = None
    childName: str | None = None
    childAge: str | None = None
    subscriptionPlan: SubscriptionTier | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> CreateUserRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        name = _req_str(raw, "name", strip=True, min_len=1, max_len=120)
        email = _req_str(raw, "email", strip=True, min_len=3, max_len=200)
        if not EMAIL_RE.fullmatch(email):
            raise _err("email", "Invalid email address")
        sub = raw.get("subscriptionPlan")
        if sub is not None and sub not in SUBSCRIPTION_TIERS:
            raise _err("subscriptionPlan", "Invalid subscription tier")
        return cls(
            name=name,
            email=email,
            avatarUrl=_opt_str(raw, "avatarUrl", max_len=1_500_000),
            role=_opt_str(raw, "role", strip=True, max_len=120),
            childName=_opt_str(raw, "childName", strip=True, max_len=120),
            childAge=_opt_str(raw, "childAge", strip=True, max_len=60),
            subscriptionPlan=sub,  # type: ignore[arg-type]
        )


@dataclass(slots=True)
class UpdateUserRequest(BaseSchema):
    name: str | None = None
    email: str | None = None
    role: str | None = None
    childName: str | None = None
    childAge: str | None = None
    subscriptionPlan: SubscriptionTier | None = None
    status: Literal["active", "suspended"] | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> UpdateUserRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        name = _opt_str(raw, "name", strip=True, min_len=1, max_len=120)
        email = _opt_str(raw, "email", strip=True, max_len=200)
        if email is not None and not EMAIL_RE.fullmatch(email):
            raise _err("email", "Invalid email address")
        sub = raw.get("subscriptionPlan")
        if sub is not None and sub not in SUBSCRIPTION_TIERS:
            raise _err("subscriptionPlan", "Invalid subscription tier")
        st = raw.get("status")
        if st is not None and st not in ("active", "suspended"):
            raise _err("status", "Invalid user status")
        return cls(
            name=name,
            email=email,
            role=_opt_str(raw, "role", strip=True, max_len=120),
            childName=_opt_str(raw, "childName", strip=True, max_len=120),
            childAge=_opt_str(raw, "childAge", strip=True, max_len=60),
            subscriptionPlan=sub,  # type: ignore[arg-type]
            status=st,  # type: ignore[arg-type]
        )


@dataclass(slots=True)
class ChapterRatingOverride(BaseSchema):
    chapterId: str
    rating: RatingTier
    feedback: str | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> ChapterRatingOverride:
        if not isinstance(raw, dict):
            raise _err("chapterRating", "Expected object")
        rating = raw.get("rating")
        if rating not in RATING_TIERS:
            raise _err("rating", "Invalid rating tier")
        return cls(
            chapterId=_req_str(raw, "chapterId", min_len=1),
            rating=rating,  # type: ignore[arg-type]
            feedback=_opt_str(raw, "feedback", max_len=500),
        )


@dataclass(slots=True)
class PracticePatchRequest(BaseSchema):
    adminNote: str | None = None
    chapterRatings: list[ChapterRatingOverride] | None = None
    model_fields_set: frozenset[str] = field(default_factory=frozenset, repr=False)

    @classmethod
    def model_validate(cls, raw: Any) -> PracticePatchRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        overrides = (
            [
                ChapterRatingOverride.model_validate(item)
                for item in _req_list(raw, "chapterRatings")
            ]
            if raw.get("chapterRatings") is not None
            else None
        )
        return cls(
            adminNote=_opt_str(raw, "adminNote", max_len=500),
            chapterRatings=overrides,
            model_fields_set=frozenset(raw.keys()),
        )


@dataclass(slots=True)
class ChatHistoryMessage(BaseSchema):
    role: Literal["user", "assistant"]
    content: str

    @classmethod
    def model_validate(cls, raw: Any) -> ChatHistoryMessage:
        if not isinstance(raw, dict):
            raise _err("history", "Expected object")
        role = raw.get("role")
        if role not in ("user", "assistant"):
            raise _err("role", "Invalid role")
        return cls(
            role=role,  # type: ignore[arg-type]
            content=_req_str(raw, "content", max_len=4000),
        )


@dataclass(slots=True)
class SupportPracticeCheckpoint(BaseSchema):
    timestamp: float
    chapterIndex: int
    chapterTitle: str
    alignmentScore: float
    issue: str
    breakpointLabel: str | None = None
    visualMatchScore: float | None = None
    ragSimilarityScore: float | None = None
    videoMovement: float | None = None
    webcamMovement: float | None = None
    matchedElements: list[str] | None = None
    missingElements: list[str] | None = None
    improvementPoints: list[str] | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> SupportPracticeCheckpoint:
        if not isinstance(raw, dict):
            raise _err("checkpoint", "Expected object")
        return cls(
            timestamp=_req_float(raw, "timestamp", ge=0),
            chapterIndex=_req_int(raw, "chapterIndex", ge=1),
            chapterTitle=_req_str(raw, "chapterTitle", max_len=200),
            breakpointLabel=_opt_str(raw, "breakpointLabel", max_len=160),
            alignmentScore=_req_float(raw, "alignmentScore", ge=0, le=100),
            visualMatchScore=_opt_float(raw, "visualMatchScore", ge=0, le=100),
            ragSimilarityScore=_opt_float(raw, "ragSimilarityScore", ge=0, le=100),
            videoMovement=_opt_float(raw, "videoMovement", ge=0, le=100),
            webcamMovement=_opt_float(raw, "webcamMovement", ge=0, le=100),
            matchedElements=(
                [str(e)[:120] for e in _req_list(raw, "matchedElements", max_len=10)]
                if raw.get("matchedElements") is not None
                else None
            ),
            missingElements=(
                [str(e)[:120] for e in _req_list(raw, "missingElements", max_len=10)]
                if raw.get("missingElements") is not None
                else None
            ),
            issue=_req_str(raw, "issue", max_len=1000),
            improvementPoints=(
                [str(p)[:500] for p in _req_list(raw, "improvementPoints", max_len=6)]
                if raw.get("improvementPoints") is not None
                else None
            ),
        )


@dataclass(slots=True)
class SupportPracticeSession(BaseSchema):
    overallScore: float
    overallRating: RatingTier
    summary: str
    improvementPoints: list[str] | None = None
    checkpoints: list[SupportPracticeCheckpoint] = field(default_factory=list)

    @classmethod
    def model_validate(cls, raw: Any) -> SupportPracticeSession:
        if not isinstance(raw, dict):
            raise _err("practiceSession", "Expected object")
        rating = raw.get("overallRating")
        if rating not in RATING_TIERS:
            raise _err("overallRating", "Invalid rating tier")
        cps = _req_list(raw, "checkpoints", max_len=10)
        return cls(
            overallScore=_req_float(raw, "overallScore", ge=0, le=100),
            overallRating=rating,  # type: ignore[arg-type]
            summary=_opt_str(raw, "summary", max_len=2500) or "",
            improvementPoints=(
                [str(p)[:500] for p in _req_list(raw, "improvementPoints", max_len=8)]
                if raw.get("improvementPoints") is not None
                else None
            ),
            checkpoints=[SupportPracticeCheckpoint.model_validate(c) for c in cps],
        )


@dataclass(slots=True)
class SupportRequest(BaseSchema):
    videoId: str
    message: str = ""
    images: list[str] = field(default_factory=list)
    currentTime: float = 0.0
    history: list[ChatHistoryMessage] = field(default_factory=list)
    practiceSession: SupportPracticeSession | None = None

    @classmethod
    def model_validate(cls, raw: Any) -> SupportRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        video_id = _req_str(raw, "videoId")
        if not parse_safe_id(video_id):
            raise _err("videoId", "Invalid resource identifier")
        message = _opt_str(raw, "message", max_len=2000) or ""
        imgs_raw = _req_list(raw, "images", max_len=4) if raw.get("images") is not None else []
        images = [str(img)[:4_000_000] for img in imgs_raw]
        if not message.strip() and not images:
            raise _err("message", "Provide a message or at least one image")
        curr_time = _opt_float(raw, "currentTime", ge=0)
        hist_raw = _req_list(raw, "history", max_len=20) if raw.get("history") is not None else []
        ps_raw = raw.get("practiceSession")
        return cls(
            videoId=video_id,
            message=message,
            images=images,
            currentTime=0.0 if curr_time is None else curr_time,
            history=[ChatHistoryMessage.model_validate(h) for h in hist_raw],
            practiceSession=(
                SupportPracticeSession.model_validate(ps_raw)
                if ps_raw is not None
                else None
            ),
        )


@dataclass(slots=True)
class PracticeSessionRequest(BaseSchema):
    analysis: LivePracticeAnalysis

    @classmethod
    def model_validate(cls, raw: Any) -> PracticeSessionRequest:
        if not isinstance(raw, dict):
            raise _err("body", "Expected JSON object")
        if "analysis" not in raw:
            raise _err("analysis", "Missing analysis payload")
        return cls(analysis=LivePracticeAnalysis.model_validate(raw["analysis"]))
