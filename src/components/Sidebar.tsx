import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function Sidebar({ onMobileClose }: { onMobileClose?: () => void }) {
    const navigate = useNavigate();
    const location = useLocation();
    const { isSuperAdmin } = useAuth();

    const [isCollapsed, setIsCollapsed] = useState(() => {
        const saved = localStorage.getItem('sidebar-collapsed');
        return saved ? JSON.parse(saved) : false;
    });

    const toggleSidebar = () => {
        const newState = !isCollapsed;
        setIsCollapsed(newState);
        localStorage.setItem('sidebar-collapsed', JSON.stringify(newState));
    };

    const menuItems = [
        { icon: 'dashboard', label: 'Dashboard', path: '/dashboard' },
        { icon: 'checklist', label: 'Minha Fila', path: '/queue' },
        { icon: 'view_kanban', label: 'Kanban', path: '/kanban' },
        { icon: 'groups', label: 'Clientes', path: '/clients' },
        { icon: 'vpn_key', label: 'Credenciais', path: '/credentials' },
        { icon: 'calendar_month', label: 'Calendário', path: '/calendar' },
        { icon: 'add_task', label: 'Nova Tarefa', path: '/tasks/new' },
        { icon: 'schedule', label: 'Time Tracking', path: '/time-tracking' },
        { icon: 'help', label: 'Ajuda', path: '/help' },
    ];

    if (isSuperAdmin) {
        menuItems.push({ icon: 'admin_panel_settings', label: 'SaaS Console', path: '/admin/saas' });
    }

    const isActive = (path: string) =>
        location.pathname === path || location.pathname.startsWith(`${path}/`);

    return (
        <aside className={`nf-sidebar nf-print-hidden ${isCollapsed ? 'nf-sidebar--collapsed' : ''}`}>
            <div className="nf-sidebar__inner">
                {/* Header Container */}
                <div className="nf-sidebar__brand">
                    <div className="nf-sidebar__top-row">
                        <button
                            type="button"
                            onClick={() => navigate('/dashboard')}
                            className="nf-sidebar__logo-btn"
                            title="Ir para o Dashboard"
                        >
                            <img
                                src={isCollapsed ? '/3_PNG_Isotipo_Fundo_Claro.png' : '/Logo-nowflow-banco.png'}
                                alt="NowFlow"
                                className={
                                    isCollapsed
                                        ? 'nf-sidebar__logo-img nf-sidebar__logo-img--isotipo'
                                        : 'nf-sidebar__logo-img'
                                }
                            />
                        </button>

                        <button
                            type="button"
                            onClick={toggleSidebar}
                            className="nf-sidebar__toggle"
                            title={isCollapsed ? 'Expandir Menu' : 'Recolher Menu'}
                        >
                            <span
                                className="nf-icon nf-icon--lg"
                                style={{
                                    transform: isCollapsed ? 'rotate(180deg)' : 'none',
                                    transition: 'transform 220ms ease',
                                }}
                            >
                                menu_open
                            </span>
                        </button>
                    </div>

                    {!isCollapsed && (
                        <p className="nf-sidebar__tagline">Produtividade em sincronia</p>
                    )}
                </div>

                {/* Navigation */}
                <nav className="nf-sidebar__nav">
                    {menuItems.map((item) => {
                        const active = isActive(item.path);
                        return (
                            <button
                                key={item.path}
                                type="button"
                                onClick={() => {
                                    navigate(item.path);
                                    if (onMobileClose) onMobileClose();
                                }}
                                className={`nf-sidebar__item ${active ? 'nf-sidebar__item--active' : ''}`}
                            >
                                <span className="nf-icon nf-icon--lg">{item.icon}</span>

                                {!isCollapsed && (
                                    <span className="nf-sidebar__item-label">{item.label}</span>
                                )}

                                {isCollapsed && (
                                    <span className="nf-sidebar__tooltip">{item.label}</span>
                                )}
                            </button>
                        );
                    })}
                </nav>
            </div>
        </aside>
    );
}
