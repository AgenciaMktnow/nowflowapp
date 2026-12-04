import { useAuth } from '../../../contexts/AuthContext';
import { useTheme } from '../../../contexts/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { useState, useRef, useEffect } from 'react';
import { useNotifications } from '../../../hooks/useNotifications';
import NotificationDropdown from './NotificationDropdown';

export default function UserActions() {
    const { user, userProfile, signOut } = useAuth();
    const { isDark, toggleTheme } = useTheme();
    const navigate = useNavigate();
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

    const dropdownRef = useRef<HTMLDivElement>(null);
    const notifRef = useRef<HTMLDivElement>(null);

    const {
        notifications,
        unreadCount,
        loading,
        markAsRead,
        markAllAsRead,
        clearAll
    } = useNotifications();

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsProfileOpen(false);
            }
            if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
                setIsNotificationsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSignOut = async () => {
        await signOut();
        navigate('/login');
    };

    const displayName =
        userProfile?.full_name?.split(' ')[0] ||
        user?.user_metadata?.full_name?.split(' ')[0] ||
        'Usuário';

    const avatarInitial =
        userProfile?.full_name?.charAt(0).toUpperCase() ||
        user?.user_metadata?.full_name?.charAt(0).toUpperCase() ||
        user?.email?.charAt(0).toUpperCase() ||
        'U';

    const avatarUrl = userProfile?.avatar_url || user?.user_metadata?.avatar_url;

    return (
        <div className="nf-user-actions">
            {/* Theme Toggle (Light <-> Dark) */}
            <button
                type="button"
                onClick={toggleTheme}
                className="nf-icon-btn"
                title={isDark ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
                aria-label={isDark ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
            >
                <span className="nf-icon nf-icon--lg">
                    {isDark ? 'light_mode' : 'dark_mode'}
                </span>
            </button>

            {/* Notifications */}
            <div className="nf-user-actions__notif-wrap" ref={notifRef}>
                <button
                    type="button"
                    onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                    className={`nf-icon-btn ${isNotificationsOpen ? 'nf-icon-btn--active' : ''}`}
                    title="Notificações"
                >
                    <span className="nf-icon nf-icon--lg">
                        {unreadCount > 0 ? 'notifications_active' : 'notifications'}
                    </span>
                    {unreadCount > 0 && <span className="nf-user-actions__badge-dot" />}
                </button>

                {isNotificationsOpen && (
                    <NotificationDropdown
                        notifications={notifications}
                        loading={loading}
                        onClose={() => setIsNotificationsOpen(false)}
                        onMarkAsRead={markAsRead}
                        onMarkAllAsRead={markAllAsRead}
                        onClearAll={clearAll}
                    />
                )}
            </div>

            {/* Settings */}
            <button
                type="button"
                onClick={() => navigate('/settings')}
                className="nf-icon-btn"
                title="Configurações"
            >
                <span className="nf-icon nf-icon--lg">settings</span>
            </button>

            <div className="nf-user-actions__divider" />

            {/* Profile Dropdown */}
            <div className="nf-user-actions__profile-wrap" ref={dropdownRef}>
                <button
                    type="button"
                    onClick={() => setIsProfileOpen(!isProfileOpen)}
                    className={`nf-user-actions__profile-btn ${isProfileOpen ? 'nf-user-actions__profile-btn--open' : ''}`}
                >
                    <span className="nf-avatar nf-avatar--sm nf-avatar--bordered">
                        {avatarUrl ? (
                            <img src={avatarUrl} alt="Profile" className="nf-avatar__img" />
                        ) : (
                            avatarInitial
                        )}
                    </span>
                    <span className="nf-user-actions__name">{displayName}</span>
                    <span
                        className="nf-icon nf-icon--md"
                        style={{
                            transform: isProfileOpen ? 'rotate(180deg)' : 'none',
                            transition: 'transform 180ms ease',
                            color: 'var(--text-secondary)',
                        }}
                    >
                        expand_more
                    </span>
                </button>

                {isProfileOpen && (
                    <div className="nf-popover nf-user-actions__menu">
                        <div className="nf-user-actions__menu-header">
                            <p className="nf-user-actions__menu-name">
                                {userProfile?.full_name || user?.user_metadata?.full_name || 'Usuário'}
                            </p>
                            <p className="nf-user-actions__menu-email">{user?.email}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setIsProfileOpen(false);
                                navigate('/profile');
                            }}
                            className="nf-dropdown-item"
                        >
                            <span className="nf-icon nf-icon--md">person</span>
                            Meu Perfil
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setIsProfileOpen(false);
                                toggleTheme();
                            }}
                            className="nf-dropdown-item"
                        >
                            <span className="nf-icon nf-icon--md">
                                {isDark ? 'light_mode' : 'dark_mode'}
                            </span>
                            {isDark ? 'Tema Claro' : 'Tema Escuro'}
                        </button>
                        <button
                            type="button"
                            onClick={handleSignOut}
                            className="nf-dropdown-item nf-dropdown-item--danger"
                        >
                            <span className="nf-icon nf-icon--md">logout</span>
                            Sair
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
