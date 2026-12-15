from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator
from typing import Literal

class UserCreate(BaseModel):
    email: str
    full_name: str
    role: str = "STUDENT"


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str

    model_config = ConfigDict(from_attributes=True)


class CourseCreate(BaseModel):
    name: str = Field(min_length=1)
    description: str | None = None
    teacher_id: int


class CourseResponse(BaseModel):
    id: int
    name: str
    description: str | None
    teacher_id: int

    model_config = ConfigDict(from_attributes=True)



class AssignmentCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str = Field(min_length=1)
    course_id: int

    time_limit_ms: int = Field(
        default=2000,
        ge=100,
        le=10000
    )

    memory_limit_mb: int = Field(
        default=128,
        ge=64,
        le=512
    )


class AssignmentResponse(BaseModel):
    id: int
    title: str
    description: str
    course_id: int

    time_limit_ms: int
    memory_limit_mb: int

    model_config = ConfigDict(from_attributes=True)



from pydantic import Field

class TestCaseCreate(BaseModel):
    input_data: str = ""
    expected_output: str
    points: int = Field(default=1, ge=0)
    is_hidden: bool = False


class TestGroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str | None = None
    position: int = Field(default=0, ge=0)


class TestGroupResponse(TestGroupCreate):
    id: int
    assignment_id: int
    model_config = ConfigDict(from_attributes=True)


class TestGroupMove(BaseModel):
    group_id: int | None


class TestCaseResponse(BaseModel):
    group_id: int | None = None
    id: int
    assignment_id: int
    input_data: str
    expected_output: str
    points: int
    is_hidden: bool

    model_config = ConfigDict(from_attributes=True)

class ImportedTestGroup(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)
    name: str = Field(min_length=1, max_length=255)
    tests: list[TestCaseCreate] = Field(min_length=1, max_length=100)


class TestCasesImport(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tests: list[TestCaseCreate] = Field(default_factory=list, max_length=100)
    groups: list[ImportedTestGroup] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def validate_total(self):
        names = set()
        for group in self.groups:
            group.name = group.name.strip()
            if not group.name or group.name in names:
                raise ValueError("Názvy skupín musia byť neprázdne a jedinečné.")
            names.add(group.name)
        if not 1 <= len(self.all_tests()) <= 100:
            raise ValueError("Súbor musí obsahovať 1 až 100 testov.")
        return self

    def all_tests(self):
        return self.tests + [test for group in self.groups for test in group.tests]


class TestCasesValidationResponse(BaseModel):
    valid: bool
    test_count: int
    total_points: int
    groups: list[str] = Field(default_factory=list)


class TestCasesImportResponse(BaseModel):
    imported_count: int
    total_points: int
    tests: list[TestCaseResponse]
from pydantic import BaseModel, EmailStr, Field, ConfigDict


class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=100)
    password: str = Field(min_length=12, max_length=128)


class RegisterResponse(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    email_verified: bool

    model_config = ConfigDict(from_attributes=True)

class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    requires_2fa: bool = False


class CurrentUserResponse(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    email_verified: bool


class InvitationCreate(BaseModel):
    email: EmailStr


class InvitationResponse(BaseModel):
    id: int
    course_id: int
    email: EmailStr
    status: str
    expires_at: datetime


class InvitationAccept(BaseModel):
    token: str = Field(min_length=1)


MAX_SUBMISSION_BYTES = 1_000_000

ProgrammingLanguage = Literal[
    "python",
    "c",
    "cpp",
    "java",
    "javascript",
    "csharp"
]
class SubmissionCreate(BaseModel):
    code: str = Field(min_length=1)
    language: ProgrammingLanguage


class SubmissionResponse(BaseModel):
    id: int
    assignment_id: int
    code: str
    status: str
    submitted_at: datetime

    language: str | None = None
    score: int | None = None
    max_score: int | None = None
    evaluated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)

class BulkTestUpdate(TestCaseCreate):
    model_config = ConfigDict(extra="forbid")
    id: int
    group_id: int | None = None


class BulkTestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    updates: list[BulkTestUpdate] = Field(default_factory=list)
    delete_ids: list[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def unique_ids(self):
        ids = [item.id for item in self.updates] + self.delete_ids
        if not ids or len(ids) != len(set(ids)):
            raise ValueError("Vyberte jedinečné testy.")
        return self


class TestExportRequest(BaseModel):
    format: Literal["yaml", "json", "csv", "xlsx"]
    test_ids: list[int] | None = None


class ManualTestCaseCreate(TestCaseCreate):
    group_id: int | None = None
