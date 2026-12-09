from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator


class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    phone: str = Field(default="", max_length=40)
    campus_zone: str = Field(default="Main Campus", max_length=120)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        email = value.strip().lower()
        if "@" not in email or "." not in email.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return email


class UserLogin(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=40)
    campus_zone: Optional[str] = Field(default=None, max_length=120)
    bio: Optional[str] = Field(default=None, max_length=500)


class UserPublic(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    phone: str
    campus_zone: str
    bio: str
    is_demo: bool
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class ItemReportPublic(BaseModel):
    id: int
    user_id: int
    owner_name: str
    report_type: str
    item_name: str
    description: str
    category: str
    event_date: str
    event_time: str
    location_name: str
    latitude: float
    longitude: float
    distinguishing_features: str
    has_private_clue: bool
    image_path: str
    visual_analysis: Optional[Dict[str, Any]] = None
    status: str
    workflow_stage: int
    is_demo: bool
    created_at: datetime
    # Only populated for the author themselves or an admin; omitted for other users
    private_verification_clue: Optional[str] = None


class WorkflowStageInfo(BaseModel):
    stage_number: int
    stage_name: str
    status: str  # completed | current | pending
    actor: str = ""
    details: str = ""
    timestamp: Optional[datetime] = None


class MatchDetail(BaseModel):
    id: int
    lost_item: ItemReportPublic
    found_item: ItemReportPublic
    visual_score: float
    semantic_score: float
    feature_score: float = 0.0
    location_score: float
    time_score: float
    overall_confidence: float
    analysis_mode: str
    reasons: List[str]
    conflicts: List[str] = []
    distance_km: float
    time_gap_hours: float
    status: str
    is_verified_ownership: bool = False
    workflow_stage: int
    is_demo: bool
    created_at: datetime
    workflow_stages: List[WorkflowStageInfo] = []


class VerificationQuestion(BaseModel):
    id: str
    question: str
    hint: str = ""


class VerificationSubmit(BaseModel):
    answers: Dict[str, str] = Field(..., min_length=1)


class VerificationReview(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    reviewer_notes: str = Field(default="", max_length=600)
    recovery_location: str = Field(default="Central Security Desk - Building A", max_length=160)


class VerificationPublic(BaseModel):
    id: int
    match_id: int
    claimant_user_id: int
    claimant_name: str
    status: str
    questions: List[VerificationQuestion]
    claimant_answers: Dict[str, str]
    ai_assessment_score: float
    ai_assessment_summary: str
    reviewer_notes: str
    recovery_code: str
    recovery_location: str
    created_at: datetime
    updated_at: datetime


class NotificationPublic(BaseModel):
    id: int
    match_id: Optional[int]
    title: str
    message: str
    category: str
    is_read: bool
    created_at: datetime


class DetectiveChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    match_id: Optional[int] = None


class DetectiveChatResponse(BaseModel):
    reply: str
    intent: str
    analysis_mode: str
    suggested_actions: List[Dict[str, Any]] = []
    referenced_matches: List[Dict[str, Any]] = []
