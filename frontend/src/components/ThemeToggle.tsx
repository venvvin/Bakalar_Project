import { Sun, Moon } from "lucide-react";
import { useTheme } from "../theme/ThemeContext";

export default function ThemeToggle() {
    const { theme, toggleTheme } = useTheme();

    const isDark = theme === "dark";

    return (
        <button
            type="button"
            className="ca-theme-toggle"
            onClick={toggleTheme}
            title={isDark ? "Svetlý režim" : "Tmavý režim"}
            aria-label={isDark ? "Svetlý režim" : "Tmavý režim"}
        >
            {isDark ? <Sun size={20} /> : <Moon size={20} />}

            <span>
                {isDark ? "Svetlý režim" : "Tmavý režim"}
            </span>
        </button>
    );
}