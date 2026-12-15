from datetime import datetime, timezone
from sqlalchemy import delete, select
from models import TestCase, TestResult
from .sandbox import run
from .comparator import matches


def evaluate(db, submission, assignment):
    tests = db.scalars(select(TestCase).where(TestCase.assignment_id == assignment.id).order_by(TestCase.id)).all()
    if not tests:
        raise ValueError('No tests configured')
    results = []
    for test in tests:
        status, out, err = run(submission.code, test.input_data, timeout=assignment.time_limit_ms / 1000, memory_mb=assignment.memory_limit_mb)
        if status == 'INTERNAL_ERROR':
            raise RuntimeError('Docker execution failed')
        if status == 'OK':
            status = 'ACCEPTED' if matches(out, test.expected_output) else 'WRONG_ANSWER'
        passed = status == 'ACCEPTED'
        results.append(TestResult(submission_id=submission.id, test_case_id=test.id, passed=passed, actual_output=out.replace('\x00', '\ufffd'), stderr=err.replace('\x00', '\ufffd'), earned_points=test.points if passed else 0, status=status))
    db.execute(delete(TestResult).where(TestResult.submission_id == submission.id))
    db.add_all(results)
    submission.score = sum(r.earned_points for r in results)
    submission.max_score = sum(t.points for t in tests)
    submission.status = 'COMPLETED'
    submission.evaluated_at = datetime.now(timezone.utc)
    db.commit()
    return {'submission_id': submission.id, 'status': submission.status, 'score': submission.score, 'max_score': submission.max_score, 'results': [{'test_case_id': r.test_case_id, 'status': r.status, 'passed': r.passed, 'earned_points': r.earned_points} for r in results]}
