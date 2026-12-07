import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";import {
    LayoutDashboard,
    BookOpen,
    ClipboardList,
    Users,
    Settings,
    GraduationCap,
    Mail,
    LogOut,
    ArrowUpRight,
    PanelLeftClose,
    PanelLeftOpen,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import ThemeToggle from "./ThemeToggle";
export default function Sidebar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    function handleLogout() {
        logout();
        navigate("/login", { replace: true });
    }

    const [collapsed, setCollapsed] = useState(() => localStorage.getItem("codeassess.sidebar.collapsed") === "true");
    function toggleSidebar() {
        const next = !collapsed;
        setCollapsed(next);
        localStorage.setItem("codeassess.sidebar.collapsed", String(next));
    }

    const menuItems = [
        { icon: LayoutDashboard, label: "Prehľad", path: "/" },
        { icon: BookOpen, label: "Kurzy", path: "/courses" },
        { icon: ClipboardList, label: "Zadania", path: "/assignments" },
        ...(user?.role === "TEACHER"
            ? [
                { icon: Users, label: "Študenti", path: "/students" },
                { icon: Mail, label: "Pozvánky", path: "/invitations" },
            ]
            : []),
        { icon: Settings, label: "Nastavenia", path: "/settings" },
    ];

    return (
        <aside className={`ca-sidebar${collapsed ? " ca-sidebar-collapsed" : ""}`}>
            <div className="ca-sidebar-brand">
                <div className="ca-brand-icon">
                    <GraduationCap size={26} strokeWidth={1.8} />
                </div>

                <div className="ca-brand-text">
                    <div className="ca-brand-name">CODE<span>ASSESS</span></div>
                    <div className="ca-brand-subtitle">ACADEMIC PLATFORM</div>
                </div>
            </div>
            <button type="button" className="ca-sidebar-toggle" onClick={toggleSidebar}
                aria-expanded={!collapsed} aria-label={collapsed ? "Rozbaliť menu" : "Zbaliť menu"}
                title={collapsed ? "Rozbaliť menu" : "Zbaliť menu"}>
                {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>

            <div className="ca-sidebar-section">
                <span className="ca-sidebar-section-label">NAVIGÁCIA</span>

                <nav className="ca-sidebar-nav">
                    {menuItems.map(({ icon: Icon, label, path }) => (
                        <NavLink
                            key={path}
                            to={path}
                            title={label}
                            aria-label={label}
                            end={path === "/"}
                            className={({ isActive }) =>
                                `ca-sidebar-link ${isActive ? "ca-sidebar-link-active" : ""}`
                            }
                        >
                            <Icon size={19} strokeWidth={1.8} />
                            <span className="ca-sidebar-link-label">{label}</span>
                        </NavLink>
                    ))}
                </nav>
            </div>

            <div className="ca-sidebar-bottom">
                <ThemeToggle />
                <div className="ca-sidebar-user">
                    <div className="ca-sidebar-user-label">PRIHLÁSENÝ POUŽÍVATEĽ</div>

                    <div className="ca-sidebar-user-name">
                        {user?.full_name || "Používateľ"}
                    </div>

                    <div className="ca-sidebar-user-email">{user?.email}</div>

                    <span className="ca-sidebar-role">
            {user?.role === "TEACHER" ? "UČITEĽ" : "ŠTUDENT"}
          </span>
                </div>

                <button
                    type="button"
                    onClick={handleLogout}
                    className="ca-sidebar-logout"
                    title="Odhlásiť sa"
                    aria-label="Odhlásiť sa"
                >
                    <LogOut size={18} />
                    <span>Odhlásiť sa</span>
                    <ArrowUpRight size={16} />
                </button>

                <div className="ca-sidebar-footer">
                    BAKALÁRSKA PRÁCA
                    <span>STU / 2026</span>
                </div>
            </div>
        </aside>
    );
}
