import logging
from sqlalchemy import update
from models import Submission
from tasks.evaluation_tasks import evaluate_task

logger = logging.getLogger(__name__)

def enqueue(db, submission):
    try:
        evaluate_task.delay(submission.id)
    except Exception:
        logger.exception("Could not enqueue submission %s", submission.id)
        db.execute(update(Submission).where(Submission.id == submission.id, Submission.status == "PENDING").values(status="FAILED"))
        db.commit()
    db.refresh(submission)
    return submission
