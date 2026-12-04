import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { reportService } from '../../services/report.service';
import WorkHeatmap from './WorkHeatmap';
import CategoryBottleneckChart from './CategoryBottleneckChart';
import ModernDropdown from '../ModernDropdown';
import DateRangePicker from '../DateRangePicker';
import { useSearchParams } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toast } from 'sonner';
import { usePermissions } from '../../hooks/usePermissions';
import { useUsers } from '../../hooks/useUsers'
import TimeFilters from '../../components/TimeFilters';


interface TeamOption {
    id: string;
    name: string;
}

interface TeamReportProps {
    users: { id: string, full_name: string, team?: string[] }[];
    teams: TeamOption[];
    filterTeam?: string;
    filterClient?: string;
    filterUser?: string;

    exportType?: 'pdf' | 'csv' | null
    setExportType?: (v: 'pdf' | 'csv' | null) => void

    openInsights?: boolean
    setOpenInsights?: (v: boolean) => void
}



export default function TeamReport({ users, teams, filterTeam: initialFilterTeam, filterClient, filterUser, exportType, setExportType, openInsights, setOpenInsights }: TeamReportProps) {
    const [loading, setLoading] = useState(true);
    const [hierarchy, setHierarchy] = useState<any[]>([]);
    const [timeline, setTimeline] = useState<any[]>([]);
    const [categories, setCategories] = useState<any[]>([]);
    const [searchParams, setSearchParams] = useSearchParams();

    const { can } = usePermissions();
    const canAdvancedReports = can('advanced_reports');

    const allUsers = useUsers() as {
        id: string
        full_name: string
        team?: string[]
    }[]




    // Filters Data
    // const [allUsers, setAllUsers] = useState<{ id: string; full_name: string }[]>([]);
    const [clients, setClients] = useState<TeamOption[]>([]);

    // Active Filters
    const [selectedTeamId, setSelectedTeamId] = useState<string>(initialFilterTeam || '');
    const [selectedClientId, setSelectedClientId] = useState<string>(filterClient || '');
    const [selectedUserId, setSelectedUserId] = useState<string>(filterUser || '');

    // Sync Props to State
    useEffect(() => {
        if (initialFilterTeam !== undefined) setSelectedTeamId(initialFilterTeam);
    }, [initialFilterTeam]);

    useEffect(() => {
        if (filterClient !== undefined) setSelectedClientId(filterClient);
    }, [filterClient]);

    useEffect(() => {
        if (filterUser !== undefined) setSelectedUserId(filterUser);
    }, [filterUser]);


    useEffect(() => {
        if (openInsights) {
            setShowInsights(true)
            setOpenInsights?.(false)
        }
    }, [openInsights])

    // Export State
    const [showExportMenu, setShowExportMenu] = useState(false);

    // Date Logic Helper
    const today = new Date();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(today.getDate() - 7);

    const [startDate, setStartDate] = useState<Date>(sevenDaysAgo);
    const [endDate, setEndDate] = useState<Date>(today);

    const [showInsights, setShowInsights] = useState(false);

    // Helpers
    const teamOptions = [{ id: '', name: 'Todas as Equipes' }, ...teams.map(t => ({ id: t.id, name: t.name }))];

    // Filter Users based on Selected Team
    const filteredUsers = selectedTeamId
        ? allUsers.filter((u: any) => u.team?.includes(selectedTeamId))
        : allUsers;

    const userOptions = [
        { id: '', name: 'Todos os usuários' },
        ...filteredUsers.map(u => ({
            id: u.id,
            name: u.full_name
        }))
    ];
    const clientOptions = [{ id: '', name: 'Todos os Clientes' }, ...clients];

    // Sync URL
    useEffect(() => {
        const params: any = {};
        if (startDate) params.start = startDate.toISOString();
        if (endDate) params.end = endDate.toISOString();
        setSearchParams(prev => ({ ...Object.fromEntries(prev), ...params }));
    }, [startDate, endDate, setSearchParams]);

    // Fetch Clients
    useEffect(() => {
        const fetchClients = async () => {
            const { data, error } = await supabase
                .from('clients')
                .select('id, name')
                .order('name');

            if (error) {
                console.error('Erro ao buscar clientes:', error);
                return;
            }

            if (data) {
                setClients(data);
            }
        };

        fetchClients();
    }, []);
    // useEffect(() => {
    //     const fetchUsers = async () => {
    //         const { data } = await supabase
    //             .from('users')
    //             .select('id, full_name')
    //             .order('full_name');

    //         if (data) setAllUsers(data);
    //     };

    //     fetchUsers();
    // }, []);

    // Fetch Report Data
    useEffect(() => {
        loadReport();
    }, [selectedTeamId, selectedClientId, selectedUserId, startDate, endDate]);

    useEffect(() => {

        if (!exportType) return
        if (loading) return

        if (exportType === 'pdf') {
            handleExportPDF()
        }

        if (exportType === 'csv') {
            handleExportCSV()
        }

        setExportType?.(null)

    }, [exportType, loading])

    const loadReport = async () => {
        setLoading(true);
        try {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999); // End of day
            const start = new Date(startDate);
            start.setHours(0, 0, 0, 0);   // Start of day

            const data = await reportService.getAdvancedReport({
                startDate: start,
                endDate: end,
                teamId: selectedTeamId || undefined,
                clientId: selectedClientId || undefined,
                userId: selectedUserId || undefined
            });

            setHierarchy(data.hierarchy || []);
            setTimeline(data.timeline || []);
            setCategories(data.categories || []);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const insights = (() => {

        if (!hierarchy.length) return null

        let topUser = hierarchy[0]

        hierarchy.forEach(u => {
            const current = u.totalSeconds || 0
            const best = topUser.totalSeconds || 0

            if (current > best) {
                topUser = u
            }
        })

        const clientMap: Record<string, number> = {}
        const taskMap: Record<string, number> = {}

        hierarchy.forEach(user => {
            user.clients.forEach((client: any) => {

                clientMap[client.clientName] =
                    (clientMap[client.clientName] || 0) + client.totalSeconds

                client.tasks.forEach((task: any) => {
                    taskMap[task.taskTitle] =
                        (taskMap[task.taskTitle] || 0) + task.totalSeconds
                })

            })
        })

        const topClient = Object.entries(clientMap).sort((a, b) => b[1] - a[1])[0]
        const topTask = Object.entries(taskMap).sort((a, b) => b[1] - a[1])[0]

        return {
            topUser,
            topClient,
            topTask
        }

    })()

    // Use totalSeconds if available for precision, fall back to hours * 3600
    const formatHours = (val: number, isSeconds = false) => {
        const totalSeconds = isSeconds ? val : val * 3600;
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);

        // Use HHh MMm format as requested for clarity
        return `${h}h ${m.toString().padStart(2, '0')}m`;
    };

    // Export Logic
    const handleExportCSV = () => {

        if (loading || !hierarchy.length) {
            toast.error("Nenhum dado disponível para exportar.");
            return;
        }

        const rows = [['Colaborador', 'Cliente', 'Tarefa', 'Tempo Total (h)', 'Auditoria (Motivo)', 'Auditoria (Tempo Manual)']];

        hierarchy.forEach(user => {
            user.clients.forEach((client: any) => {
                client.tasks.forEach((task: any) => {
                    // Normalize hours to 2 decimal places
                    const hours = (task.totalSeconds / 3600).toFixed(2).replace('.', ',');
                    const manualHours = (task.manualSeconds / 3600).toFixed(2).replace('.', ',');
                    const reason = task.manualReason ? task.manualReason.replace(/\n/g, ' ') : '';

                    rows.push([
                        user.userName,
                        client.clientName,
                        task.taskTitle,
                        hours,
                        reason,
                        task.manualSeconds > 0 ? manualHours : ''
                    ]);
                });
            });
        });

        const csvContent = "data:text/csv;charset=utf-8," + rows.map(e => e.join(";")).join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `relatorio_horas_${startDate.toLocaleDateString()}_${endDate.toLocaleDateString()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setShowExportMenu(false);
    };

    const handleExportPDF = () => {
        if (loading) {
            toast.error("Aguarde o carregamento do relatório.");
            return;
        }

        if (!hierarchy.length) {
            toast.error("Nenhum dado disponível para exportar.");
            return;
        }

        const doc = new jsPDF();

        // Header
        doc.setFontSize(20);
        doc.setTextColor(40, 40, 40);
        doc.text("MktNow - Relatório de Horas", 14, 22);

        doc.setFontSize(10);
        doc.setTextColor(100, 100, 100);
        const periodStr = `Período: ${startDate.toLocaleDateString()} a ${endDate.toLocaleDateString()}`;
        doc.text(periodStr, 14, 28);

        // Calculate Total Hours for Header
        let totalHours = 0;
        hierarchy.forEach(u => totalHours += u.totalHours);
        doc.text(`Total Geral: ${totalHours.toFixed(2)} horas`, 14, 33);

        const tableRows: any[] = [];
        const tableColumn = ["Colaborador", "Cliente", "Tarefa", "Tempo (h)", "Auditoria"];

        hierarchy.forEach(user => {
            user.clients.forEach((client: any) => {
                client.tasks.forEach((task: any) => {
                    const hours = (task.totalSeconds / 3600).toFixed(2);
                    const isManual = task.manualSeconds > 0;
                    const reason = task.manualReason || '';

                    tableRows.push([
                        user.userName,
                        client.clientName,
                        task.taskTitle,
                        hours,
                        isManual ? `(Manual) ${reason}` : ''
                    ]);
                });
            });
        });

        // Add proper type for doc to avoid lint errors if possible, or just cast as any if strictly needed by autotable typings
        (autoTable as any)(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: 40,
            styles: { fontSize: 8, cellPadding: 2 },
            headStyles: { fillColor: [22, 163, 74] }, // Primary Green-ish
            columnStyles: {
                0: { cellWidth: 25 }, // Colaborador
                1: { cellWidth: 25 }, // Client
                2: { cellWidth: 'auto' }, // Task
                3: { cellWidth: 20, halign: 'right' }, // Time
                4: { cellWidth: 50 }, // Audit
            }
        });

        doc.save(`relatorio_mktnow_${startDate.toLocaleDateString()}_${endDate.toLocaleDateString()}.pdf`);
        setShowExportMenu(false);
    };

    return (
        <div className="nf-team-report">
            {/* 1. Top Filter Bar (Aligned) */}
            {/* <TimeFilters
                teams={teams}

                selectedTeamId={selectedTeamId}
                selectedClientId={selectedClientId}
                selectedUserId={selectedUserId}

                setSelectedTeamId={setSelectedTeamId}
                setSelectedClientId={setSelectedClientId}
                setSelectedUserId={setSelectedUserId}

                startDate={startDate}
                endDate={endDate}
                setStartDate={setStartDate}
                setEndDate={setEndDate}

                canAdvancedReports={canAdvancedReports}

                showExportMenu={showExportMenu}
                setShowExportMenu={setShowExportMenu}

                handleExportPDF={handleExportPDF}
                handleExportCSV={handleExportCSV}

                onInsightsClick={() => setShowInsights(true)}
            /> */}

            {/* 2. Main List (User -> Client -> Tasks) */}
            {loading ? (
                <div className="nf-report-state nf-report-state--loading">
                    <div className="nf-report-spinner"></div>
                    Carregando dados da equipe...
                </div>
            ) : hierarchy.length === 0 ? (
                <div className="nf-report-state nf-report-state--empty">
                    Nenhum registro encontrado para este filtro.
                </div>
            ) : (
                <div className="nf-report-users">
                    {hierarchy.map((user: any) => {
                        // Recalculate utilization to ensure no 0% if total > 0
                        const safeCapacity = user.weeklyCapacity || 40;
                        const safeUtilization = (user.totalHours / safeCapacity) * 100;
                        const displayUtilization = Math.min(safeUtilization, 100);

                        return (
                            <div key={user.userId} className="nf-report-user-card">
                                {/* User Header with Metrics */}
                                <div className="nf-report-user-header">
                                    <div className="nf-report-user-identity">
                                        {user.avatarUrl ? (
                                            <img src={user.avatarUrl} className="nf-report-user-avatar" />
                                        ) : (
                                            <div className="nf-report-user-avatar nf-report-user-avatar--fallback">
                                                {user.userName.charAt(0)}
                                            </div>
                                        )}

                                        <div>
                                            <h3 className="nf-report-user-name">{user.userName}</h3>
                                            <div className="nf-report-user-metrics">
                                                {/* Capacity Bar */}
                                                <div className="nf-report-capacity">
                                                    <div className="nf-report-capacity-labels">
                                                        <span>Capacidade</span>
                                                        <span>{safeUtilization.toFixed(0)}%</span>
                                                    </div>
                                                    <div className="nf-report-capacity-track">
                                                        <div
                                                            className={`nf-report-capacity-fill ${safeUtilization > 100 ? 'nf-report-capacity-fill--danger' : safeUtilization > 80 ? 'nf-report-capacity-fill--warning' : 'nf-report-capacity-fill--normal'}`}
                                                            style={{ width: `${displayUtilization}%` }}
                                                        />
                                                    </div>
                                                </div>

                                                {/* Fidelity Badge */}
                                                <div className="nf-report-fidelity">
                                                    <span className="nf-report-fidelity-label">Fidelidade</span>
                                                    <span className={`nf-report-fidelity-value ${(100 - user.manualPercentage) > 90 ? 'nf-report-fidelity-value--high' : 'nf-report-fidelity-value--low'}`}>
                                                        {(100 - user.manualPercentage).toFixed(0)}%
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="nf-report-user-total">
                                        {/* Use totalSeconds if available, else standard hours */}
                                        <div className="nf-report-user-total-value">
                                            {formatHours(user.totalSeconds || user.totalHours, !!user.totalSeconds)}
                                        </div>
                                        <div className="nf-report-user-total-label">Total Horas</div>
                                    </div>
                                </div>

                                {/* Clients List */}
                                <div className="nf-report-clients">
                                    {user.clients.length === 0 ? (
                                        <div className="nf-report-no-activity">Sem atividades registradas.</div>
                                    ) : user.clients.map((client: any) => (
                                        <div key={client.clientId} className="nf-report-client">
                                            {/* Client Header - Subtle as requested */}
                                            <div className="nf-report-client-header">
                                                <span className="nf-report-client-name">
                                                    <span className="material-symbols-outlined">domain</span>
                                                    {client.clientName}
                                                </span>
                                                <span className="nf-report-client-total">
                                                    {formatHours(client.totalSeconds || client.totalHours, !!client.totalSeconds)}
                                                </span>
                                            </div>

                                            {/* Tasks List */}
                                            <div className="nf-report-tasks">
                                                {client.tasks.map((task: any) => (
                                                    <div key={task.taskId} className="nf-report-task">
                                                        <span className="nf-report-task-title">{task.taskTitle}</span>
                                                        <div className="nf-report-task-values">
                                                            {/* Main Total Time (Timer + Manual) */}
                                                            <span className="nf-report-task-total">
                                                                {formatHours(task.totalSeconds || task.totalHours, !!task.totalSeconds)}
                                                            </span>

                                                            {/* Audit Column (Only Manual Time) */}
                                                            {task.manualSeconds > 0 && (
                                                                <div className="nf-report-audit">
                                                                    <span className="nf-report-audit-value">
                                                                        {formatHours(task.manualSeconds, true)}
                                                                    </span>
                                                                    <span className="nf-report-audit-icon">✍️</span>

                                                                    {/* Tooltip */}
                                                                    <div className="nf-report-audit-tooltip">
                                                                        <div className="nf-report-audit-tooltip-title">Auditoria de Tempo</div>
                                                                        <div className="nf-report-audit-tooltip-copy">{task.manualReason || 'Sem motivo informado.'}</div>
                                                                        <div className="nf-report-audit-tooltip-notch"></div>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* 3. Insights Modal */}
            {showInsights && (
                <div className="nf-report-insights-overlay">

                    <div className="nf-report-insights-dialog">

                        {/* HEADER */}
                        <div className="nf-report-insights-header">

                            <div className="nf-report-insights-heading">

                                <div className="nf-report-insights-icon-wrap">
                                    <span className="material-symbols-outlined">
                                        insights
                                    </span>
                                </div>

                                <div>
                                    <h2>
                                        Insights de Performance
                                    </h2>
                                    <p>
                                        Análise estratégica do desempenho da equipe
                                    </p>
                                </div>

                            </div>

                            <button
                                onClick={() => setShowInsights(false)}
                                className="nf-report-insights-close"
                            >
                                <span className="material-symbols-outlined">close</span>
                            </button>

                        </div>

                        {/* CONTENT */}
                        <div className="nf-report-insights-content">

                            {/* ===== CARDS RESUMO ===== */}
                            {insights && (
                                <div>

                                    <div className="nf-report-highlights-heading">
                                        <span className="material-symbols-outlined">
                                            analytics
                                        </span>
                                        <h3>
                                            Destaques do Período
                                        </h3>
                                    </div>

                                    <div className="nf-report-highlight-grid">

                                        {/* COLABORADOR */}
                                        <div className="nf-report-highlight-card nf-report-highlight-card--user">

                                            <div className="nf-report-highlight-card-header">

                                                <div className="nf-report-highlight-icon-wrap">
                                                    <span className="material-symbols-outlined">
                                                        workspace_premium
                                                    </span>
                                                </div>

                                                <span className="nf-report-highlight-label">
                                                    Colaborador
                                                </span>

                                            </div>

                                            <div className="nf-report-highlight-value">
                                                {insights.topUser.userName}
                                            </div>

                                            <div className="nf-report-highlight-meta">
                                                {formatHours(insights.topUser.totalSeconds || 0, true)}
                                            </div>

                                        </div>


                                        {/* CLIENTE */}
                                        <div className="nf-report-highlight-card nf-report-highlight-card--client">

                                            <div className="nf-report-highlight-card-header">

                                                <div className="nf-report-highlight-icon-wrap">
                                                    <span className="material-symbols-outlined">
                                                        business_center
                                                    </span>
                                                </div>

                                                <span className="nf-report-highlight-label">
                                                    Cliente
                                                </span>

                                            </div>

                                            <div className="nf-report-highlight-value">
                                                {insights.topClient?.[0]}
                                            </div>

                                            <div className="nf-report-highlight-meta">
                                                {formatHours(insights.topClient?.[1] || 0, true)}
                                            </div>

                                        </div>


                                        {/* TAREFA */}
                                        <div className="nf-report-highlight-card nf-report-highlight-card--task">

                                            <div className="nf-report-highlight-card-header">

                                                <div className="nf-report-highlight-icon-wrap">
                                                    <span className="material-symbols-outlined">
                                                        task_alt
                                                    </span>
                                                </div>

                                                <span className="nf-report-highlight-label">
                                                    Tarefa
                                                </span>

                                            </div>

                                            <div className="nf-report-highlight-value">
                                                {insights.topTask?.[0]}
                                            </div>

                                            <div className="nf-report-highlight-meta">
                                                {formatHours(insights.topTask?.[1] || 0, true)}
                                            </div>

                                        </div>

                                    </div>

                                </div>
                            )}


                            {/* ===== MAPA DE ATIVIDADE (FULL WIDTH) ===== */}
                            <div className="nf-report-insights-section">

                                <div className="nf-report-insights-section-header">

                                    <div className="nf-report-insights-section-heading">
                                        <span className="material-symbols-outlined">
                                            grid_view
                                        </span>

                                        <h3>
                                            Mapa de Atividade
                                        </h3>
                                    </div>

                                    <span className="nf-report-insights-section-description">
                                        Distribuição de trabalho
                                    </span>

                                </div>

                                <WorkHeatmap blocks={timeline} />

                            </div>


                            {/* ===== GARGALOS (FULL WIDTH) ===== */}
                            <div className="nf-report-insights-section">

                                <div className="nf-report-insights-section-header">

                                    <div className="nf-report-insights-section-heading">
                                        <span className="material-symbols-outlined">
                                            monitoring
                                        </span>

                                        <h3>
                                            Gargalos por Categoria
                                        </h3>
                                    </div>

                                    <span className="nf-report-insights-section-description">
                                        Identificação de atrasos
                                    </span>

                                </div>

                                <CategoryBottleneckChart categories={categories} />

                            </div>

                        </div>

                    </div>

                </div>
            )}
        </div>
    );
}
