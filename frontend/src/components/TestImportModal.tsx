import { useState } from "react";
import Editor from "@monaco-editor/react";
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

    const [mode, setMode] = useState<"upload" | "edit" | null>(null);
    const [fileName, setFileName] = useState("");
    const [formatChosen, setFormatChosen] = useState(false);
    const [format, setFormat] = useState<"yaml" | "json">("yaml");
    const [content, setContent] = useState(YAML_TEMPLATE);

    const [validation, setValidation] =
        useState<ValidationResult | null>(null);

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    function changeFormat(value: "yaml" | "json") {
        if (formatChosen && value !== format && content !== (format === "yaml" ? YAML_TEMPLATE : JSON_TEMPLATE) && !window.confirm("Zmeniť formát a nahradiť obsah šablónou?")) return;
        setFormatChosen(true);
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
        setFormatChosen(false);
        setContent("");
        setFileName("");

        if (file.size > 1_000_000) {
            setError("Súbor nesmie presiahnuť 1 MB.");
            return;
        }

        setBusy(true);
        setContent("");
        setFileName("");
        setFormatChosen(false);
        try {
            const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
            let detected: "json" | "yaml";
            try { JSON.parse(text); detected = "json"; }
            catch { detected = /\.json$/i.test(file.name) ? "json" : "yaml"; }
            setFormat(detected);
            setContent(text);
            setFileName(file.name);
            setFormatChosen(true);
        } catch {
            setError("Súbor sa nepodarilo načítať. Použite UTF-8.");
        } finally { setBusy(false); }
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
                        {(["upload", "edit"] as const).map(value => (
                            <button key={value} type="button"
                                className={`ca-button${mode === value ? "" : " ca-button-secondary"}`}
                                disabled={busy || mode === value}
                                onClick={() => {
                                    if (formatChosen && !window.confirm("Zmeniť spôsob importu a zahodiť aktuálny obsah?")) return;
                                    setMode(value); setFormatChosen(false); setContent("");
                                    setFileName(""); setValidation(null); setError("");
                                }}>
                                {value === "upload" ? "NAHRAŤ SÚBOR" : "VYTVORIŤ TESTY"}
                            </button>
                        ))}
                    </div>
                    {mode === "edit" && <div className="ca-import-toolbar">
                        <span>Vyberte formát:</span>
                        {(["yaml", "json"] as const).map(value => <button key={value}
                            type="button" className="ca-button ca-button-secondary"
                            disabled={busy || (formatChosen && format === value)}
                            onClick={() => changeFormat(value)}>{value.toUpperCase()}</button>)}
                    </div>}
                    {mode === "upload" && <>
                        <label className="ca-label" htmlFor="import-file"><FileUp size={16}/> NAHRAŤ SÚBOR</label>
                        <input id="import-file" type="file" accept=".json,.yaml,.yml" disabled={busy}
                            onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void loadFile(file); }}/>
                        {fileName && <p className="ca-muted">{fileName} / Formát: {format.toUpperCase()}</p>}
                    </>}
                    {formatChosen && <>
                        <div className="ca-import-toolbar">
                            <span className="ca-label">OBSAH / {format.toUpperCase()}</span>
                        </div>
                        <Editor height="320px" language={format} value={content}
                            options={{ readOnly: busy, minimap: { enabled: false }, automaticLayout: true, tabSize: 2, ariaLabel: "Obsah testov" }}
                            onChange={value => { setContent(value ?? ""); setValidation(null); setError(""); }}/>
                    </>}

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
                            disabled={busy || !formatChosen || !content.trim()}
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