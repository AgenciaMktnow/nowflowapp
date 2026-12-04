import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';

export default function BroadcastReceiver() {
    useEffect(() => {
        const channel = supabase
            .channel('public:system_announcements')
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'system_announcements',
                    filter: 'is_active=eq.true'
                },
                (payload: any) => {
                    const { title, message, type } = payload.new;

                    const accentVar =
                        type === 'warning'
                            ? 'var(--status-warning)'
                            : type === 'error'
                                ? 'var(--status-danger)'
                                : type === 'success'
                                    ? 'var(--status-success)'
                                    : 'var(--status-info)';

                    const bgVar =
                        type === 'warning'
                            ? 'var(--status-warning-bg)'
                            : type === 'error'
                                ? 'var(--status-danger-bg)'
                                : type === 'success'
                                    ? 'var(--status-success-bg)'
                                    : 'var(--status-info-bg)';

                    const borderVar =
                        type === 'warning'
                            ? 'var(--status-warning-border)'
                            : type === 'error'
                                ? 'var(--status-danger-border)'
                                : type === 'success'
                                    ? 'var(--status-success-border)'
                                    : 'var(--status-info-border)';

                    toast.custom(
                        (t) => (
                            <div
                                className="nf-card nf-broadcast-card"
                                style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: '12px',
                                    position: 'relative',
                                    borderColor: borderVar,
                                    boxShadow: 'var(--shadow-lg)',
                                }}
                            >
                                <div
                                    style={{
                                        padding: '8px',
                                        borderRadius: 'var(--radius-md)',
                                        backgroundColor: bgVar,
                                        color: accentVar,
                                        flexShrink: 0,
                                    }}
                                >
                                    <span className="nf-icon nf-icon--lg">
                                        {type === 'warning'
                                            ? 'warning'
                                            : type === 'error'
                                                ? 'error'
                                                : type === 'success'
                                                    ? 'check_circle'
                                                    : 'campaign'}
                                    </span>
                                </div>

                                <div style={{ flex: 1, minWidth: 0, paddingRight: '24px' }}>
                                    <h3
                                        style={{
                                            margin: '0 0 4px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.05em',
                                            color: accentVar,
                                        }}
                                    >
                                        {title}
                                    </h3>
                                    <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5, color: 'var(--text-primary)' }}>
                                        {message}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => toast.dismiss(t)}
                                    className="nf-icon-btn"
                                    style={{ position: 'absolute', top: '8px', right: '8px', width: '28px', height: '28px' }}
                                >
                                    <span className="nf-icon nf-icon--sm">close</span>
                                </button>
                            </div>
                        ),
                        {
                            duration: 10000,
                            position: 'top-center',
                        }
                    );
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    return null;
}
