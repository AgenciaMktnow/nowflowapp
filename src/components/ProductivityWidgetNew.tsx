import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export function ProductivityWidgetNew() {

    const { user } = useAuth();

    const [period, setPeriod] = useState<'day' | 'week' | 'month'>('day');

    const [stats, setStats] = useState({
        focusTime: 0,
        tasksCompleted: 0
    });

    const [weeklyData, setWeeklyData] = useState<number[]>([]);
    const [trend, setTrend] = useState<'up' | 'down' | 'neutral'>('neutral');

    useEffect(() => {
        if (user) fetchStats();
    }, [user, period]);

    const fetchStats = async () => {

        try {

            let startDate = new Date();

            if (period === 'day') {

                startDate.setHours(0,0,0,0);

            } else if (period === 'week') {

                const day = startDate.getDay();
                const diff = startDate.getDate() - day + (day === 0 ? -6 : 1);
                startDate.setDate(diff);
                startDate.setHours(0,0,0,0);

            } else {

                startDate.setDate(1);
                startDate.setHours(0,0,0,0);

            }

            const isoStart = startDate.toISOString();

            if (!user?.id) return;

            const { data: logs } = await supabase
                .from('time_logs')
                .select('duration_seconds,start_time')
                .eq('user_id', user.id)
                .gte('start_time', isoStart);

            const totalSeconds =
                logs?.reduce((acc, curr) =>
                    acc + (curr.duration_seconds || 0), 0) ?? 0;

            const { count } = await supabase
                .from('tasks')
                .select('*', { count:'exact', head:true })
                .eq('assignee_id', user.id)
                .eq('status', 'DONE')
                .gte('completed_at', isoStart);

            const weekMap: Record<string, number> = {};

            logs?.forEach((log) => {

                const day = new Date(log.start_time).toLocaleDateString();

                weekMap[day] =
                    (weekMap[day] || 0) + log.duration_seconds;

            });

            const weekArray =
                Object.values(weekMap).map(s => s / 3600);

            setWeeklyData(weekArray);

            if (weekArray.length > 1) {

                const last = weekArray[weekArray.length - 1];
                const prev = weekArray[weekArray.length - 2];

                if (last > prev) setTrend('up');
                else if (last < prev) setTrend('down');
                else setTrend('neutral');

            }

            setStats({
                focusTime: totalSeconds,
                tasksCompleted: count ?? 0
            });

        }

        catch (error) {
            console.error('Error fetching stats:', error);
        }

    };

    const formatTime = (seconds:number) => {

        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);

        return `${h}h ${m}m`;

    };

    const getGoalSeconds = () => {

        if (period === 'day') return 8 * 3600;
        if (period === 'week') return 40 * 3600;
        return 160 * 3600;

    };

    const progress =
        Math.min((stats.focusTime / getGoalSeconds()) * 100, 100);

    return (

        <div className="nf-productivity">

            {/* Glow effect */}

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

                        <h3 className="nf-productivity-title">
                            Produtividade
                        </h3>

                        <p className="nf-productivity-subtitle">
                            acompanhamento de foco
                        </p>

                    </div>

                </div>

                {/* PERIOD SELECTOR */}

                <div className="nf-productivity-periods">

                    {(['day','week','month'] as const).map((p)=>(

                        <button
                            key={p}
                            onClick={()=>setPeriod(p)}
                            className={`nf-productivity-period ${
                                period===p
                                ?'nf-productivity-period--active'
                                :''
                            }`}
                        >
                            {p==='day'?'Hoje':p==='week'?'Semana':'Mês'}
                        </button>

                    ))}

                </div>

            </div>

            {/* MAIN METRICS */}

            <div className="nf-productivity-metrics">

                <div className="nf-productivity-metric">

                    <div className="nf-productivity-metric-label">
                        Tempo focado
                    </div>

                    <div className="nf-productivity-metric-value">
                        {formatTime(stats.focusTime)}
                    </div>

                </div>

                <div className="nf-productivity-metric">

                    <div className="nf-productivity-metric-label">
                        Tarefas concluídas
                    </div>

                    <div className="nf-productivity-metric-value">
                        {stats.tasksCompleted}
                    </div>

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
                        style={{ width:`${progress}%` }}
                    />

                </div>

                <div className="nf-productivity-progress-foot">

                    <span>{formatTime(stats.focusTime)}</span>
                    <span>meta {formatTime(getGoalSeconds())}</span>

                </div>

            </div>

            {/* TREND */}

            <div className="nf-productivity-trend-row">

                <span className="nf-productivity-trend-label">
                    tendência recente
                </span>

                <span className={`nf-productivity-trend nf-productivity-trend--${trend}`}>

                    {trend==='up' && '▲ Crescendo'}
                    {trend==='down' && '▼ Queda'}
                    {trend==='neutral' && 'Estável'}

                </span>

            </div>

            {/* GRAPH */}

            <div className="nf-productivity-chart">

                {weeklyData.map((h,i)=>{

                    const height =
                        Math.min((h / 8) * 100, 100);

                    return (

                        <div
                            key={i}
                            title={`${h.toFixed(1)}h`}
                            className="nf-productivity-bar"
                            style={{
                                height:`${height}%`,
                                animation:`grow .4s ease ${i * 0.05}s backwards`
                            }}
                        />

                    );

                })}

            </div>

        </div>

    );

}
