from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="user", nullable=False)  # user | admin
    phone = Column(String(40), default="", nullable=False)
    campus_zone = Column(String(120), default="Main Campus", nullable=False)
    bio = Column(Text, default="", nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    reports = relationship("ItemReport", back_populates="owner", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")


class ItemReport(Base):
    __tablename__ = "item_reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    report_type = Column(String(10), nullable=False, index=True)  # lost | found
    item_name = Column(String(160), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(60), nullable=False, index=True)
    event_date = Column(String(20), nullable=False)
    event_time = Column(String(20), nullable=False)
    location_name = Column(String(160), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    distinguishing_features = Column(Text, default="", nullable=False)
    private_verification_clue = Column(Text, default="", nullable=False)
    image_path = Column(String(255), default="", nullable=False)
    image_signature = Column(Text, default="{}", nullable=False)
    status = Column(String(30), default="open", nullable=False, index=True)
    workflow_stage = Column(Integer, default=1, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner = relationship("User", back_populates="reports")


class MatchRecord(Base):
    __tablename__ = "matches"

    id = Column(Integer, primary_key=True, index=True)
    lost_item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=False, index=True)
    found_item_id = Column(Integer, ForeignKey("item_reports.id"), nullable=False, index=True)
    visual_score = Column(Float, nullable=False)
    semantic_score = Column(Float, nullable=False)
    location_score = Column(Float, nullable=False)
    time_score = Column(Float, nullable=False)
    overall_confidence = Column(Float, nullable=False, index=True)
    analysis_mode = Column(String(40), default="deterministic_fallback", nullable=False)
    reasons_json = Column(Text, default="[]", nullable=False)
    status = Column(String(30), default="potential", nullable=False, index=True)
    workflow_stage = Column(Integer, default=7, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    lost_item = relationship("ItemReport", foreign_keys=[lost_item_id])
    found_item = relationship("ItemReport", foreign_keys=[found_item_id])


class VerificationSession(Base):
    __tablename__ = "verification_sessions"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=False, index=True)
    claimant_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    status = Column(String(30), default="in_progress", nullable=False)
    questions_json = Column(Text, default="[]", nullable=False)
    claimant_answers_json = Column(Text, default="{}", nullable=False)
    ai_assessment_score = Column(Float, default=0.0, nullable=False)
    ai_assessment_summary = Column(Text, default="", nullable=False)
    reviewer_notes = Column(Text, default="", nullable=False)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    recovery_code = Column(String(32), default="", nullable=False)
    recovery_location = Column(String(160), default="Central Security Desk - Building A", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    match = relationship("MatchRecord", foreign_keys=[match_id])
    claimant = relationship("User", foreign_keys=[claimant_user_id])


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=True)
    title = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    category = Column(String(40), default="match", nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="notifications")


class WorkflowEvent(Base):
    __tablename__ = "workflow_events"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=False, index=True)
    stage_number = Column(Integer, nullable=False)
    stage_name = Column(String(80), nullable=False)
    actor = Column(String(80), nullable=False)
    details = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    metadata_json = Column(Text, default="{}", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class EvalRun(Base):
    __tablename__ = "eval_runs"

    id = Column(Integer, primary_key=True, index=True)
    run_name = Column(String(120), nullable=False)
    threshold = Column(Float, default=60.0, nullable=False)
    total_cases = Column(Integer, nullable=False)
    tp = Column(Integer, nullable=False)
    fp = Column(Integer, nullable=False)
    tn = Column(Integer, nullable=False)
    fn = Column(Integer, nullable=False)
    precision = Column(Float, nullable=False)
    recall = Column(Float, nullable=False)
    f1_score = Column(Float, nullable=False)
    analysis_mode = Column(String(40), default="deterministic_fallback", nullable=False)
    results_json = Column(Text, default="[]", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
