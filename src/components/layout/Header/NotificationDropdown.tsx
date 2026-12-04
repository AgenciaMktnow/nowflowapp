import { useNavigate } from 'react-router-dom';
import { type Notification } from '../../../services/notification.service';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface NotificationDropdownProps {
    notifications: Notification[];
    onClose: () => void;
    onMarkAsRead: (id: string) => void;
    onMarkAllAsRead: () => void;
    onClearAll: () => void;
    loading: boolean;
}

export default function NotificationDropdown({
    notifications,
    onClose,
    onMarkAsRead,
    onMarkAllAsRead,
    onClearAll,
    loading
}: NotificationDropdownProps) {
    const navigate = useNavigate();

    const handleClick = (notification: Notification) => {
        if (!notification.is_read) {
            onMarkAsRead(notification.id);
        }
        if (notification.task) {
            let targetUrl = `/tasks/${notification.task.task_number}`;

            if (['COMMENT', 'MENTION', 'MOVEMENT'].includes(notification.type)) {
                targetUrl += `?tab=comments`;
            }

            navigate(targetUrl);
            onClose();
        } else if (notification.task_id) {
            navigate(`/tasks/${notification.task_id}`);
            onClose();
        }
    };

    const getIcon = (type: string) => {
        switch (type) {
            case 'ASSIGNMENT': return 'assignment_ind';
            case 'MOVEMENT': return 'arrow_forward';
            case 'COMMENT': return 'chat_bubble';
            case 'MENTION': return 'alternate_email';
            default: return 'notifications';
        }
    };

    const getBadgeStyle = (type: string): React.CSSProperties => {
        switch (type) {
            case 'ASSIGNMENT':
                return { color: 'var(--status-info)', backgroundColor: 'var(--status-info-bg)' };
            case 'MOVEMENT':
                return { color: 'var(--status-success)', backgroundColor: 'var(--status-success-bg)' };
            case 'COMMENT':
                return { color: 'var(--status-warning)', backgroundColor: 'var(--status-warning-bg)' };
            case 'MENTION':
                return { color: 'var(--status-danger)', backgroundColor: 'var(--status-danger-bg)' };
            default:
                return { color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface-hover)' };
        }
    };

    return (
        <div className="nf-popover nf-notif-panel">
            {/* Header */}
            <div className="nf-notif-panel__header">
                <h3 className="nf-notif-panel__title">Notificações</h3>
                <div className="nf-notif-panel__actions">
                    {notifications.length > 0 && (
                        <button
                            type="button"
                            onClick={onClearAll}
                            className="nf-notif-panel__action-btn"
                            title="Limpar todas as notificações"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                            <span className="nf-icon nf-icon--xs">delete</span>
                            Limpar
                        </button>
                    )}
                    {notifications.some(n => !n.is_read) && (
                        <button
                            type="button"
                            onClick={onMarkAllAsRead}
                            className="nf-notif-panel__action-btn"
                            style={{ color: 'var(--text-primary)' }}
                        >
                            Marcar lidas
                        </button>
                    )}
                </div>
            </div>

            {/* List */}
            <div className="nf-notif-panel__list">
                {loading ? (
                    <div className="nf-empty-state" style={{ padding: '32px 16px', fontSize: '12px' }}>
                        Carregando...
                    </div>
                ) : notifications.length === 0 ? (
                    <div className="nf-empty-state" style={{ padding: '36px 16px', fontSize: '12px' }}>
                        <span className="nf-icon nf-icon--xl" style={{ opacity: 0.45 }}>
                            notifications_off
                        </span>
                        <p style={{ margin: 0 }}>Nenhuma notificação recente.</p>
                    </div>
                ) : (
                    notifications.map(notification => (
                        <button
                            key={notification.id}
                            type="button"
                            onClick={() => handleClick(notification)}
                            className={`nf-notif-item ${!notification.is_read ? 'nf-notif-item--unread' : ''}`}
                            style={{ width: '100%', borderLeft: 'none', borderRight: 'none', borderTop: 'none', textAlign: 'left', background: notification.is_read ? 'transparent' : undefined }}
                        >
                            <div
                                style={{
                                    ...getBadgeStyle(notification.type),
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '9999px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}
                            >
                                <span className="nf-icon nf-icon--sm">{getIcon(notification.type)}</span>
                            </div>
                            <div className="nf-notif-item__body">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                                    <p className="nf-notif-item__title" style={{ fontWeight: notification.is_read ? 500 : 700 }}>
                                        {notification.title}
                                    </p>
                                    {!notification.is_read && <span className="nf-notif-item__dot" />}
                                </div>
                                <p className="nf-notif-item__message">{notification.message}</p>
                                <p className="nf-notif-item__time" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <span className="nf-icon" style={{ fontSize: '12px' }}>schedule</span>
                                    {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: ptBR })}
                                </p>
                            </div>
                        </button>
                    ))
                )}
            </div>

            {/* Footer */}
            <div
                style={{
                    padding: '8px 12px',
                    borderTop: '1px solid var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-subtle)',
                    textAlign: 'center',
                    fontSize: '11px',
                    color: 'var(--text-muted)',
                }}
            >
                NowFlow Notificações
            </div>
        </div>
    );
}
