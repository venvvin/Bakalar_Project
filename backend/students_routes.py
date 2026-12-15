from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from auth_dependencies import require_teacher
from database import get_db
from models import User, UserRole, Course, CourseEnrollment, Assignment, Submission, TestResult, CourseInvitation, InvitationStatus

router = APIRouter(prefix='/api/students', tags=['students'])


def overview(db, teacher, course_id=None, student_id=None):
    courses = db.scalars(select(Course).where(Course.teacher_id == teacher.id).order_by(Course.name)).all()
    ids = [c.id for c in courses]
    if course_id is not None:
        if course_id not in ids:
            raise HTTPException(404, 'Kurz neexistuje.')
        ids = [course_id]
    enrollments = db.execute(select(CourseEnrollment, User).join(User, User.id == CourseEnrollment.student_id).where(CourseEnrollment.course_id.in_(ids), User.role == UserRole.STUDENT)).all()
    memberships = {(e.student_id, e.course_id) for e, u in enrollments}
    students = {u.id: {'id': u.id, 'full_name': u.full_name, 'email': u.email, 'courses': [], 'assignments': []} for e,u in enrollments}
    if student_id is not None and student_id not in students:
        raise HTTPException(404, 'Študent neexistuje v tomto kurze.')
    names = {c.id: c.name for c in courses}
    assignments = db.scalars(select(Assignment).where(Assignment.course_id.in_(ids)).order_by(Assignment.id)).all()
    by_course = {i: [] for i in ids}
    for a in assignments:
        by_course[a.course_id].append(a)
    submissions = db.scalars(select(Submission).join(Assignment, Assignment.id == Submission.assignment_id).where(Assignment.course_id.in_(ids), Submission.student_id.in_(students.keys())).order_by(Submission.submitted_at.desc(), Submission.id.desc())).all()
    attempts = {}
    for s in submissions:
        attempts.setdefault((s.student_id,s.assignment_id), []).append(s)
    latest_ids = [v[0].id for v in attempts.values()]
    counts = {}
    for sid, passed, count in db.execute(select(TestResult.submission_id, TestResult.passed, func.count()).where(TestResult.submission_id.in_(latest_ids)).group_by(TestResult.submission_id, TestResult.passed)):
        counts.setdefault(sid, {})[passed] = count
    for sid,cid in sorted(memberships):
        if student_id is not None and sid != student_id:
            continue
        row = students[sid]
        row['courses'].append({'id':cid,'name':names[cid]})
        for a in by_course[cid]:
            history = attempts.get((sid,a.id), [])
            last = history[0] if history else None
            result = counts.get(last.id,{}) if last else {}
            item = {'id':a.id,'title':a.title,'course':names[cid],'attempts':len(history),'score':last.score if last else None,'max_score':last.max_score if last else None,'status':last.status if last else None,'passed':result.get(True,0) if result else None,'failed':result.get(False,0) if result else None,'submitted_at':last.submitted_at if last else None}
            if student_id is not None:
                item['history'] = [{'id':s.id,'code':s.code,'language':s.language,'status':s.status,'score':s.score,'max_score':s.max_score,'submitted_at':s.submitted_at} for s in history]
            row['assignments'].append(item)
    output = []
    for row in students.values():
        if student_id is not None and row['id'] != student_id:
            continue
        items = row['assignments']
        graded = [a for a in items if a['score'] is not None and a['max_score'] is not None and a['max_score'] > 0]
        maximum = sum(a['max_score'] for a in graded)
        score = sum(a['score'] for a in graded)
        row.update(total=len(items), submitted=sum(a['attempts']>0 for a in items), attempts=sum(a['attempts'] for a in items), score=score if graded else None, max_score=maximum if graded else None, success=round(100*score/maximum,1) if maximum else None)
        if student_id is None:
            del row['assignments']
        output.append(row)
    pending = db.scalar(select(func.count()).select_from(CourseInvitation).where(CourseInvitation.course_id.in_(ids), CourseInvitation.status == InvitationStatus.PENDING, CourseInvitation.expires_at > datetime.now(timezone.utc)))
    return {'courses':[{'id':c.id,'name':c.name} for c in courses], 'students':sorted(output,key=lambda r:r['full_name'].casefold()), 'pending':pending}

@router.get('')
def list_students(course_id: int | None = None, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    return overview(db, teacher, course_id)

@router.get('/{student_id}')
def student_detail(student_id: int, course_id: int | None = None, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    return overview(db, teacher, course_id, student_id)['students'][0]
