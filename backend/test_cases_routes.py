import csv
import io
import json
import yaml
from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font
from schemas import TestExportRequest

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
)
from sqlalchemy import select
from models import TestResult, Submission
from schemas import TestCaseCreate, TestCaseResponse, BulkTestRequest, ManualTestCaseCreate
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from auth_dependencies import require_teacher
from database import get_db
from models import Assignment, Course, TestCase, User, TestGroup
from schemas import TestGroupCreate, TestGroupResponse, TestGroupMove

from schemas import (
    TestCasesImportResponse,
    TestCasesValidationResponse,
)

from services.test_import import (
    parse_test_file,
    MAX_IMPORT_BYTES,
)


router = APIRouter(
    prefix="/api/assignments/{assignment_id}/tests",
    tags=["test-cases"],
)


def require_owned_assignment(
    assignment_id: int,
    teacher: User,
    db: Session,
) -> Assignment:

    assignment = db.get(Assignment, assignment_id)

    if assignment is None:
        raise HTTPException(
            status_code=404,
            detail="Zadanie neexistuje.",
        )

    course = db.get(Course, assignment.course_id)

    if course is None:
        raise HTTPException(
            status_code=404,
            detail="Kurz neexistuje.",
        )

    if course.teacher_id != teacher.id:
        raise HTTPException(
            status_code=403,
            detail="Nemáte prístup k tomuto zadaniu.",
        )

    return assignment


async def read_test_file(file: UploadFile):

    try:
        content = await file.read(MAX_IMPORT_BYTES + 1)

        return parse_test_file(
            file.filename or "",
            content,
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    finally:
        await file.close()


@router.post(
    "/validate",
    response_model=TestCasesValidationResponse,
)
async def validate_tests(
    assignment_id: int,
    file: UploadFile = File(...),
    teacher: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):

    require_owned_assignment(
        assignment_id,
        teacher,
        db,
    )

    parsed = await read_test_file(file)

    return TestCasesValidationResponse(
        valid=True,
        test_count=len(parsed.all_tests()),
        groups=[group.name for group in parsed.groups],
        total_points=sum(
            test.points for test in parsed.all_tests()
        ),
    )


@router.post(
    "/import",
    response_model=TestCasesImportResponse,
    status_code=201,
)
async def import_tests(
    assignment_id: int,
    file: UploadFile = File(...),
    teacher: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):

    require_owned_assignment(
        assignment_id,
        teacher,
        db,
    )

    parsed = await read_test_file(file)

    test_cases = []

    def add_tests(tests, group_id=None):
        for test in tests:
            test_cases.append(TestCase(
                assignment_id=assignment_id,
                group_id=group_id,
                input_data=test.input_data,
                expected_output=test.expected_output,
                points=test.points,
                is_hidden=test.is_hidden,
            ))

    try:
        existing = db.scalars(select(TestGroup).where(
            TestGroup.assignment_id == assignment_id
        ).order_by(TestGroup.id)).all()
        by_name = {}
        for group in existing:
            by_name.setdefault(group.name, group)
        position = max((group.position for group in existing), default=-1) + 1
        add_tests(parsed.tests)
        for item in parsed.groups:
            group = by_name.get(item.name)
            if group is None:
                group = TestGroup(assignment_id=assignment_id, name=item.name,
                                  position=position)
                position += 1
                db.add(group)
                db.flush()
                by_name[item.name] = group
            add_tests(item.tests, group.id)
        db.add_all(test_cases)
        db.commit()

    except SQLAlchemyError as exc:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Testy sa nepodarilo uložiť.",
        ) from exc

    for test_case in test_cases:
        db.refresh(test_case)

    return TestCasesImportResponse(
        imported_count=len(test_cases),
        total_points=sum(
            test.points for test in test_cases
        ),
        tests=test_cases,
    )
def get_owned_test(
    assignment_id: int,
    test_id: int,
    teacher: User,
    db: Session,
) -> TestCase:

    require_owned_assignment(
        assignment_id,
        teacher,
        db,
    )

    test_case = db.get(TestCase, test_id)

    if (
        test_case is None
        or test_case.assignment_id != assignment_id
    ):
        raise HTTPException(
            status_code=404,
            detail="Test neexistuje.",
        )

    return test_case


def ensure_test_can_be_modified(
    test_case: TestCase,
    db: Session,
):

    result_id = db.scalar(
        select(TestResult.id)
        .where(
            TestResult.test_case_id == test_case.id
        )
        .limit(1)
    )

    if result_id is not None:
        raise HTTPException(
            status_code=409,
            detail=(
                "Test už bol použitý pri hodnotení "
                "a nie je možné ho upraviť ani odstrániť."
            ),
        )

    submission_id = db.scalar(
        select(Submission.id)
        .where(
            Submission.assignment_id == test_case.assignment_id,
            Submission.status.in_(["PENDING", "RUNNING"]),
        )
        .limit(1)
    )

    if submission_id is not None:
        raise HTTPException(
            status_code=409,
            detail="Zadanie obsahuje nespracované riešenia.",
        )
@router.patch("/bulk", response_model=list[TestCaseResponse])
def bulk_tests(assignment_id: int, data: BulkTestRequest, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    require_owned_assignment(assignment_id, teacher, db)
    ids = [item.id for item in data.updates] + data.delete_ids
    cases = {i: get_owned_test(assignment_id, i, teacher, db) for i in ids}
    for case in cases.values():
        ensure_test_can_be_modified(case, db)
    for item in data.updates:
        if item.group_id is not None:
            owned_group(assignment_id, item.group_id, teacher, db)
    try:
        for item in data.updates:
            for key, value in item.model_dump(exclude={"id"}).items():
                setattr(cases[item.id], key, value)
        for i in data.delete_ids:
            db.delete(cases[i])
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(500, "Zmeny sa nepodarilo uložiť.") from exc
    return db.scalars(select(TestCase).where(TestCase.assignment_id == assignment_id).order_by(TestCase.id)).all()


@router.delete("/all", status_code=204)
def delete_all_tests(assignment_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    require_owned_assignment(assignment_id, teacher, db)
    cases = db.scalars(select(TestCase).where(TestCase.assignment_id == assignment_id)).all()
    for case in cases:
        ensure_test_can_be_modified(case, db)
    for case in cases:
        db.delete(case)
    db.commit()


@router.put(
    "/{test_id}",
    response_model=TestCaseResponse,
)
def update_test_case(
    assignment_id: int,
    test_id: int,
    data: TestCaseCreate,
    teacher: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):

    test_case = get_owned_test(
        assignment_id,
        test_id,
        teacher,
        db,
    )

    ensure_test_can_be_modified(test_case, db)

    test_case.input_data = data.input_data
    test_case.expected_output = data.expected_output
    test_case.points = data.points
    test_case.is_hidden = data.is_hidden

    db.commit()
    db.refresh(test_case)

    return test_case
@router.delete(
    "/{test_id}",
    status_code=204,
)
def delete_test_case(
    assignment_id: int,
    test_id: int,
    teacher: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):

    test_case = get_owned_test(
        assignment_id,
        test_id,
        teacher,
        db,
    )

    ensure_test_can_be_modified(test_case, db)

    db.delete(test_case)
    db.commit()

@router.get("/groups", response_model=list[TestGroupResponse])
def list_groups(assignment_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    require_owned_assignment(assignment_id, teacher, db)
    return db.scalars(select(TestGroup).where(TestGroup.assignment_id == assignment_id).order_by(TestGroup.position, TestGroup.id)).all()


def owned_group(assignment_id: int, group_id: int, teacher: User, db: Session):
    require_owned_assignment(assignment_id, teacher, db)
    group = db.get(TestGroup, group_id)
    if group is None or group.assignment_id != assignment_id:
        raise HTTPException(404, "Skupina neexistuje.")
    return group


@router.post("/groups", response_model=TestGroupResponse, status_code=201)
def create_group(assignment_id: int, data: TestGroupCreate, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    require_owned_assignment(assignment_id, teacher, db)
    group = TestGroup(assignment_id=assignment_id, **data.model_dump())
    db.add(group)
    db.commit()
    db.refresh(group)
    return group


@router.put("/groups/{group_id}", response_model=TestGroupResponse)
def update_group(assignment_id: int, group_id: int, data: TestGroupCreate, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    group = owned_group(assignment_id, group_id, teacher, db)
    for key, value in data.model_dump().items():
        setattr(group, key, value)
    db.commit()
    db.refresh(group)
    return group


@router.delete("/groups/{group_id}", status_code=204)
def delete_group(assignment_id: int, group_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    group = owned_group(assignment_id, group_id, teacher, db)
    db.delete(group)
    db.commit()


@router.patch("/{test_id}/group", response_model=TestCaseResponse)
def move_test(assignment_id: int, test_id: int, data: TestGroupMove, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    test = get_owned_test(assignment_id, test_id, teacher, db)
    if data.group_id is not None:
        owned_group(assignment_id, data.group_id, teacher, db)
    test.group_id = data.group_id
    db.commit()
    db.refresh(test)
    return test


@router.post("/export")
def export_tests(assignment_id: int, data: TestExportRequest,
                 teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    require_owned_assignment(assignment_id, teacher, db)
    query = select(TestCase).where(TestCase.assignment_id == assignment_id)
    if data.test_ids is not None:
        if not data.test_ids:
            raise HTTPException(422, "Vyberte aspoň jeden test.")
        query = query.where(TestCase.id.in_(data.test_ids))
    cases = db.scalars(query.order_by(TestCase.id)).all()
    if data.test_ids is not None and {t.id for t in cases} != set(data.test_ids):
        raise HTTPException(404, "Niektoré testy neexistujú.")
    if not cases:
        raise HTTPException(422, "Nie sú dostupné žiadne testy.")
    groups = db.scalars(select(TestGroup).where(TestGroup.assignment_id == assignment_id)
                        .order_by(TestGroup.position, TestGroup.id)).all()
    names = {g.id: g.name for g in groups}
    def item(t):
        return dict(input_data=t.input_data, expected_output=t.expected_output,
                    points=t.points, is_hidden=t.is_hidden)
    fmt = data.format
    if fmt in ("yaml", "json"):
        # Import uses group names as keys; reject ambiguous names rather than merge silently.
        used = [g.name.strip() for g in groups if any(t.group_id == g.id for t in cases)]
        if len(used) != len(set(used)) or any(not n for n in used):
            raise HTTPException(422, "Názvy exportovaných skupín musia byť jedinečné a neprázdne.")
        payload = {"tests": [item(t) for t in cases if t.group_id not in names],
                   "groups": [{"name": g.name, "tests": [item(t) for t in cases if t.group_id == g.id]}
                              for g in groups if any(t.group_id == g.id for t in cases)]}
        content = (yaml.safe_dump(payload, allow_unicode=True, sort_keys=False) if fmt == "yaml"
                   else json.dumps(payload, ensure_ascii=False, indent=2)).encode("utf-8")
        media = "application/yaml" if fmt == "yaml" else "application/json"
    else:
        headers = ["Skupina", "STDIN", "STDOUT", "Body", "Skrytý"]
        rows = [[names.get(t.group_id, ""), t.input_data, t.expected_output, t.points, t.is_hidden] for t in cases]
        if fmt == "csv":
            out = io.StringIO(newline="")
            writer = csv.writer(out, delimiter=";")
            writer.writerow(headers)
            # Prevent spreadsheet formula interpretation in text fields.
            def safe(v):
                return "'" + v if isinstance(v, str) and (v.lstrip().startswith(("=", "+", "-", "@")) or v.startswith(("\t", "\r", "\n"))) else v
            writer.writerows([[safe(v) for v in row] for row in rows])
            content = out.getvalue().encode("utf-8-sig")
            media = "text/csv"
        else:
            wb = Workbook()
            ws = wb.active
            ws.title = "Testy"
            for row in [headers, *rows]:
                for v in row:
                    if isinstance(v, str) and (len(v) > 32767 or any(ord(ch) < 32 and ch not in "\t\n\r" for ch in v)):
                        raise HTTPException(422, "Text nie je možné uložiť do XLSX. Použite JSON alebo YAML.")
                ws.append(row)
                for cell, v in zip(ws[ws.max_row], row):
                    if isinstance(v, str):
                        cell.data_type = "s"
                    cell.alignment = Alignment(vertical="top", wrap_text=True)
            for cell in ws[1]:
                cell.font = Font(bold=True)
            for col, width in zip("ABCDE", [28, 55, 55, 12, 14]):
                ws.column_dimensions[col].width = width
            ws.freeze_panes = "A2"
            ws.auto_filter.ref = ws.dimensions
            out = io.BytesIO()
            wb.save(out)
            content = out.getvalue()
            media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return Response(content, media_type=media, headers={
        "Content-Disposition": f'attachment; filename="assignment-{assignment_id}-tests.{fmt}"',
        "Cache-Control": "no-store"})


@router.post("/create", response_model=TestCaseResponse, status_code=201)
def create_manual_test(assignment_id: int, data: ManualTestCaseCreate, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    require_owned_assignment(assignment_id, teacher, db)
    if data.group_id is not None:
        owned_group(assignment_id, data.group_id, teacher, db)
    case = TestCase(assignment_id=assignment_id, **data.model_dump())
    try:
        db.add(case)
        db.commit()
        db.refresh(case)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(500, "Test sa nepodarilo vytvoriť.") from exc
    return case
