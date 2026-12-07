
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft, FlaskConical, Plus, X,
} from "lucide-react";
import Sidebar from "../components/Sidebar";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import SubmissionsPanel from "../components/SubmissionsPanel";
import TestImportModal from "../components/TestImportModal";
import axios from "axios";
import TestsTable from "../components/TestsTable";
type Assignment = {
    id: number;
    title: string;
    description: string;
    course_id: number;
};

type TestGroup = { id: number; name: string; description: string | null; position: number };

type TestCase = {
    group_id?: number | null;
    id: number;
    assignment_id: number;
    input_data: string;
    expected_output: string;
    points: number;
    is_hidden: boolean;
};

type Course = {
    id: number;
    teacher_id: number;
};

export default function AssignmentDetail() {
    const { assignmentId } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();

    const [assignment, setAssignment] = useState<Assignment | null>(null);
    const [groups, setGroups] = useState<TestGroup[]>([]);
    const [tests, setTests] = useState<TestCase[]>([]);
    const [canManageTests, setCanManageTests] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [editingTest, setEditingTest] =
        useState<TestCase | null>(null);

    const [showModal, setShowModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [inputData, setInputData] = useState("");
    const [expectedOutput, setExpectedOutput] = useState("");
    const [points, setPoints] = useState(1);
    const [isHidden, setIsHidden] = useState(false);
    const [creating, setCreating] = useState(false);
    const [createError, setCreateError] = useState("");

    useEffect(() => {
        if (!assignmentId) {
            setError("Neplatné ID zadania.");
            setLoading(false);
            return;
        }

        let active = true;
        setLoading(true);
        setError("");

        async function load() {
            try {
                const { data: a } = await api.get<Assignment>(
                    `/assignments/${assignmentId}`
                );
                if (!active) return;
                setAssignment(a);

                if (user?.role === "TEACHER") {
                    const { data: course } = await api.get<Course>(
                        `/courses/${a.course_id}`
                    );
                    if (!active) return;

                    const owner = course.teacher_id === user.id;
                    setCanManageTests(owner);

                    if (owner) {
                        const { data: cases } = await api.get<TestCase[]>(
                            `/assignments/${assignmentId}/tests`
                        );
                        const { data: loadedGroups } = await api.get<TestGroup[]>(`/assignments/${assignmentId}/tests/groups`);
                        if (active) { setTests(cases); setGroups(loadedGroups); }
                    }
                } else {
                    setCanManageTests(false);
                    setTests([]);
                }
            } catch {
                if (active) setError("Nepodarilo sa načítať zadanie.");
            } finally {
                if (active) setLoading(false);
            }
        }

        void load();
        return () => { active = false; };
    }, [assignmentId, user?.id, user?.role]);

    async function saveGroup(group?: TestGroup) {
        const name = window.prompt("Názov skupiny", group?.name ?? "")?.trim();
        if (!name) return;
        try {
            const base = `/assignments/${assignmentId}/tests/groups`;
            const payload = { name, description: group?.description ?? null, position: group?.position ?? groups.length };
            const { data } = group ? await api.put<TestGroup>(`${base}/${group.id}`, payload) : await api.post<TestGroup>(base, payload);
            setGroups(prev => group ? prev.map(g => g.id === data.id ? data : g) : [...prev, data]);
        } catch { window.alert("Skupinu sa nepodarilo uložiť."); }
    }

    async function deleteGroup(id: number) {
        if (!window.confirm("Odstrániť skupinu? Testy zostanú zachované.")) return;
        try {
            await api.delete(`/assignments/${assignmentId}/tests/groups/${id}`);
            setGroups(prev => prev.filter(g => g.id !== id));
            setTests(prev => prev.map(t => t.group_id === id ? { ...t, group_id: null } : t));
        } catch { window.alert("Skupinu sa nepodarilo odstrániť."); }
    }

    async function exportTests(format: "yaml" | "json" | "csv" | "xlsx", ids?: number[]) {
        try {
            const { data } = await api.post<Blob>(`/assignments/${assignmentId}/tests/export`,
                { format, test_ids: ids ?? null }, { responseType: "blob" });
            const url = URL.createObjectURL(data);
            const link = document.createElement("a");
            link.href = url;
            link.download = `assignment-${assignmentId}-tests.${format}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (e) {
            let message = "Export testov sa nepodaril.";
            if (axios.isAxiosError(e) && e.response?.data instanceof Blob) {
                try {
                    const detail = JSON.parse(await e.response.data.text()).detail;
                    if (typeof detail === "string") message = detail;
                } catch { /* retain fallback */ }
            }
            throw new Error(message);
        }
    }

    async function saveBulk(updates: TestCase[], deleteIds: number[]) {
        const { data } = await api.patch<TestCase[]>(`/assignments/${assignmentId}/tests/bulk`, {
            updates: updates.map(({ assignment_id: _assignment, ...test }) => test),
            delete_ids: deleteIds,
        });
        setTests(data);
    }

    function openNewTest() {
        setEditingTest(null);
        setInputData("");
        setExpectedOutput("");
        setPoints(1);
        setIsHidden(false);
        setCreateError("");
        setShowModal(true);
    }

    async function deleteTest(testId: number) {

        if (!assignmentId || !canManageTests) return;

        const confirmed = window.confirm(
            "Naozaj chcete odstrániť tento test?"
        );

        if (!confirmed) return;

        try {
            await api.delete(
                `/assignments/${assignmentId}/tests/${testId}`
            );

            setTests(previous =>
                previous.filter(test => test.id !== testId)
            );

        } catch (error) {
            if (axios.isAxiosError(error)) {
                window.alert(
                    error.response?.data?.detail ||
                    "Test sa nepodarilo odstrániť."
                );
            } else {
                window.alert(
                    "Test sa nepodarilo odstrániť."
                );
            }
        }
    }

    async function deleteAllTests() {
        if (tests.length === 0) return;

        const confirmed = window.confirm(
            `Naozaj chcete odstrániť všetky testy (${tests.length})?`
        );

        if (!confirmed) return;

        try {
            await api.delete(
                `/assignments/${assignmentId}/tests/all`
            );

            setTests([]);

        } catch (error) {
            if (axios.isAxiosError(error)) {
                window.alert(
                    error.response?.data?.detail ||
                    "Testy sa nepodarilo odstrániť."
                );
            } else {
                window.alert(
                    "Testy sa nepodarilo odstrániť."
                );
            }
        }
    }

    async function createTest(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!canManageTests || !assignmentId ||
            !expectedOutput.trim() || !Number.isInteger(points) || points < 0) {
            return;
        }

        setCreating(true);
        setCreateError("");

        try {
            const payload = {
                    input_data: inputData,
                    expected_output: expectedOutput,
                    points,
                    is_hidden: isHidden,
                };
            const base = `/assignments/${assignmentId}/tests`;
            const { data } = editingTest ? await api.put<TestCase>(`${base}/${editingTest.id}`, payload) : await api.post<TestCase>(base, payload);
            setTests(prev => editingTest ? prev.map(t => t.id === data.id ? data : t) : [...prev, data]);
            setInputData("");
            setExpectedOutput("");
            setPoints(1);
            setIsHidden(false);
            setShowModal(false);
        } catch {
            setCreateError("Nepodarilo sa vytvoriť test.");
        } finally {
            setCreating(false);
        }
    }
    const totalTests = tests.length;
    const totalPoints = tests.reduce((sum, t) => sum + t.points, 0);

    return (
        <div className="ca-app-layout">
            <Sidebar />
            <main className="ca-dashboard-main">
                <div className="ca-page-topline">
          <span className="ca-topline-left">
            <span className="ca-square" /> CODEASSESS / ZADANIE
          </span>
                    <span>DETAIL ZADANIA</span>
                </div>

                {assignment && (
                    <button
                        className="ca-back-link"
                        onClick={() => navigate(`/courses/${assignment.course_id}`)}
                    >
                        <ArrowLeft size={17} /> SPÄŤ NA KURZ
                    </button>
                )}

                {loading ? (
                    <p className="ca-content-pad">Načítavam zadanie...</p>
                ) : error || !assignment ? (
                    <p className="ca-error">{error || "Zadanie neexistuje."}</p>
                ) : (
                    <>
                        <header className="ca-dashboard-header">
                            <div>
                                <p className="ca-eyebrow">
                                    ZADANIE
                                </p>
                                <h1>{assignment.title}<span className="ca-period">.</span></h1>
                            </div>
                        </header>

                        <section className="ca-panel ca-detail-panel">
                            <div className="ca-panel-top">
                                <span>ZNENIE ZADANIA</span>
                                <span>README</span>
                            </div>
                            <div className="ca-content-pad ca-assignment-description">
                                {assignment.description}
                            </div>
                        </section>

                        {canManageTests && (
                            <section className="ca-panel ca-detail-panel">
                                <div className="ca-panel-top">
                                    <span>TESTOVACIE PRÍPADY</span>
                                    <FlaskConical size={18} />
                                </div>

                                <div className="ca-section-toolbar">
                                    <div>
                                        <h2>Testovanie<span className="ca-period">.</span></h2>
                                        <p className="ca-muted">
                                            {totalTests} testov / {totalPoints} bodov
                                        </p>
                                    </div>
                                    <div className="ca-test-actions">
                                        <button className="ca-button ca-button-secondary" onClick={() => void saveGroup()}>+ SKUPINA</button>

                                        <button
                                            className="ca-button"
                                            onClick={openNewTest}
                                        >
                                            <Plus size={17} /> NOVÝ TEST
                                        </button>

                                        <button
                                            className="ca-button ca-button-secondary"
                                            onClick={() => setShowImportModal(true)}
                                        >
                                            IMPORT TESTOV
                                        </button>

                                        <button
                                            type="button"
                                            className="ca-button ca-button-danger"
                                            onClick={deleteAllTests}
                                            disabled={tests.length === 0}
                                        >
                                            ODSTRÁNIŤ VŠETKY TESTY
                                        </button>

                                    </div>
                                </div>

                                <TestsTable
                                    key={assignment.id}
                                    tests={tests}
                                    groups={groups}
                                    onExport={exportTests}
                                    onSave={saveBulk}
                                    onDelete={deleteTest}
                                    onRenameGroup={saveGroup}
                                    onDeleteGroup={deleteGroup}
                                />
                            </section>
                        )}

                        {user?.role === "STUDENT" && (
                            <SubmissionsPanel
                                key={assignment.id}
                                assignmentId={assignment.id}
                            />
                        )}
                    </>
                )}

                {showImportModal && canManageTests && assignment && (
                    <TestImportModal
                        assignmentId={assignment.id}
                        onClose={() => setShowImportModal(false)}
                        onImported={(importedTests) => {
                            setTests((previous) => [
                                ...previous,
                                ...importedTests
                            ]);

                            api.get<TestGroup[]>(
                                `/assignments/${assignmentId}/tests/groups`
                            ).then(({ data }) => {
                                setGroups(data);
                            }).catch(() => {
                                window.alert("Obnovte stránku pre zobrazenie skupín.");
                            });
                        }}
                    />
                )}
                {showModal && canManageTests && (
                    <div className="ca-modal-overlay">
                        <div
                            className="ca-modal"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="test-dialog-title"
                        >
                            <div className="ca-modal-top">
                                <span>
                                    {editingTest ? "ÚPRAVA TESTU" : "NOVÝ TEST"}
                                </span>
                                <button
                                    type="button"
                                    disabled={creating}
                                    onClick={() => setShowModal(false)}
                                    aria-label="Zavrieť"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="ca-modal-content">
                                <h2 id="test-dialog-title">
                                    {editingTest ? "Upraviť test" : "Vytvoriť test"}
                                    <span className="ca-period">.</span>
                                </h2>
                                <form onSubmit={createTest}>
                                    <label className="ca-label" htmlFor="test-input">
                                        VSTUP / STDIN
                                    </label>
                                    <textarea
                                        id="test-input"
                                        className="ca-input"
                                        rows={5}
                                        value={inputData}
                                        onChange={(e) => setInputData(e.target.value)}
                                        placeholder="MKDIR /docs"
                                    />

                                    <label className="ca-label" htmlFor="test-output">
                                        OČAKÁVANÝ VÝSTUP / STDOUT
                                    </label>
                                    <textarea
                                        id="test-output"
                                        className="ca-input"
                                        rows={5}
                                        required
                                        value={expectedOutput}
                                        onChange={(e) => setExpectedOutput(e.target.value)}
                                        placeholder="DIRECTORY_CREATED"
                                    />

                                    <label className="ca-label" htmlFor="test-points">
                                        POČET BODOV
                                    </label>
                                    <input
                                        id="test-points"
                                        type="number"
                                        min={0}
                                        step={1}
                                        className="ca-input"
                                        value={points}
                                        onChange={(e) => setPoints(Number(e.target.value))}
                                    />

                                    <label className="ca-checkbox-row">
                                        <input
                                            type="checkbox"
                                            checked={isHidden}
                                            onChange={(e) => setIsHidden(e.target.checked)}
                                        />
                                        SKRYTÝ TEST
                                    </label>

                                    {createError && <p className="ca-error">{createError}</p>}

                                    <div className="ca-modal-actions">
                                        <button
                                            type="button"
                                            className="ca-button ca-button-secondary"
                                            disabled={creating}
                                            onClick={() => setShowModal(false)}
                                        >
                                            ZRUŠIŤ
                                        </button>
                                        <button
                                            type="submit"
                                            className="ca-button"
                                            disabled={
                                                creating ||
                                                !expectedOutput.trim() ||
                                                !Number.isInteger(points) ||
                                                points < 0
                                            }
                                        >
                                            {creating
                                                ? "UKLADANIE..."
                                                : editingTest
                                                    ? "ULOŽIŤ ZMENY"
                                                    : "VYTVORIŤ TEST"}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}