from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
)
from sqlalchemy import select
from models import TestResult, Submission
from schemas import TestCaseCreate, TestCaseResponse
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from auth_dependencies import require_teacher
from database import get_db
from models import Assignment, Course, TestCase, User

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
        test_count=len(parsed.tests),
        total_points=sum(
            test.points for test in parsed.tests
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

    test_cases = [
        TestCase(
            assignment_id=assignment_id,
            input_data=test.input_data,
            expected_output=test.expected_output,
            points=test.points,
            is_hidden=test.is_hidden,
        )
        for test in parsed.tests
    ]

    try:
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