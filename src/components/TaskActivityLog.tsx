import { useEffect, useState } from 'react';
import UserAvatar from './common/UserAvatar';
import { supabase } from '../lib/supabase';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Activity {
    id: string;
    task_id: string;
    user_id: string;
    action_type: string;
    details: any;
    created_at: string;
    user?: {
        full_name: string;
        avatar_url: string;
        email: string;
    };
}

interface TaskActivityLogProps {
    taskId: string;
}

const TaskActivityLog = ({ taskId }: TaskActivityLogProps) => {
    const [activities, setActivities] = useState<Activity[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchActivities();

        // Realtime subscription
        const channel = supabase
            .channel(`activities-${taskId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'task_activities',
                    filter: `task_id=eq.${taskId}`
                },
                (_payload) => {
                    // Optimistic update or just refetch. For simplest consistent user join, refetch is safer, but let's try to just insert if we can fetch user?
                    // Refetch is easiest to get relations.
                    fetchActivities();
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [taskId]);

    const fetchActivities = async () => {
        try {
            const { data, error } = await supabase
                .from('task_activities')
                .select(`
                    *,
                    user:users(full_name, avatar_url, email)
                `)
                .eq('task_id', taskId)
                .order('created_at', { ascending: false });

            if (error) throw error;
            setActivities(data || []);
        } catch (error) {
            console.error('Error fetching activities:', error);
        } finally {
            setLoading(false);
        }
    };

    const formatMessage = (activity: Activity) => {
        const { action_type, details, user } = activity;
        const actorName = user?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || 'Sistema';

        switch (action_type) {
            case 'CREATED':
                return <span className="nf-task-log-message"><b>{actorName}</b> criou a tarefa.</span>;
            case 'STATUS_CHANGE':
                if (details.from && details.to) {
                    const statusLabels: Record<string, string> = {
                        'TODO': 'A Fazer',
                        'IN_PROGRESS': 'Em Andamento',
                        'WAITING_CLIENT': 'Em Revisão',
                        'REVIEW': 'Em Revisão',
                        'DONE': 'Concluído',
                        'BACKLOG': 'Backlog',
                        'CANCELED': 'Cancelado'
                    };
                    const fromLabel = statusLabels[details.from] || details.from;
                    const toLabel = statusLabels[details.to] || details.to;

                    return (
                        <span className="nf-task-log-message">
                            <b>{actorName}</b> moveu de <span className="nf-task-log-status">{fromLabel}</span> para <span className="nf-task-log-status">{toLabel}</span>
                        </span>
                    );
                }
                // Fallback for legacy logs
                let fallbackContent = details.content_snippet || 'alterou o status';

                // Translate codes in string if present
                const statusLabels: Record<string, string> = {
                    'TODO': 'A Fazer',
                    'IN_PROGRESS': 'Em Andamento',
                    'WAITING_CLIENT': 'Em Revisão',
                    'REVIEW': 'Em Revisão',
                    'DONE': 'Concluído',
                    'BACKLOG': 'Backlog',
                    'CANCELED': 'Cancelado'
                };

                // Replace known codes
                Object.keys(statusLabels).forEach(key => {
                    fallbackContent = fallbackContent.replace(new RegExp(`\\b${key}\\b`, 'g'), statusLabels[key]);
                });

                fallbackContent = fallbackContent.replace('moveu a tarefa para', 'alterou o status para');

                return <span className="nf-task-log-message"><b>{actorName}</b> {fallbackContent}.</span>;
            case 'ASSIGNED':
                return <span className="nf-task-log-message"><b>{actorName}</b> adicionou <b>{details.assigned_to?.split(' ')[0]}</b> como responsável.</span>;
            case 'UNASSIGNED':
                return <span className="nf-task-log-message"><b>{actorName}</b> removeu <b>{details.removed_user?.split(' ')[0]}</b> dos responsáveis.</span>;
            case 'MY_PART':
                if (details.status === 'delivered') {
                    return <span className="nf-task-log-message nf-task-log-message--success"><b>{actorName}</b> entregou a parte dele. ✋</span>;
                } else {
                    return <span className="nf-task-log-message nf-task-log-message--warning"><b>{actorName}</b> cancelou a entrega.</span>;
                }
            case 'REOPENED':
                return <span className="nf-task-log-message nf-task-log-message--review"><b>{actorName}</b> reabriu a tarefa! 🔄</span>;

            // --- NEW ACTIONS ---
            case 'CHECKLIST_COMPLETE':
                return <span className="nf-task-log-message"><b>{actorName}</b> marcou <i>"{details.content_snippet}"</i> como feito.</span>;
            case 'CHECKLIST_UNCOMPLETE':
                return <span className="nf-task-log-message"><b>{actorName}</b> desmarcou <i>"{details.content_snippet}"</i>.</span>;
            case 'ATTACHMENT_ADD':
                return <span className="nf-task-log-message"><b>{actorName}</b> anexou um arquivo. 📎</span>;
            case 'ATTACHMENT_REMOVE':
                return <span className="nf-task-log-message"><b>{actorName}</b> removeu um anexo.</span>;
            case 'PRIORITY_CHANGE':
                return <span className="nf-task-log-message"><b>{actorName}</b> alterou a prioridade para <b>{details.content_snippet}</b>.</span>;
            case 'DUE_DATE_CHANGE':
                return <span className="nf-task-log-message"><b>{actorName}</b> alterou o prazo para <b>{details.content_snippet}</b>.</span>;
            case 'RETURN_TASK':
                return <span className="nf-task-log-message nf-task-log-message--danger"><b>{actorName}</b> devolveu e tarefa. Motivo: "{details.content_snippet || 'Não informado'}"</span>;
            case 'COMMENT':
                return <span className="nf-task-log-message"><b>{actorName}</b> comentou na tarefa.</span>;
            default:
                // Fallback for legacy "SYSTEM_LEGACY" or unknown types
                if (action_type === 'SYSTEM_LEGACY') return <span className="nf-task-log-message nf-task-log-message--muted"><b>{actorName}</b> realizou uma ação (sistema).</span>;
                return <span className="nf-task-log-message"><b>{actorName}</b> realizou uma ação ({action_type}).</span>;
        }
    };



    if (loading) return <div className="nf-task-log-state">Carregando histórico...</div>;

    if (activities.length === 0) return <div className="nf-task-log-state nf-task-log-state--empty">Nenhuma atividade registrada ainda.</div>;

    return (
        <div className="nf-activity-list">
            {activities.map((activity) => (
                <div key={activity.id} className="nf-activity-item">
                    {/* Timeline Dot */}
                    <div className={`nf-activity-icon ${activity.action_type === 'MY_PART' ? 'nf-activity-icon--success' : activity.action_type === 'REOPENED' ? 'nf-activity-icon--purple' : activity.action_type === 'CREATED' ? 'nf-activity-icon--primary' : ''}`}></div>

                    {/* Content */}
                    <div className="nf-activity-body">
                        <div className="nf-task-log-message-row">
                            {/* Avatar */}
                            <UserAvatar
                                user={activity.user}
                                size={20}
                                className="nf-task-log-avatar"
                            />

                            {/* Message */}
                            <div className="nf-activity-message">
                                {formatMessage(activity)}
                            </div>
                        </div>

                        {/* Timestamp */}
                        <span className="nf-task-log-timestamp">
                            {formatDistanceToNow(new Date(activity.created_at), { addSuffix: true, locale: ptBR })}
                        </span>
                    </div>
                </div>
            ))}
        </div>
    );
};

export default TaskActivityLog;
