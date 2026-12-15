from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from auth_dependencies import require_teacher
from database import get_db
from models import Assignment, Course, Submission, User
from services.evaluation.queue import enqueue

router = APIRouter(prefix='/api/evaluation', tags=['evaluation'])

@router.post('/{submission_id}', status_code=202)
def evaluate_submission(submission_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    row = db.execute(select(Submission, Assignment).join(Assignment, Assignment.id == Submission.assignment_id).join(Course, Course.id == Assignment.course_id).where(Submission.id == submission_id, Course.teacher_id == teacher.id).with_for_update(of=Submission)).first()
    if row is None:
        raise HTTPException(404, 'Submission not found')
    submission, assignment = row
    if submission.language != 'python':
        raise HTTPException(422, 'Only Python is supported at this stage')
    if submission.status == "RUNNING":
        raise HTTPException(409, "Evaluation already running")
    submission.status = "PENDING"
    submission.score = None
    submission.max_score = None
    submission.evaluated_at = None
    db.commit()
    enqueue(db, submission)
    if submission.status == "FAILED":
        raise HTTPException(503, "Could not queue evaluation or evaluation failed")
    return {"submission_id": submission.id, "status": submission.status}

from auth_dependencies import current_user
from models import CourseEnrollment, TestCase, TestResult, UserRole

@router.get('/{submission_id}')
def evaluation_results(submission_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.execute(select(Submission, Assignment, Course).join(Assignment, Assignment.id == Submission.assignment_id).join(Course, Course.id == Assignment.course_id).where(Submission.id == submission_id)).first()
    if row is None:
        raise HTTPException(404, 'Submission not found')
    s, a, c = row
    teacher = user.role == UserRole.TEACHER and c.teacher_id == user.id
    student = user.role == UserRole.STUDENT and s.student_id == user.id and db.scalar(select(CourseEnrollment.id).where(CourseEnrollment.course_id == c.id, CourseEnrollment.student_id == user.id)) is not None
    if not (teacher or student):
        raise HTTPException(404, 'Submission not found')
    results = []
    if s.status == 'COMPLETED':
        rows = db.execute(select(TestResult, TestCase).join(TestCase, TestCase.id == TestResult.test_case_id).where(TestResult.submission_id == s.id).order_by(TestResult.id)).all()
        for r, t in rows:
            item = dict(id=r.id, hidden=t.is_hidden, passed=r.passed, status=r.status, earned_points=r.earned_points, max_points=t.points)
            if teacher or not t.is_hidden:
                item.update(input_data=t.input_data, expected_output=t.expected_output, actual_output=r.actual_output, stderr=r.stderr)
            results.append(item)
    return dict(status=s.status, score=s.score, max_score=s.max_score, results=results)
