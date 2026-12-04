import { Search, Bell, Monitor, Timer, CheckCircle, Clock } from 'lucide-react';

export function MockupDashboard() {
    return (
        <div className="nf-mockup-dashboard">
            {/* Header Mockup */}
            <div className="nf-mockup-dashboard-header">
                <div className="nf-mockup-dashboard-brand">
                    <h2>Dashboard</h2>
                </div>

                <div className="nf-mockup-dashboard-search-wrap">
                    <div className="nf-mockup-dashboard-search">
                        <Search size={16} />
                        <span>Buscar tarefas, projetos...</span>
                    </div>
                </div>

                <div className="nf-mockup-dashboard-actions">
                    <div className="nf-mockup-dashboard-icon-button">
                        <Bell size={14} className="nf-mockup-dashboard-bell-small" />
                        <Bell size={16} className="nf-mockup-dashboard-bell-large" />
                    </div>
                    <div className="nf-mockup-dashboard-user">
                        ND
                    </div>
                </div>
            </div>

            {/* Main Content - Mobile First */}
            <div className="nf-mockup-dashboard-content">
                {/* Summary Metrics - Always visible */}
                <div className="nf-mockup-dashboard-metrics">
                    <div className="nf-mockup-dashboard-metric">
                        <span className="nf-mockup-dashboard-metric-value">12</span>
                        <span className="nf-mockup-dashboard-metric-label">Vencendo Hoje</span>
                    </div>
                    <div className="nf-mockup-dashboard-metric">
                        <span className="nf-mockup-dashboard-metric-value">5</span>
                        <span className="nf-mockup-dashboard-metric-label nf-mockup-dashboard-metric-label--purple">Revisão</span>
                    </div>
                    <div className="nf-mockup-dashboard-metric">
                        <span className="nf-mockup-dashboard-metric-value nf-mockup-dashboard-metric-value--accent">28</span>
                        <span className="nf-mockup-dashboard-metric-label nf-mockup-dashboard-metric-label--accent">Concluídas</span>
                    </div>
                </div>

                {/* Active Timer Widget - Simplified for mobile */}
                <div className="nf-mockup-dashboard-timer">
                    <div className="nf-mockup-dashboard-timer-icon">
                        <Timer size={120} />
                    </div>
                    <div className="nf-mockup-dashboard-timer-main">
                        <div className="nf-mockup-dashboard-task-info">
                            <div className="nf-mockup-dashboard-task-meta">
                                <span className="nf-mockup-dashboard-status">
                                    Em Andamento
                                </span>
                                <span className="nf-mockup-dashboard-location">• MktNow - Sede</span>
                            </div>
                            <h3 className="nf-mockup-dashboard-task-title">Redesign da Landing Page 2.0</h3>
                            <p className="nf-mockup-dashboard-task-owner">Responsável: Netinho Duque</p>
                        </div>
                        <div className="nf-mockup-dashboard-clock">
                            <div className="nf-mockup-dashboard-clock-unit">
                                <div className="nf-mockup-dashboard-clock-value">02</div>
                                <span>Hr</span>
                            </div>
                            <div className="nf-mockup-dashboard-clock-separator">:</div>
                            <div className="nf-mockup-dashboard-clock-unit">
                                <div className="nf-mockup-dashboard-clock-value">15</div>
                                <span>Min</span>
                            </div>
                            <div className="nf-mockup-dashboard-clock-separator">:</div>
                            <div className="nf-mockup-dashboard-clock-unit">
                                <div className="nf-mockup-dashboard-clock-value nf-mockup-dashboard-clock-value--accent">42</div>
                                <span>Seg</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Desktop-only sections */}
                <div className="nf-mockup-dashboard-tasks">
                    <div className="nf-mockup-dashboard-tasks-heading">
                        <span>Minhas Tarefas</span>
                        <button>Ver todas</button>
                    </div>
                    {[
                        { title: 'Aprovar Wireframe Dashboard', time: '14:00', tag: 'Design', status: 'TODO' },
                        { title: 'Reunião com Stakeholders', time: '16:30', tag: 'Meeting', status: 'WAITING' },
                    ].map((task, i) => (
                        <div key={i} className="nf-mockup-dashboard-task-row">
                            <div className={`nf-mockup-dashboard-task-check ${task.status === 'DONE' ? 'is-done' : ''}`}>
                                {task.status === 'DONE' && <CheckCircle size={12} />}
                            </div>
                            <div className="nf-mockup-dashboard-task-copy">
                                <h4>{task.title}</h4>
                                <div className="nf-mockup-dashboard-task-time">
                                    <Clock size={12} />
                                    <span>{task.time}</span>
                                </div>
                            </div>
                            <span className="nf-mockup-dashboard-task-tag">{task.tag}</span>
                        </div>
                    ))}
                </div>

                {/* Mobile: Show simplified productivity */}
                <div className="nf-mockup-dashboard-productivity">
                    <div className="nf-mockup-dashboard-productivity-heading">
                        <div>
                            <Monitor size={14} />
                            <h3>Produtividade</h3>
                        </div>
                    </div>
                    <div className="nf-mockup-dashboard-productivity-value">
                        <span>06:24</span>
                        <span>horas focadas</span>
                    </div>
                    <div className="nf-mockup-dashboard-goal">
                        <div className="nf-mockup-dashboard-goal-labels">
                            <span>Meta Diária</span>
                            <span>80%</span>
                        </div>
                        <div className="nf-mockup-dashboard-progress">
                            <div style={{ width: '80%' }}></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
