import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useAuth } from '../contexts/AuthContext';
import AutoPauseAlert from './modals/AutoPauseAlert';
import BroadcastReceiver from './BroadcastReceiver';

export default function Layout() {
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const { isSuperAdmin } = useAuth();

    // God Mode Detection
    const impersonatedOrgId = localStorage.getItem('impersonate_org_id');
    const impersonatedOrgName = localStorage.getItem('impersonate_org_name');
    const isImpersonating = Boolean(impersonatedOrgId && isSuperAdmin);

    const handleExitGodMode = () => {
        localStorage.removeItem('impersonate_org_id');
        localStorage.removeItem('impersonate_org_name');
        window.location.href = '/admin/saas';
    };

    return (
        <div className="nf-app-shell">
            {/* Auto Pause Alert & Broadcast Overlays */}
            <AutoPauseAlert />
            <BroadcastReceiver />

            {/* God Mode Banner */}
            {isImpersonating && (
                <div className="nf-godmode-banner nf-print-hidden">
                    <div className="nf-godmode-banner__left">
                        <span className="nf-icon nf-icon--lg">visibility</span>
                        <span>
                            GOD MODE: Visualizando conta <strong>{impersonatedOrgName || 'Desconhecida'}</strong>
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={handleExitGodMode}
                        className="nf-btn nf-btn--sm nf-btn--secondary"
                    >
                        <span className="nf-icon nf-icon--xs">logout</span>
                        Sair
                    </button>
                </div>
            )}

            {/* Desktop Sidebar (Hidden on Mobile) */}
            <div className="nf-app-shell__sidebar-desktop nf-print-hidden">
                <Sidebar />
            </div>

            {/* Mobile Header */}
            <div className="nf-mobile-header nf-print-hidden">
                <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(true)}
                    className="nf-icon-btn"
                    title="Abrir menu"
                >
                    <span className="nf-icon nf-icon--xl">menu</span>
                </button>
                <div
                    className="nf-mobile-header__logo"
                    onClick={() => {
                        window.location.href = '/dashboard';
                    }}
                >
                    <img src="/Logo-nowflow-banco.png" alt="NowFlow" />
                </div>
                <div style={{ width: '38px' }} />
            </div>

            {/* Mobile Sidebar Overlay */}
            {isMobileMenuOpen && (
                <div className="nf-mobile-drawer-overlay nf-print-hidden">
                    <div
                        className="nf-mobile-drawer-backdrop"
                        onClick={() => setIsMobileMenuOpen(false)}
                    />
                    <div className="nf-mobile-drawer-panel">
                        <Sidebar onMobileClose={() => setIsMobileMenuOpen(false)} />
                    </div>
                </div>
            )}

            <main
                className={`nf-app-shell__main ${isImpersonating ? 'nf-app-shell__main--impersonating' : ''}`}
            >
                <Outlet />
            </main>
        </div>
    );
}
