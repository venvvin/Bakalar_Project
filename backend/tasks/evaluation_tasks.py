import logging
from sqlalchemy import select
from database import SessionLocal
from models import Assignment, Submission
from celery_app import celery_app
from services.evaluation.evaluator import evaluate

logger = logging.getLogger(__name__)

@celery_app.task(name="evaluation.run")
def evaluate_task(submission_id: int):
    with SessionLocal() as db:
        submission = db.scalar(select(Submission).where(Submission.id == submission_id).with_for_update())
        if submission is None or submission.status != "PENDING" or submission.language != "python":
            return
        submission.status = "RUNNING"
        db.commit()
        try:
            assignment = db.get(Assignment, submission.assignment_id)
            if assignment is None:
                raise ValueError("Assignment not found")
            evaluate(db, submission, assignment)
        except Exception:
            logger.exception("Evaluation failed for submission %s", submission_id)
            db.rollback()
            submission = db.get(Submission, submission_id)
            if submission is not None:
                submission.status = "FAILED"
                db.commit()
            raise
