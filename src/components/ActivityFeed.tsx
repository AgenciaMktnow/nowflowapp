import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

import UserAvatar from './common/UserAvatar';

type Activity = {
    id: string;
    action_type: string;
    details: any;
    created_at: string;
    user: {
        full_name: string;
        avatar_url?: string;
    } | {
        full_name: string;
        avatar_url?: string;
    }[];
};

type ActivityFeedProps = {
    taskId: string;
};

// Helper for time ago
const timeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (seconds < 60) return 'agora';

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `há ${minutes}m`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `há ${hours}h`;

    const days = Math.floor(hours / 24);
    if (days < 30) return `há ${days}d`;

    return date.toLocaleDateString('pt-BR');
};

export default function ActivityFeed({ taskId }: ActivityFeedProps) {
    const [activities, setActivities] = useState<Activity[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchActivities();

        const subscription = supabase
            .channel(`activity_feed_${taskId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'task_activities',
                filter: `task_id=eq.${taskId}`
            }, () => {
                fetchActivities();
            })
            .subscribe();

        return () => {
            subscription.unsubscribe();
        };
    }, [taskId]);

    const fetchActivities = async () => {
        try {
            const { data, error } = await supabase
                .from('task_activities')
                .select(`
                    id,
                    action_type,
                    details,
                    created_at,
                    user:users(full_name, avatar_url)
                `)
                .eq('task_id', taskId)
                .order('created_at', { ascending: false });

            if (error) throw error;
            setActivities(data as unknown as Activity[] || []);
        } catch (error) {
            console.error('Error fetching activities:', error);
        } finally {
            setLoading(false);
        }
    };

    const getActivityIcon = (type: string) => {
        switch (type) {
            case 'STATUS_CHANGE': return 'swap_horiz';
            case 'TIMER_START': return 'play_arrow';
            case 'TIMER_STOP': return 'stop';
            case 'ATTACHMENT_ADD': return 'attach_file';
            case 'ATTACHMENT_REMOVE': return 'delete';
            case 'COMMENT': return 'chat_bubble_outline';
            case 'ASSIGNEE_CHANGE': return 'person_add';
            case 'ASSIGNED': return 'person_add';
            case 'UNASSIGNED': return 'person_remove';
            case 'CHECKLIST_COMPLETE': return 'check_box';
            case 'CHECKLIST_UNCOMPLETE': return 'check_box_outline_blank';
            case 'RETURN_TASK': return 'replay';
            case 'HANDOVER': return 'keyboard_return';
            case 'PRIORITY_CHANGE': return 'priority_high';
            case 'DUE_DATE_CHANGE': return 'event';
            case 'MY_PART': return 'handshake';
            case 'REOPENED': return 'restart_alt';
            case 'CREATED': return 'add_circle';
            default: return 'info';
        }
    };

    const getActivityColor = (type: string) => {
        switch (type) {
            case 'STATUS_CHANGE': return 'nf-activity-icon--info';
            case 'TIMER_START': return 'nf-activity-icon--success';
            case 'TIMER_STOP': return 'nf-activity-icon--warning';
            case 'ATTACHMENT_ADD': return 'nf-activity-icon--purple';
            case 'RETURN_TASK': return 'nf-activity-icon--danger';
            case 'REOPENED': return 'nf-activity-icon--purple';
            case 'MY_PART': return 'nf-activity-icon--success';
            default: return 'nf-activity-icon--neutral';
        }
    };

    const getUserDetails = (user: Activity['user']) => {
        if (Array.isArray(user)) {
            return user[0] || { full_name: 'Usuário Removido' };
        }
        return user || { full_name: 'Usuário Removido' };
    };

    const getMessage = (activity: Activity) => {
        const { action_type, details } = activity;
        if (action_type === 'STATUS_CHANGE') return `Moveu de ${details.from} para ${details.to}`;
        if (action_type === 'COMMENT') return 'Comentou na tarefa';
        if (action_type === 'ASSIGNED') return `Atribuiu a ${details.assigned_to}`;
        if (action_type === 'UNASSIGNED') return `Removeu ${details.removed_user}`;
        if (action_type === 'CHECKLIST_COMPLETE') return `Concluiu "${details.content_snippet}"`;
        if (action_type === 'REOPENED') return 'Reabriu a tarefa';
        if (action_type === 'MY_PART') return details.status === 'delivered' ? 'Entregou a parte dele' : 'Cancelou a entrega';
        return details?.content_snippet || details?.content || 'Realizou uma ação';
    };

    if (loading) return <div className="text-center py-4 text-text-muted-dark text-xs">Carregando atividades...</div>;

    if (activities.length === 0) return <div className="text-center py-4 text-text-muted-dark text-xs">Nenhuma atividade recente.</div>;

    return (
        <div className="nf-activity-feed">
            <h3 className="text-xs font-bold text-text-muted-dark uppercase tracking-wider mb-2">Atividade Recente</h3>
            <div className="nf-activity-list nf-activity-feed-scroll">
                <div className="nf-activity-timeline"></div>

                {activities.map((activity) => {
                    const user = getUserDetails(activity.user);
                    return (
                        <div key={activity.id} className="nf-activity-feed-item">
                            {/* Avatar */}
                            <UserAvatar
                                user={user}
                                size="md" // size-8 = 32px (md)
                                className="border-2 border-background-dark text-text-muted-dark bg-surface-dark font-bold shrink-0"
                            />

                            <div className="nf-activity-feed-card">
                                <div className="nf-activity-feed-header">
                                    <span className={`material-symbols-outlined text-[16px] p-1 rounded-full ${getActivityColor(activity.action_type)}`}>
                                        {getActivityIcon(activity.action_type)}
                                    </span>
                                    <span className="nf-activity-feed-name">
                                        {user?.full_name || 'Usuário Removido'}
                                    </span>
                                    <span className="nf-activity-feed-message">
                                        {getMessage(activity)}
                                    </span>
                                </div>
                                <div className="nf-activity-feed-date">
                                    {timeAgo(activity.created_at)}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
