import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';

type DayBar = {
    key: string;
    label: string;
    hours: number;
    isToday: boolean;
};

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function toLocalDateKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function ProductivityWidgetNew() {
    const { user } = useAuth();
    const { settings } = useSettings();

    const [period, setPeriod] = useState<'day' | 'week' | 'month'>('day');
    const [stats, setStats] = useState({
        focusTime: 0,
        tasksCompleted: 0,
    });
    const [chartBars, setChartBars] = useState<DayBar[]>([]);
    const [trend, setTrend] = useState<'up' | 'down' | 'neutral'>('neutral');

    const dailyGoalHours = useMemo(() => {
        const parsed = Number(settings?.daily_journey_hours ?? 8);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 8;
    }, [settings?.daily_journey_hours]);

    useEffect(() => {
        if (!user?.id) return;

        let cancelled = false;

        const fetchStats = async () => {
            try {
                const now = new Date();
                const periodStart = new Date(now);

                if (period === 'day') {
                    periodStart.setHours(0, 0, 0, 0);
                } else if (period === 'week') {
                    const day = periodStart.getDay();
                    const diff = periodStart.getDate() - day + (day === 0 ? -6 : 1);
                    periodStart.setDate(diff);
                    periodStart.setHours(0, 0, 0, 0);
                } else {
                    periodStart.setDate(1);
                    periodStart.setHours(0, 0, 0, 0);
                }

                // Always fetch at least the last 7 days for the mini-chart & trend
                const sevenDaysAgo = new Date(now);
                sevenDaysAgo.setDate(now.getDate() - 6);
                sevenDaysAgo.setHours(0, 0, 0, 0);

                const logsFetchStart = periodStart < sevenDaysAgo ? periodStart : sevenDaysAgo;
                const isoPeriodStart = periodStart.toISOString();
                const isoLogsStart = logsFetchStart.toISOString();

                const [logsRes, doneAssignedRes, doneParticipantRes] = await Promise.all([
                    supabase
                        .from('time_logs')
                        .select('duration_seconds, start_time, end_time')
                        .eq('user_id', user.id)
                        .gte('start_time', isoLogsStart),
                    supabase
                        .from('tasks')
                        .select('id')
                        .eq('assignee_id', user.id)
                        .eq('status', 'DONE')
                        .gte('completed_at', isoPeriodStart),
                    supabase
                        .from('task_assignees')
                        .select('task_id')
                        .eq('user_id', user.id)
                        .gte('completed_at', isoPeriodStart),
                ]);

                if (cancelled) return;

                const logs = logsRes.data || [];
                let periodSeconds = 0;
                const dailySecondsMap: Record<string, number> = {};

                logs.forEach((log) => {
                    if (!log.start_time) return;
                    const startDate = new Date(log.start_time);
                    const duration =
                        typeof log.duration_seconds === 'number' && log.duration_seconds > 0
                            ? log.duration_seconds
                            : !log.end_time
                                ? Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / 1000))
                                : 0;

                    if (startDate >= periodStart) {
                        periodSeconds += duration;
                    }

                    const key = toLocalDateKey(startDate);
                    dailySecondsMap[key] = (dailySecondsMap[key] || 0) + duration;
                });

                // Build rolling 7-day bars so "Hoje" never collapses into a single grey rectangle
                const todayKey = toLocalDateKey(now);
                const bars: DayBar[] = [];
                for (let offset = 6; offset >= 0; offset--) {
                    const d = new Date(now);
                    d.setDate(now.getDate() - offset);
                    const key = toLocalDateKey(d);
                    bars.push({
                        key,
                        label: WEEKDAY_SHORT[d.getDay()],
                        hours: (dailySecondsMap[key] || 0) / 3600,
                        isToday: key === todayKey,
                    });
                }

                // Compare recent 3 days vs previous 3 days for a meaningful trend
                const prevSum = bars.slice(1, 4).reduce((sum, b) => sum + b.hours, 0);
                const recentSum = bars.slice(4, 7).reduce((sum, b) => sum + b.hours, 0);
                if (recentSum > prevSum + 0.25) setTrend('up');
                else if (recentSum + 0.25 < prevSum) setTrend('down');
                else setTrend('neutral');

                // Deduplicate completed tasks across assignee_id and task_assignees.completed_at
                const completedIds = new Set<string>();
                (doneAssignedRes.data || []).forEach((row) => {
                    if (row.id) completedIds.add(row.id);
                });
                (doneParticipantRes.data || []).forEach((row) => {
                    if (row.task_id) completedIds.add(row.task_id);
                });

                setChartBars(bars);
                setStats({
                    focusTime: periodSeconds,
                    tasksCompleted: completedIds.size,
                });
            } catch (error) {
                console.error('Error fetching stats:', error);
            }
        };

        fetchStats();

        const handleTaskUpdated = () => fetchStats();
        window.addEventListener('taskUpdated', handleTaskUpdated);

        return () => {
            cancelled = true;
            window.removeEventListener('taskUpdated', handleTaskUpdated);
        };
    }, [user?.id, period]);

    const formatTime = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        return `${h}h ${m}m`;
    };

    const goalSeconds = useMemo(() => {
        if (period === 'day') return dailyGoalHours * 3600;
        if (period === 'week') return dailyGoalHours * 5 * 3600;
        return dailyGoalHours * 20 * 3600;
    }, [period, dailyGoalHours]);

    const progress = Math.min((stats.focusTime / goalSeconds) * 100, 100);
    const maxBarHours = Math.max(dailyGoalHours, ...chartBars.map((b) => b.hours), 1);

    return (
        <div className="nf-productivity">
            <div className="nf-productivity-glow" aria-hidden="true"></div>

            {/* HEADER */}
            <div className="nf-productivity-header">
                <div className="nf-productivity-heading">
                    <div className="nf-productivity-icon-wrap">
                        <span className="material-symbols-outlined nf-productivity-icon">
                            monitoring
                        </span>
                    </div>
                    <div>
                        <h3 className="nf-productivity-title">Produtividade</h3>
                        <p className="nf-productivity-subtitle">acompanhamento de foco</p>
                    </div>
                </div>

                {/* PERIOD SELECTOR */}
                <div className="nf-productivity-periods">
                    {(['day', 'week', 'month'] as const).map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setPeriod(p)}
                            className={`nf-productivity-period ${
                                period === p ? 'nf-productivity-period--active' : ''
                            }`}
                        >
                            {p === 'day' ? 'Hoje' : p === 'week' ? 'Semana' : 'Mês'}
                        </button>
                    ))}
                </div>
            </div>

            {/* MAIN METRICS */}
            <div className="nf-productivity-metrics">
                <div className="nf-productivity-metric">
                    <div className="nf-productivity-metric-label">Tempo focado</div>
                    <div className="nf-productivity-metric-value">{formatTime(stats.focusTime)}</div>
                </div>

                <div className="nf-productivity-metric">
                    <div className="nf-productivity-metric-label">Tarefas concluídas</div>
                    <div className="nf-productivity-metric-value">{stats.tasksCompleted}</div>
                </div>
            </div>

            {/* PROGRESS */}
            <div className="nf-productivity-progress">
                <div className="nf-productivity-progress-labels">
                    <span>Progresso da meta</span>
                    <span>{Math.round(progress)}%</span>
                </div>

                <div className="nf-productivity-progress-track">
                    <div
                        className="nf-productivity-progress-fill"
                        style={{ width: `${progress}%` }}
                    />
                </div>

                <div className="nf-productivity-progress-foot">
                    <span>{formatTime(stats.focusTime)}</span>
                    <span>meta {formatTime(goalSeconds)}</span>
                </div>
            </div>

            {/* TREND */}
            <div className="nf-productivity-trend-row">
                <span className="nf-productivity-trend-label">tendência (7 dias)</span>
                <span className={`nf-productivity-trend nf-productivity-trend--${trend}`}>
                    {trend === 'up' && '▲ Crescendo'}
                    {trend === 'down' && '▼ Queda'}
                    {trend === 'neutral' && 'Estável'}
                </span>
            </div>

            {/* 7-DAY BAR GRAPH */}
            <div className="nf-productivity-chart">
                {chartBars.map((bar) => {
                    const heightPct = bar.hours > 0 ? Math.max((bar.hours / maxBarHours) * 100, 10) : 6;
                    return (
                        <div key={bar.key} className="nf-productivity-bar-col">
                            <div className="nf-productivity-bar-slot">
                                <div
                                    title={`${bar.label}: ${bar.hours.toFixed(1)}h`}
                                    className={`nf-productivity-bar ${bar.isToday ? 'nf-productivity-bar--today' : ''} ${bar.hours === 0 ? 'nf-productivity-bar--empty' : ''}`}
                                    style={{ height: `${Math.min(heightPct, 100)}%` }}
                                />
                            </div>
                            <span className={`nf-productivity-bar-label ${bar.isToday ? 'nf-productivity-bar-label--today' : ''}`}>
                                {bar.label}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
