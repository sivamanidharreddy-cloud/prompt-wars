from typing import Dict, List
from sqlalchemy.orm import Session

from ..models import MatchRecord, WorkflowEvent
from ..schemas import WorkflowStageInfo

WORKFLOW_STAGES: List[tuple[int, str]] = [
    (1, "LOST REPORT"),
    (2, "FOUND REPORT"),
    (3, "AI IMAGE ANALYSIS"),
    (4, "SEMANTIC DESCRIPTION ANALYSIS"),
    (5, "LOCATION AND TIME COMPARISON"),
    (6, "MATCH CONFIDENCE CALCULATION"),
    (7, "POTENTIAL MATCH IDENTIFIED"),
    (8, "USER NOTIFICATION"),
    (9, "DETECTIVE AI VERIFICATION"),
    (10, "REVIEW AND CONFIRMATION"),
    (11, "SAFE ITEM RECOVERY"),
    (12, "MARK AS RECOVERED"),
]


def record_workflow_event(
    db: Session,
    match_id: int,
    stage_number: int,
    actor: str,
    details: str,
) -> WorkflowEvent:
    stage_name = dict(WORKFLOW_STAGES).get(stage_number, f"STAGE {stage_number}")
    event = WorkflowEvent(
        match_id=match_id,
        stage_number=stage_number,
        stage_name=stage_name,
        actor=actor,
        details=details,
    )
    db.add(event)
    return event


def build_workflow_timeline(db: Session, match: MatchRecord) -> List[WorkflowStageInfo]:
    events = (
        db.query(WorkflowEvent)
        .filter(WorkflowEvent.match_id == match.id)
        .order_by(WorkflowEvent.stage_number.asc(), WorkflowEvent.created_at.asc())
        .all()
    )
    by_stage: Dict[int, WorkflowEvent] = {}
    for ev in events:
        by_stage[ev.stage_number] = ev

    timeline: List[WorkflowStageInfo] = []
    for num, name in WORKFLOW_STAGES:
        ev = by_stage.get(num)
        if num < match.workflow_stage or (match.workflow_stage == 12 and num == 12):
            state = "completed"
        elif num == match.workflow_stage:
            state = "current"
        else:
            state = "pending"

        timeline.append(
            WorkflowStageInfo(
                stage_number=num,
                stage_name=name,
                status=state,
                actor=ev.actor if ev else "",
                details=ev.details if ev else "",
                timestamp=ev.created_at if ev else None,
            )
        )
    return timeline
