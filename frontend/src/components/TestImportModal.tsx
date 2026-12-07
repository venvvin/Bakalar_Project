import { useState } from "react";
import axios from "axios";
import { X, FileUp, CheckCircle } from "lucide-react";
import { api } from "../api/client";

type TestCase = {
    id: number;
    assignment_id: number;
    group_id?: number | null;
    input_data: string;
    expected_output: string;
    points: number;
    is_hidden: boolean;
};

type ValidationResult = {
    valid: boolean;
    groups: string[];
    test_count: number;
    total_points: number;
};

type ImportResult = {
    imported_count: number;
    total_points: number;
    tests: TestCase[];
};

type Props = {
    assignmentId: number;
    onClose: () => void;
    onImported: (tests: TestCase[]) => void;
};

const YAML_TEMPLATE = `groups:
  - name: "Základné testy"
    tests:
      - input_data: "2 3"
        expected_output: "5"
        points: 2
        is_hidden: false
  - name: "Skryté testy"
    tests:
      - input_data: "10 20"
        expected_output: "30"
        points: 3
        is_hidden: true
`;

const JSON_TEMPLATE = JSON.stringify({ groups: [
    { name: "Základné testy", tests: [{ input_data: "2 3", expected_output: "5", points: 2, is_hidden: false }] },
    { name: "Skryté testy", tests: [{ input_data: "10 20", expected_output: "30", points: 3, is_hidden: true }] }
]}, null, 2);

export default function TestImportModal({
                                            assignmentId,
                                            onClose,
                                            onImported
                                        }: Props) {

    const [format, setFormat] = useState<"yaml" | "json">("yaml");
    const [content, setContent] = useState(YAML_TEMPLATE);

    const [validation, setValidation] =
        useState<ValidationResult | null>(null);

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    function changeFormat(value: "yaml" | "json") {
        setFormat(value);
        setContent(
            value === "yaml" ? YAML_TEMPLATE : JSON_TEMPLATE
        );
        setValidation(null);
        setError("");
    }

    async function loadFile(file: File) {
        setValidation(null);
        setError("");

        if (file.size > 1_000_000) {
            setError("Súbor nesmie presiahnuť 1 MB.");
            return;
        }

        const extension = file.name
            .split(".")
            .pop()
            ?.toLowerCase();

        if (
            extension !== "yaml" &&
            extension !== "yml" &&
            extension !== "json"
        ) {
            setError("Nepodporovaný formát súboru.");
            return;
        }

        try {
            const text = await file.text();

            setFormat(
                extension === "json" ? "json" : "yaml"
            );

            setContent(text);

        } catch {
            setError("Súbor sa nepodarilo načítať.");
        }
    }

    function createFormData() {
        const formData = new FormData();

        const file = new File(
            [content],
            `tests.${format}`,
            { type: "text/plain" }
        );

        formData.append("file", file);

        return formData;
    }

    function getError(err: unknown) {
        if (axios.isAxiosError(err)) {
            const detail = err.response?.data?.detail;

            if (typeof detail === "string") {
                return detail;
            }
        }

        return "Operácia sa nepodarila.";
    }

    async function validateTests() {
        setBusy(true);
        setError("");
        setValidation(null);

        try {
            const { data } =
                await api.post<ValidationResult>(
                    `/assignments/${assignmentId}/tests/validate`,
                    createFormData()
                );

            setValidation(data);

        } catch (err) {
            setError(getError(err));

        } finally {
            setBusy(false);
        }
    }

    async function importTests() {
        if (!validation?.valid) return;

        setBusy(true);
        setError("");

        try {
            const { data } =
                await api.post<ImportResult>(
                    `/assignments/${assignmentId}/tests/import`,
                    createFormData()
                );

            onImported(data.tests);
            onClose();

        } catch (err) {
            setError(getError(err));

        } finally {
            setBusy(false);
        }
    }

    function downloadTemplate() {
        const template =
            format === "yaml"
                ? YAML_TEMPLATE
                : JSON_TEMPLATE;

        const blob = new Blob(
            [template],
            { type: "text/plain;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `tests.${format}`;
        link.click();

        URL.revokeObjectURL(url);
    }

    return (
        <div className="ca-modal-overlay">
            <div
                className="ca-modal ca-import-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="import-dialog-title"
            >

                <div className="ca-modal-top">
                    <span>IMPORT TESTOV</span>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        aria-label="Zavrieť"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="ca-modal-content">

                    <h2 id="import-dialog-title">
                        Import testov
                        <span className="ca-period">.</span>
                    </h2>

                    <p className="ca-muted">
                        Nahrajte súbor alebo vytvorte
                        testovacie prípady vo formáte JSON
                        alebo YAML.
                    </p>

                    <div className="ca-import-toolbar">

                        <button
                            type="button"
                            className="ca-button"
                            disabled={busy || format === "yaml"}
                            onClick={() => changeFormat("yaml")}
                        >
                            YAML
                        </button>

                        <button
                            type="button"
                            className="ca-button"
                            disabled={busy || format === "json"}
                            onClick={() => changeFormat("json")}
                        >
                            JSON
                        </button>

                        <button
                            type="button"
                            className="ca-button ca-button-secondary"
                            onClick={downloadTemplate}
                        >
                            STIAHNUŤ ŠABLÓNU
                        </button>

                    </div>

                    <label className="ca-label">
                        <FileUp size={16} />
                        NAHRAŤ SÚBOR
                    </label>

                    <input
                        type="file"
                        accept=".json,.yaml,.yml"
                        disabled={busy}
                        onChange={(e) => {
                            const file = e.target.files?.[0];

                            if (file) void loadFile(file);
                        }}
                    />

                    <label className="ca-label">
                        OBSAH SÚBORU
                    </label>

                    <textarea
                        className="ca-input ca-import-editor"
                        rows={15}
                        spellCheck={false}
                        value={content}
                        disabled={busy}
                        onChange={(e) => {
                            setContent(e.target.value);
                            setValidation(null);
                            setError("");
                        }}
                    />

                    <details className="ca-import-help">
                        <summary>
                            Návod na vytvorenie testov
                        </summary>

                        <p>
                            <strong>groups:</strong> Skupiny s názvom (name) a zoznamom tests. Samostatné tests sú tiež podporované.
                        </p>
                        <p>
                            <strong>tests:</strong> Zoznam
                            testovacích prípadov.
                        </p>

                        <p>
                            <strong>input_data:</strong> Vstupné
                            údaje programu (STDIN).
                        </p>

                        <p>
                            <strong>expected_output:</strong>
                            {" "}Očakávaný výstup programu
                            (STDOUT).
                        </p>

                        <p>
                            <strong>points:</strong> Počet
                            bodov za úspešný test.
                        </p>

                        <p>
                            <strong>is_hidden:</strong> Určuje,
                            či je test skrytý pred študentom.
                        </p>

                        <p>
                            Maximálne 100 testov v jednom
                            súbore. Maximálna veľkosť 1 MB.
                        </p>

                        <p>
                            Import pridá nové testy k už
                            existujúcim testom zadania.
                        </p>
                    </details>

                    {validation && (
                        <div className="ca-success">
                            <CheckCircle size={18} />

                            Súbor je platný.
                            {" "}
                            {validation.test_count} testov /
                            {" "}
                            {validation.total_points} bodov.
                            {validation.groups?.length > 0 && (
                                <div>Skupiny: {validation.groups.join(", ")}</div>
                            )}
                        </div>
                    )}

                    {error && (
                        <p className="ca-error" role="alert">
                            {error}
                        </p>
                    )}

                    <div className="ca-modal-actions">

                        <button
                            type="button"
                            className="ca-button ca-button-secondary"
                            onClick={onClose}
                            disabled={busy}
                        >
                            ZRUŠIŤ
                        </button>

                        <button
                            type="button"
                            className="ca-button"
                            disabled={busy || !content.trim()}
                            onClick={validateTests}
                        >
                            OVERIŤ
                        </button>

                        <button
                            type="button"
                            className="ca-button"
                            disabled={busy || !validation?.valid}
                            onClick={importTests}
                        >
                            {busy
                                ? "SPRACOVANIE..."
                                : "IMPORTOVAŤ"}
                        </button>

                    </div>

                </div>
            </div>
        </div>
    );
}