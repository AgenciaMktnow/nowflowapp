import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

interface PerformancePanelProps {
    userIds?: string[];
    clientId?: string;
    startDate?: Date;
    endDate?: Date;
}

export default function PerformancePanel({ userIds, clientId, startDate, endDate }: PerformancePanelProps) {
    const { user } = useAuth();
    const [stats, setStats] = useState<{ client: string, color: string, percentage: number, hours: number }[]>([]);
    const [totalHours, setTotalHours] = useState(0);

    const targetUserIds = userIds && userIds.length > 0 ? userIds : (user?.id ? [user.id] : []);

    useEffect(() => {
        if (targetUserIds.length > 0) {
            fetchStats();
        } else {
            setStats([]);
            setTotalHours(0);
        }
    }, [targetUserIds.join(','), clientId, startDate?.toISOString(), endDate?.toISOString()]);

    const fetchStats = async () => {
        if (!startDate || !endDate) return;

        try {
            const startQuery = new Date(startDate);
            startQuery.setHours(0, 0, 0, 0);

            const endQuery = new Date(endDate);
            endQuery.setDate(endQuery.getDate() + 1);
            endQuery.setHours(0, 0, 0, 0);

            const { data, error } = await supabase
                .from('time_logs')
                .select(`
                    duration_seconds,
                    task:tasks (
                        client_id,
                        client:clients(id, name),
                        project:projects(
                            client:clients(id, name)
                        )
                    )
                `)
                .in('user_id', targetUserIds)
                .gte('start_time', startQuery.toISOString())
                .lt('start_time', endQuery.toISOString())
                .not('duration_seconds', 'is', null);

            if (error) throw error;

            if (data) {
                const filteredData = data.filter((log: any) => {
                    if (!log.task) return false;

                    if (
                        clientId &&
                        log.task?.client?.id !== clientId &&
                        log.task?.project?.client?.id !== clientId
                    ) return false;

                    return true;
                });

                const clientMap: Record<string, number> = {};
                let total = 0;

                filteredData.forEach((log: any) => {
                    const clientName =
                        log.task?.client?.name ||
                        log.task?.project?.client?.name ||
                        'Sem Cliente';

                    const seconds = Number(log.duration_seconds || 0);
                    clientMap[clientName] = (clientMap[clientName] || 0) + seconds;
                    total += seconds;
                });

                const COLORS = ['#13EC5B', '#3B82F6', '#A855F7', '#F59E0B', '#EF4444', '#EC4899'];

                const result = Object.entries(clientMap)
                    .map(([client, seconds], idx) => ({
                        client,
                        hours: seconds / 3600,
                        percentage: total > 0 ? (seconds / total) * 100 : 0,
                        color: COLORS[idx % COLORS.length]
                    }))
                    .sort((a, b) => b.percentage - a.percentage);

                setStats(result);
                setTotalHours(total / 3600);
            }

        } catch (error) {
            console.error('Error fetching stats:', error);
        }
    };

    // Construct conic-gradient for the pie chart
    let cumulative = 0;

    const segments = stats.map(stat => {
        const start = cumulative;
        cumulative += stat.percentage;
        return `${stat.color} ${start}% ${cumulative}%`;
    });

    const finalGradient =
        segments.length > 0
            ? `conic-gradient(${segments.join(', ')})`
            : 'conic-gradient(#2a2a2a 0% 100%)';

    return (
        <>
            <div className="nf-performance-panel">
                <h3 className="nf-performance-title">
                    <span className="material-symbols-outlined nf-performance-icon">pie_chart</span>
                    Distribuição por Cliente
                </h3>

                <div className="nf-performance-content">
                    {/* Donut Chart */}
                    <div
                        className="nf-performance-donut"
                        style={{
                            background: finalGradient,
                            backgroundColor: 'var(--bg-surface-active)'
                        }}
                    >
                        <div className="nf-performance-donut-center">
                            <span className="nf-performance-total">{totalHours.toFixed(1)}h</span>
                            <span className="nf-performance-caption">Período Selecionado</span>
                        </div>
                    </div>

                    {/* Legend */}
                    <div className="nf-performance-legend">
                        {stats.map(stat => (
                            <div
                                key={stat.client}
                                className="nf-performance-legend-row"
                            >
                                <div className="nf-performance-client">
                                    <span className="nf-performance-client-swatch" style={{ backgroundColor: stat.color }}></span>
                                    <span className="nf-performance-client-name" title={stat.client}>{stat.client}</span>
                                </div>
                                <span className="nf-performance-percentage">{Math.round(stat.percentage)}%</span>
                            </div>
                        ))}
                        {stats.length === 0 && (
                            <div className="nf-performance-empty">Nenhum dado encontrado para o período selecionado</div>
                        )}
                    </div>
                </div>
            </div>

            <div className="nf-performance-goals">
                <span className="material-symbols-outlined nf-performance-goals-icon">emoji_events</span>
                <h3>Metas Semanais</h3>
                <p>Em breve você poderá definir metas de horas.</p>
            </div>
        </>
    );
}
