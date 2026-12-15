import { useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import { Maximize2, Minimize2 } from "lucide-react";
import { useTheme } from "../theme/ThemeContext";
import "../monaco";

export default function CodeEditor({
                                       language,
                                       code,
                                       onChange,
                                   }: {
    language: string;
    code: string;
    onChange: (code: string) => void;
}) {
    const { theme } = useTheme();
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        if (!isFullscreen) return;

        const previousOverflow = document.body.style.overflow;

        document.body.style.overflow = "hidden";

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setIsFullscreen(false);
            }
        }

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isFullscreen]);

    return (
        <div
            className={`ca-code-editor ${
                isFullscreen ? "ca-code-editor-fullscreen" : ""
            }`}
        >
            <div className="ca-editor-toolbar">
                <div className="ca-editor-title">
                    <span className="ca-editor-indicator" />
                    Editor zdrojového kódu
                </div>

                <div className="ca-editor-actions">
                    <span className="ca-editor-language">
                        {language}
                    </span>

                    <button
                        type="button"
                        className="ca-editor-fullscreen-btn"
                        onClick={() => setIsFullscreen(!isFullscreen)}
                        aria-label={
                            isFullscreen
                                ? "Ukončiť celú obrazovku"
                                : "Celá obrazovka"
                        }
                        title={
                            isFullscreen
                                ? "Ukončiť celú obrazovku (Esc)"
                                : "Celá obrazovka"
                        }
                    >
                        {isFullscreen ? (
                            <Minimize2 size={18} />
                        ) : (
                            <Maximize2 size={18} />
                        )}

                        <span>
                            {isFullscreen
                                ? "Ukončiť"
                                : "Celá obrazovka"}
                        </span>
                    </button>
                </div>
            </div>

            <div className="ca-editor-content">
                <Editor
                    height="100%"
                    language={language}
                    value={code}
                    onChange={(value) => onChange(value ?? "")}
                    theme={theme === "dark" ? "vs-dark" : "vs"}
                    options={{
                        minimap: { enabled: false },
                        fontSize: isFullscreen ? 16 : 13,
                        lineNumbers: "on",
                        automaticLayout: true,
                        scrollBeyondLastLine: false,
                        tabSize: 4,
                        wordWrap: "on",
                        padding: {
                            top: 12,
                            bottom: 12,
                        },
                    }}
                />
            </div>
        </div>
    );
}