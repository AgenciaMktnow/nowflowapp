import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

type ActiveTimer = {
    id: string;
    start_time: string;
    user_id: string;
    user?: {
        full_name: string;
        avatar_url?: string;
    };
    task: {
        id: string; // real ID
        task_number: number;
        title: string;
        project?: {
            name: string;
        };
        client?: {
            name: string;
        };
    };
};

interface LiveTimerWidgetProps {
    userIds?: string[];
    clientId?: string;
}

export default function LiveTimerWidget({ userIds, clientId }: LiveTimerWidgetProps) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [activeTimers, setActiveTimers] = useState<ActiveTimer[]>([]); // Array for multi-user
    const [elapsedSeconds, setElapsedSeconds] = useState<Record<string, number>>({});
    const [loading, setLoading] = useState(true);

    // Determine target User IDs (default to current user if empty/undefined)
    const targetUserIds = userIds && userIds.length > 0 ? userIds : (user?.id ? [user.id] : []);

    // Check if we are in "Single User View" (explicitly me, or just one user selected)
    // If multiple users selected, we use List Mode.
    const isMultiUser = targetUserIds.length > 1;

    useEffect(() => {
        if (targetUserIds.length > 0) {
            fetchActiveTimers();

            // Realtime subscription could be heavy for "All Users", but let's try strict filter
            const subscription = supabase
                .channel('time_logs_live_changes')
                .on('postgres_changes', {
                    event: '*',
                    schema: 'public',
                    table: 'time_logs',
                    filter: `end_time=is.null` // We listen to all active timers and filter in callback or refine filter? 
                    // Postgres filter IN (...) is not supported efficiently in realtime filters string syntax usually.
                    // Better to just refresh on ANY time_log change for safety or poll.
                    // Let's stick to polling active timers every minute + initial fetch, or simple refresh on events.
                }, () => {
                    fetchActiveTimers(); // Brute force refresh is safer than complex filter logic for now
                })
                .subscribe();

            return () => {
                subscription.unsubscribe();
            };
        }
    }, [JSON.stringify(targetUserIds), clientId]);

    useEffect(() => {
        let interval: any;
        if (activeTimers.length > 0) {
            const updateTime = () => {
                const now = new Date().getTime();
                const newSeconds: Record<string, number> = {};

                activeTimers.forEach(timer => {
                    const start = new Date(timer.start_time).getTime();
                    newSeconds[timer.id] = Math.floor((now - start) / 1000);
                });
                setElapsedSeconds(newSeconds);
            };

            updateTime(); // Immediate update
            interval = setInterval(updateTime, 1000);
        } else {
            setElapsedSeconds({});
        }

        return () => {
            if (interval) clearInterval(interval);
        };
    }, [activeTimers]);

    const fetchActiveTimers = async () => {
        try {
            const { data, error } = await supabase
                .from('time_logs')
                .select(`
                    id,
                    start_time,
                    user_id,
                    user:users (
                        full_name,
                        avatar_url
                    ),
                    task:tasks (
                        id,
                        task_number,
                        title,
                        project:projects(name),
                        client:clients(id, name)
                    )
                `)
                .in('user_id', targetUserIds)
                .is('end_time', null);

            if (error) throw error;

            // Client side filter
            const filteredData = (data as any[])?.filter((log: any) => {
                if (!log.task) return false;
                if (clientId && log.task.client?.id !== clientId) return false;
                return true;
            });

            setActiveTimers(filteredData || []);
        } catch (error) {
            console.error('Error fetching active timers:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleStopTimer = async (timerId: string, currentSeconds: number) => {
        try {
            const now = new Date();
            const { error } = await supabase
                .from('time_logs')
                .update({
                    end_time: now.toISOString(),
                    duration_seconds: currentSeconds
                })
                .eq('id', timerId);

            if (error) throw error;

            // Optimistic update
            setActiveTimers(prev => prev.filter(t => t.id !== timerId));
        } catch (error) {
            console.error('Error stopping timer:', error);
            alert('Erro ao parar o timer.');
        }
    };

    const formatTime = (totalSeconds: number) => {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    };

    if (loading) return null;

    // --- VIEW: Multi-User List ---
    if (isMultiUser) {
        if (activeTimers.length === 0) {
            return (
                <div className="nf-live-timer-empty nf-live-timer-empty--team">
                    <span className="material-symbols-outlined nf-live-timer-empty-icon">timer_off</span>
                    <p>Nenhum membro da equipe com timer ativo.</p>
                </div>
            );
        }

        return (
            <div className="nf-live-timer-team">
                <div className="nf-live-timer-team-header">
                    <h3>
                        <span className="material-symbols-outlined nf-live-timer-icon">timer</span>
                        Timers Ativos ({activeTimers.length})
                    </h3>
                </div>
                <div className="nf-live-timer-list">
                    {activeTimers.map(timer => (
                        <div key={timer.id} className="nf-live-timer-row">
                            <div className="nf-live-timer-person">
                                {timer.user?.avatar_url ? (
                                    <img src={timer.user.avatar_url} className="nf-live-timer-avatar" title={timer.user.full_name} />
                                ) : (
                                    <div className="nf-live-timer-avatar nf-live-timer-avatar--fallback" title={timer.user?.full_name}>
                                        {timer.user?.full_name?.charAt(0)}
                                    </div>
                                )}
                                <div className="nf-live-timer-task-copy">
                                    <div className="nf-live-timer-task-title">{timer.task.title}</div>
                                    <div className="nf-live-timer-task-meta">
                                        {timer.user?.full_name} • {timer.task.client?.name}
                                    </div>
                                </div>
                            </div>
                            <div className="nf-live-timer-row-actions">
                                <span className="nf-live-timer-row-clock">
                                    {formatTime(elapsedSeconds[timer.id] || 0)}
                                </span>
                                {/* Optional: Admin could stop other people's timers? Maybe strictly for now NO, or safely yes if admin. 
                                    Let's allow stopping for now as it's useful for managers. */}
                                <button
                                    onClick={() => handleStopTimer(timer.id, elapsedSeconds[timer.id] || 0)}
                                    className="nf-live-timer-stop nf-live-timer-stop--small"
                                    title="Parar Timer"
                                >
                                    <span className="material-symbols-outlined">stop_circle</span>
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    // --- VIEW: Single User (Big Timer) ---
    // If strict single user (targetUserIds has 1 item), we behave like original logic
    const activeTimer = activeTimers[0]; // Take first one found (should be only one per user ideally)

    if (!activeTimer) {
        return (
            <div className="nf-live-timer-empty">
                <div className="nf-live-timer-empty-badge">
                    <span className="material-symbols-outlined nf-live-timer-empty-icon">timer_off</span>
                </div>
                <div>
                    <h3>Nenhum timer ativo</h3>
                    <p>Selecione uma tarefa para começar a contar o tempo.</p>
                </div>
                <button
                    onClick={() => navigate('/dashboard')}
                    className="nf-live-timer-dashboard-link"
                >
                    Ir para Dashboard
                </button>
            </div>
        );
    }

    return (
        <div className="nf-live-timer-active">
            {/* Background Pulse Animation */}
            <div className="nf-live-timer-pulse" aria-hidden="true"></div>

            <div className="nf-live-timer-active-heading">
                <span className="nf-live-timer-running-badge">
                    <span className="nf-live-timer-running-dot"></span>
                    Em Andamento
                </span>
                <div className="nf-live-timer-clock">
                    {formatTime(elapsedSeconds[activeTimer.id] || 0)}
                </div>
            </div>

            <div className="nf-live-timer-active-task-wrap">
                <div
                    onClick={() => navigate(`/tasks/${activeTimer.task.task_number}`)}
                    className="nf-live-timer-active-task"
                >
                    <h3 className="nf-live-timer-active-title">
                        {activeTimer.task.title}
                    </h3>
                    <div className="nf-live-timer-active-meta">
                        {activeTimer.task.client && <span>{activeTimer.task.client.name}</span>}
                        {activeTimer.task.client && activeTimer.task.project && <span>•</span>}
                        {activeTimer.task.project && <span>{activeTimer.task.project.name}</span>}
                        <span>•</span>
                        <span className="nf-live-timer-task-number">#{activeTimer.task.task_number}</span>
                    </div>
                </div>
            </div>

            <div className="nf-live-timer-active-actions">
                <button
                    onClick={() => handleStopTimer(activeTimer.id, elapsedSeconds[activeTimer.id] || 0)}
                    className="nf-live-timer-stop"
                >
                    <span className="material-symbols-outlined fill-current">stop</span>
                    Parar
                </button>
            </div>
        </div>
    );
}
