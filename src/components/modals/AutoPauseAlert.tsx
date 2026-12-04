import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

export default function AutoPauseAlert() {
    const { userProfile } = useAuth();
    const navigate = useNavigate();
    const [alertLog, setAlertLog] = useState<any | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (userProfile?.id) {
            checkStatus();
        }
    }, [userProfile?.id]);

    const checkStatus = async () => {
        try {
            const { data, error } = await supabase.rpc('check_auto_pause_status', {
                p_user_id: userProfile?.id
            });

            if (data && !error) {
                setAlertLog(data);
            }
        } catch (error) {
            console.error('Error checking auto-pause status:', error);
        }
    };

    const handleDismiss = async () => {
        if (!alertLog) return;
        setIsLoading(true);
        try {
            // First dismiss the alert in backend
            // For now we just update the local state or call a dismiss RPC if we implemented it
            // The logic in migration was "update alert_dismissed = true" or similar.
            // Let's assume we do a local dismiss visually, but ideally we should flag it in DB so it doesn't reappear on refresh.

            // Implementing DB update directly for simplicity as per migration plan
            await supabase.from('time_logs')
                .update({ alert_dismissed: true } as any)
                .eq('id', alertLog.id);

            setAlertLog(null);
        } catch (error) {
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleAdjust = async () => {
        await handleDismiss(); // Dismiss alert first
        if (alertLog?.task_id) {
            navigate(`/tasks/${alertLog.task_id}`);
        }
    };

    if (!alertLog) return null;

    return (
        <div className="nf-auto-pause-overlay">
            <div className="nf-auto-pause-dialog">
                {/* Header */}
                <div className="nf-auto-pause-header">
                    <div className="nf-auto-pause-accent" aria-hidden="true"></div>
                    <h3 className="nf-auto-pause-title">
                        <div className="nf-auto-pause-title-icon">
                            <span className="material-symbols-outlined">timer_pause</span>
                        </div>
                        Timer Pausado
                    </h3>
                </div>

                {/* Body */}
                <div className="nf-auto-pause-body">
                    <p className="nf-auto-pause-description">
                        O sistema detectou uma atividade excessivamente longa e pausou seu timer automaticamente para manter a precisão dos registros.
                    </p>

                    <div className="nf-auto-pause-total" onClick={handleAdjust}>
                        <div className="nf-auto-pause-total-copy">
                            <span className="nf-auto-pause-total-label">Total Registrado</span>
                            <span className="nf-auto-pause-total-value">
                                {Math.floor((alertLog.duration_seconds || 0) / 3600)}h {Math.floor(((alertLog.duration_seconds || 0) % 3600) / 60)}m
                            </span>
                        </div>
                        <span className="material-symbols-outlined nf-auto-pause-arrow">arrow_forward</span>
                    </div>

                    <p className="nf-auto-pause-hint">
                        * Recomendamos revisar este lançamento.
                    </p>
                </div>

                {/* Footer */}
                <div className="nf-auto-pause-footer">
                    <button
                        onClick={handleDismiss}
                        disabled={isLoading}
                        className="nf-auto-pause-dismiss"
                    >
                        Entendido
                    </button>
                    <button
                        onClick={handleAdjust}
                        disabled={isLoading}
                        className="nf-auto-pause-adjust"
                    >
                        <span className="material-symbols-outlined nf-auto-pause-edit-icon">edit</span>
                        Ajustar Tempo
                    </button>
                </div>
            </div>
        </div>
    );
}
