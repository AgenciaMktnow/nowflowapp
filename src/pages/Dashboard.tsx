import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { ProductivityWidgetNew } from '../components/ProductivityWidgetNew';
import TaskActionMenu from '../components/TaskActionMenu';
import { taskService } from '../services/task.service'; // <--- NEW
import TaskEditDrawer from '../components/TaskEditDrawer'; // <--- NEW
import { extractChecklistFromHtml } from '../utils/checklist';
import Header from '../components/layout/Header/Header';
import { useClickOutside } from '../hooks/useClickOutside';
import { startOfWeek as getStartOfWeek } from 'date-fns';
import { toast } from 'sonner';
import { useSettings } from '../contexts/SettingsContext';


type Task = {
    id: string;
    title: string;
    description: string;

    status: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'WAITING_CLIENT' | 'REVIEW' | 'DONE';
    priority: 'LOW' | 'MEDIUM' | 'HIGH';

    due_date: string;
    created_at: string;
    completed_at?: string | null;

    assignee_id?: string;
    project_id?: string;
    client_id?: string;

    category: string;
    task_number: number;

    total_duration?: number;
    is_continuous?: boolean;

    time_logs?: {
        duration_seconds: number | null;
    }[];

    // CLIENT DIRECT
    client?: {
        id: string;
        name: string;
    } | null;

    // PROJECT RELATION
    project?: {
        id?: string;
        name: string;
        client_id?: string;

        client?: {
            id: string;
            name: string;
        } | null;
    } | null;

    // ASSIGNEE
    assignee?: {
        full_name: string;
        avatar_url?: string;
    } | null;

    // CREATOR
    creator?: {
        id: string;
        full_name: string;
    } | null;

    task_assignees?: {
        user_id: string;
    }[];
};

type Client = {
    id: string;
    name: string;
};

type Project = {
    id: string;
    name: string;
    client_id?: string;
};

export default function Dashboard() {
    const { user, userProfile } = useAuth();
    const navigate = useNavigate();
    const [tasks, setTasks] = useState<Task[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);

    // Filter States
    const [ownerFilter, setOwnerFilter] = useState<'ALL' | 'MINE'>('MINE');


    // Complex Filter State (Project or Client)
    const [entityFilter, setEntityFilter] = useState<{ type: 'CLIENT' | 'PROJECT' | null, id: string | null, name: string | null }>({ type: null, id: null, name: null });
    const [showFilterDropdown, setShowFilterDropdown] = useState(false);
    const filterDropdownRef = useRef<HTMLDivElement>(null);

    // Timer State
    const [activeTimerTask, setActiveTimerTask] = useState<any>(null);
    const [timerElapsedTime, setTimerElapsedTime] = useState(0);
    const [timerHistoricTime, setTimerHistoricTime] = useState(0);
    const [activeTimeLogId, setActiveTimeLogId] = useState<string | null>(null);
    const [activeStartTime, setActiveStartTime] = useState<number | null>(null);

    // Active Team Logs (Manager View)
    const [activeTeamLogs, setActiveTeamLogs] = useState<Record<string, { user_name: string }>>({});

    // Edit Drawer State
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [editTaskNumber, setEditTaskNumber] = useState<string | undefined>(undefined);

    // const startWeek = getStartOfWeek(new Date(), { weekStartsOn: 1 });
    const { settings } = useSettings();


    // Click-outside handler for filter dropdown
    useClickOutside(filterDropdownRef, () => setShowFilterDropdown(false));

    useEffect(() => {
        fetchTasks();
        fetchFilters();
        checkActiveTimer();
        checkActiveTeamLogs();

        // Poll for team activity every 5 seconds
        const teamPoll = setInterval(() => {
            checkActiveTeamLogs();
        }, 5000);

        const handleClickOutside = (event: MouseEvent) => {
            if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target as Node)) {
                setShowFilterDropdown(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);

        // Anti-Drift: Re-sync timer when tab becomes visible
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                checkActiveTimer();
                checkActiveTeamLogs();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleVisibilityChange);

        return () => {
            clearInterval(teamPoll);
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleVisibilityChange);
        };
    }, [user, userProfile]);

    // Separate Effect for Timer Interval
    useEffect(() => {
        let interval: any;
        if (activeTimerTask) {
            interval = setInterval(() => {
                setTimerElapsedTime(prev => prev + 1);
            }, 1000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [activeTimerTask]);


    const checkActiveTimer = async () => {
        if (!user) return;
        try {
            // 1. Check for active time log
            const { data: activeLogs } = await supabase
                .from('time_logs')
                .select(`
                    *,
                    task:tasks (
                        *,
                        project:projects(name),
                        assignee:users!tasks_assignee_id_fkey(full_name)
                    )
                `)
                .eq('user_id', user.id) // FIXED: Revert to user_id for time_logs
                .is('end_time', null)
                .limit(1);

            const activeLog = activeLogs && activeLogs.length > 0 ? activeLogs[0] : null;

            if (activeLog && activeLog.task) {
                setActiveTimerTask(activeLog.task);
                setActiveTimeLogId(activeLog.id);
                setActiveStartTime(new Date(activeLog.start_time).getTime());

                // Calculate initial elapsed
                const startTime = new Date(activeLog.start_time).getTime();
                const now = new Date().getTime();
                // setTimerElapsedTime(Math.floor((now - startTime) / 1000));
                setTimerElapsedTime(Math.max(0, Math.floor((now - startTime) / 1000)));

                // 2. Fetch historic time for this task
                const { data: historyData } = await supabase
                    .from('time_logs')
                    .select('duration_seconds')
                    .eq('task_id', activeLog.task_id)
                    .not('end_time', 'is', null);

                if (historyData) {
                    const total = historyData.reduce((acc, curr) => acc + (curr.duration_seconds || 0), 0);
                    setTimerHistoricTime(total);
                }
            } else {
                setActiveTimerTask(null);
                setActiveTimeLogId(null);
                setActiveStartTime(null);
                setTimerElapsedTime(0);
                setTimerHistoricTime(0);
            }
        } catch (error) {
            console.error('Error checking active timer:', error);
        }
    };

    useEffect(() => {

        if (!activeTimerTask) return;

        const interval = setInterval(async () => {

            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);

            await supabase
                .from('time_logs')
                .select('duration_seconds')
                .eq('user_id', user?.id)
                .not('end_time', 'is', null)
                .gte('start_time', todayStart.toISOString());

            console.log("daily_journey_hours:", settings?.daily_journey_hours);

            // const limitSeconds = (settings?.daily_journey_hours || 8) * 3600;

            const limitHours = Number(settings?.daily_journey_hours ?? 8);
            const limitSeconds = limitHours * 3600;
            console.log({
                hours: settings?.daily_journey_hours,
                type: typeof settings?.daily_journey_hours,
                limitSeconds
            });

            // const startTime = new Date(activeTimerTask?.start_time || 0).getTime();
            // const now = Date.now();

            // const realElapsed = Math.floor((now - startTime) / 1000);
            const realElapsed = activeStartTime
                ? Math.floor((Date.now() - activeStartTime) / 1000)
                : 0;

            if (realElapsed >= limitSeconds && activeTimeLogId) {

                toast.warning("Limite diário atingido. Timer pausado automaticamente.");

                await handlePauseTimer();

            }

        }, 1000);

        return () => clearInterval(interval);

        // },[activeTimerTask,timerElapsedTime,settings]);
    }, [activeTimerTask, activeStartTime, settings]);

    const checkActiveTeamLogs = async () => {
        try {
            // Use simpler implicit relationship query
            const { data: logs, error } = await supabase
                .from('time_logs')
                .select(`
                task_id,
                user:users(full_name)
            `)
                .is('end_time', null);

            if (error) {
                console.error('Error fetching active team logs:', error);
                return;
            }

            if (logs) {
                const activeMap: Record<string, { user_name: string }> = {};
                logs.forEach((log: any) => {
                    if (log.task_id && log.user?.full_name) {
                        activeMap[log.task_id] = { user_name: log.user.full_name };
                    }
                });
                setActiveTeamLogs(activeMap);
            }
        } catch (error) {
            console.error('Error checking active team logs:', error);
        }
    };

    const handlePauseTimer = async () => {
        if (!activeTimeLogId) return;
        try {
            // Fetch start time to calculate precise duration (Anti-Drift)
            const { data: logEntry } = await supabase
                .from('time_logs')
                .select('start_time')
                .eq('id', activeTimeLogId)
                .single();

            if (!logEntry) return;

            const startTime = new Date(logEntry.start_time).getTime();
            const now = new Date().getTime();
            const finalDuration = Math.floor((now - startTime) / 1000);

            const { error } = await supabase
                .from('time_logs')
                .update({
                    end_time: new Date().toISOString(),
                    duration_seconds: finalDuration
                })
                .eq('id', activeTimeLogId);

            if (error) throw error;

            // Also update task status to WAITING_CLIENT (Paused Column)
            if (activeTimerTask) {
                await supabase
                    .from('tasks')
                    .update({ status: 'WAITING_CLIENT' })
                    .eq('id', activeTimerTask.id);
            }

            // Re-fetch to update state
            checkActiveTimer();
            fetchTasks(); // Refresh board columns
        } catch (error) {
            console.error('Error pausing timer:', error);
        }
    };

    const fetchFilters = async () => {
        try {
            const { data: clientsData } = await supabase.from('clients').select('id, name').order('name');
            if (clientsData) setClients(clientsData);

            const { data: projectsData } = await supabase.from('projects').select('id, name, client_id').order('name');
            if (projectsData) setProjects(projectsData);
        } catch (error) {
            console.error('Error fetching filters:', error);
        }
    };

    const fetchTasks = async () => {
        if (!user) return;
        try {
            // Secure Query Logic
            // Default: Restricted to Assignee
            let query = supabase
                .from('tasks')
                .select(`
                    id,
                    title,
                    description,
                    status,
                    priority,
                    due_date,
                    created_at,
                    completed_at,
                    assignee_id,
                    project_id,
                    client_id,
                    category,
                    task_number,
                    total_duration,
                    is_continuous,

                    client:client_id(
                        id,
                        name
                    ),

                    project:projects(
                        id,
                        name,
                        client_id,
                        client:client_id(
                            id,
                            name
                        )
                    ),

                    assignee:users!tasks_assignee_id_fkey(
                        full_name,
                        avatar_url
                    ),

                    creator:users!tasks_created_by_fkey(
                        id,
                        full_name
                    ),

                    task_assignees(
                        user_id
                    ),

                    time_logs(
                        duration_seconds
                    )
                `)
                .order('created_at', { ascending: false });

            // Rule: MEMEBER/CLIENT sees ONLY their assigned tasks (Strict DB Filter)
            const isElevated = userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER';
            if (!isElevated) {
                query = query.eq('assignee_id', user.id);
            }

            const { data, error } = await query;

            if (error) throw error;
            const formattedTasks = data.map((task: any) => {

                const client = task.client?.[0] || null
                const project = task.project?.[0] || null
                const assignee = task.assignee?.[0] || null
                const creator = task.creator?.[0] || null

                const projectClient = project?.client?.[0] || null

                return {
                    ...task,

                    client: client
                        ? { id: client.id, name: client.name }
                        : null,

                    project: project
                        ? {
                            id: project.id,
                            name: project.name,
                            client_id: project.client_id,
                            client: projectClient
                                ? { id: projectClient.id, name: projectClient.name }
                                : null
                        }
                        : null,

                    assignee: assignee
                        ? {
                            full_name: assignee.full_name,
                            avatar_url: assignee.avatar_url
                        }
                        : null,

                    creator: creator
                        ? {
                            id: creator.id,
                            full_name: creator.full_name
                        }
                        : null
                }
            })

            setTasks(formattedTasks)

        } catch (error) {
            console.error('Error fetching tasks:', error);
        }
    };

    // Filter Logic
    const filteredTasks = tasks.filter(task => {
        // 1. Filter by "Mine" vs "All"
        if (ownerFilter === 'MINE') {
            if (!user) return false;
            // MINE Filter Logic:
            // 1. Tasks assigned to me
            const isAssignee = task.assignee_id === user.id;

            // 2. Creator View: If Admin/Manager, show tasks created by me but assigned to others
            const isCreator = (userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER') && task.creator?.id === user.id;

            if (!isAssignee && !isCreator) return false;
        }


        // 3. Filter by Project or Client
        if (entityFilter.type === 'PROJECT') {

            // filtra por project_id da task
            if (task.project_id !== entityFilter.id) {
                return false;
            }

        }

        else if (entityFilter.type === 'CLIENT') {

            // cliente pode vir direto da task
            const taskClientId = (task as any).client_id;

            // ou via projeto
            const projectClientId = task.project?.client_id;

            if (taskClientId !== entityFilter.id && projectClientId !== entityFilter.id) {
                return false;
            }

        }

        return true;
    });

    // Derived State from Filtered Tasks
    const openTasks = filteredTasks.filter(t => ['TODO', 'BACKLOG', 'IN_PROGRESS', 'REVIEW'].includes(t.status));
    const pausedTasks = filteredTasks.filter(t => ['WAITING_CLIENT'].includes(t.status));
    const doneTasks = filteredTasks.filter(t => t.status === 'DONE');


    // Smart Suggestion Logic
    const suggestedTask = (() => {
        // 1. Must be open and assigned to user (not just created by them)
        const candidates = filteredTasks.filter(t =>
            ['TODO', 'IN_PROGRESS', 'WAITING_CLIENT'].includes(t.status) &&
            t.assignee_id === user?.id
        );

        if (candidates.length === 0) return null;

        // 2. Sort by Priority (HIGH > MEDIUM > LOW) then Due Date
        return candidates.sort((a, b) => {
            const priorityWeight = { HIGH: 3, MEDIUM: 2, LOW: 1 };
            const diffPriority = priorityWeight[b.priority] - priorityWeight[a.priority];
            if (diffPriority !== 0) return diffPriority;

            // If same priority, check due date (earlier is better)
            return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
        })[0];
    })();

    // ==============================
    // DASHBOARD METRICS (OTIMIZADO)
    // ==============================

    const metrics = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const startOfWeek = getStartOfWeek(today, { weekStartsOn: 1 });
        startOfWeek.setHours(0, 0, 0, 0);

        let dueToday = 0;
        let overdue = 0;
        let waitingReview = 0;
        let doneThisWeek = 0;

        // =====================
        // CONTADORES BASEADOS EM FILTRO
        // =====================
        tasks.forEach(task => {
            if (task.status === 'REVIEW') {
                waitingReview++
            }

            if (task.due_date) {
                const dueDate = task.due_date.split('T')[0];
                const todayDate = today.toISOString().split('T')[0];

                if (dueDate === todayDate) {
                    dueToday++
                }

                const due = new Date(task.due_date);
                due.setHours(0, 0, 0, 0);

                if (due < today && task.status !== 'DONE') {
                    overdue++
                }
            }
        })

        // =====================
        // CONTADOR DE TAREFAS CONCLUÍDAS (SEM FILTRO)
        // =====================
        tasks.forEach(task => {
            if (task.status === 'DONE' && task.completed_at) {
                const completed = new Date(task.completed_at);
                completed.setHours(0, 0, 0, 0);

                if (completed >= startOfWeek) {
                    doneThisWeek++
                }
            }
        })

        return {
            dueToday,
            overdue,
            waitingReview,
            doneThisWeek
        }

    }, [tasks, filteredTasks])

    // Normaliza hoje para evitar bug de timezone
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    // início da semana
    // const startOfWeek = new Date(today);
    // startOfWeek.setDate(today.getDate() - today.getDay());

    // ------------------------------
    // Tarefas Atrasadas
    // ------------------------------
    const overdueCount = filteredTasks.filter(task => {
        if (!task.due_date) return false;
        if (task.status === 'DONE') return false;

        const due = new Date(task.due_date);
        due.setHours(0, 0, 0, 0);

        return due < today;
    }).length;

    // --- QUICK ACTIONS HANDLERS ---
    const handleEdit = (task: any) => {
        setEditTaskNumber(String(task.task_number));
        setIsDrawerOpen(true);
    };

    const handleCloneSuccess = (newTask: any) => {
        fetchTasks(); // Refresh board
        // Auto-open new task
        if (newTask?.task_number) {
            setEditTaskNumber(String(newTask.task_number));
            setIsDrawerOpen(true);
        }
    };

    const handleUpdateList = () => {
        fetchTasks();
    };
    // ------------------------------


    const handleStartTask = async (e: React.MouseEvent, task: Task) => {
        e.stopPropagation();

        if (!user) return;

        try {

            const { error } = await taskService.startTimer(task.id, user.id);

            if (error) {
                toast.error(error.message);
                return;
            }

            setTimerElapsedTime(0);

            setActiveTimerTask(task);

            fetchTasks();
            checkActiveTimer();

        } catch (error: any) {

            toast.error(error.message);

        }
    };

    const handleQuickComplete = async (e: React.MouseEvent, task: Task) => {
        e.stopPropagation();

        try {

            const { data: doneCol } = await supabase
                .from('kanban_columns')
                .select('id')
                .eq('title', 'Done')
                .single();

            const updates: any = {
                status: 'DONE',
                completed_at: new Date().toISOString()
            };

            if (doneCol) {
                updates.column_id = doneCol.id;
            }

            const { error } = await supabase
                .from('tasks')
                .update(updates)
                .eq('id', task.id);

            if (error) throw error;

            fetchTasks();

        } catch (error) {
            console.error(error);
        }
    };



    const formatTimer = (totalSeconds: number) => {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        return {
            h: hours.toString().padStart(2, '0'),
            m: minutes.toString().padStart(2, '0'),
            s: seconds.toString().padStart(2, '0')
        };
    };

    const currentTimerDisplay = activeTimerTask ? formatTimer(timerHistoricTime + timerElapsedTime) : { h: '00', m: '00', s: '00' };

    function useCountUp(value: number, duration = 600) {
        const [display, setDisplay] = useState(0);

        useEffect(() => {
            let start = 0;
            const step = Math.ceil(value / (duration / 16));

            const interval = setInterval(() => {
                start += step;
                if (start >= value) {
                    start = value;
                    clearInterval(interval);
                }
                setDisplay(start);
            }, 16);

            return () => clearInterval(interval);
        }, [value]);

        return display;
    }

    // const overdueCount = useCountUp(metrics.overdue);
    const dueTodayCount = useCountUp(metrics.dueToday);
    const reviewCount = useCountUp(metrics.waitingReview);
    const doneWeekCount = useCountUp(metrics.doneThisWeek);

    return (
        <div className="nf-dashboard-shell">
            <Header
                title="Dashboard"
            />

            <div className="nf-dashboard-scroll">
                <div className="nf-dashboard-layout">
                    {/* Filter / Action Bar */}
                    <div className="nf-dashboard-toolbar">
                        <div className="nf-dashboard-toolbar-filters">
                            <div className="nf-dashboard-owner-switch">
                                <button
                                    onClick={() => setOwnerFilter('MINE')}
                                    className={`nf-dashboard-owner-button ${ownerFilter === 'MINE' ? 'nf-dashboard-owner-button--active' : ''}`}>
                                    Minhas Tarefas
                                </button>
                                {(userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER') && (
                                    <button
                                        onClick={() => setOwnerFilter('ALL')}
                                        className={`nf-dashboard-owner-button ${ownerFilter === 'ALL' ? 'nf-dashboard-owner-button--active' : ''}`}>
                                        Todas
                                    </button>
                                )}
                            </div>

                            {/* Dropdown Filter */}
                            <div className="nf-dashboard-filter-wrap" ref={filterDropdownRef}>
                                <button
                                    onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                                    className={`nf-dashboard-filter-button ${showFilterDropdown ? 'nf-dashboard-filter-button--open' : entityFilter.type ? 'nf-dashboard-filter-button--selected' : ''}`}
                                >
                                    <span className="material-symbols-outlined nf-dashboard-filter-icon">filter_alt</span>
                                    <span className="nf-dashboard-filter-label">{entityFilter.name || 'Projetos ou Clientes'}</span>
                                    {entityFilter.type ? (
                                        <span onClick={(e) => { e.stopPropagation(); setEntityFilter({ type: null, id: null, name: null }); }} className="material-symbols-outlined nf-dashboard-filter-clear">close</span>
                                    ) : (
                                        <span className={`material-symbols-outlined nf-dashboard-filter-chevron ${showFilterDropdown ? 'nf-dashboard-filter-chevron--open' : ''}`}>expand_more</span>
                                    )}
                                </button>

                                {showFilterDropdown && (
                                    <div className="nf-dashboard-filter-menu">
                                        <div className="nf-dashboard-filter-menu-scroll">
                                            {/* Clients Section */}
                                            {clients.length > 0 && (
                                                <div className="nf-dashboard-filter-section nf-dashboard-filter-section--bordered">
                                                    <p className="nf-dashboard-filter-section-label">Clientes</p>
                                                    {clients.map(client => (
                                                        <button
                                                            key={client.id}
                                                            onClick={() => { setEntityFilter({ type: 'CLIENT', id: client.id, name: client.name }); setShowFilterDropdown(false); }}
                                                            className="nf-dashboard-filter-option"
                                                        >
                                                            <span>{client.name}</span>
                                                            {entityFilter.type === 'CLIENT' && entityFilter.id === client.id && <span className="material-symbols-outlined nf-dashboard-filter-check">check</span>}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}

                                            {/* Projects Section */}
                                            {projects.length > 0 && (
                                                <div className="nf-dashboard-filter-section">
                                                    <p className="nf-dashboard-filter-section-label">Projetos</p>
                                                    {projects.map(project => (
                                                        <button
                                                            key={project.id}
                                                            onClick={() => { setEntityFilter({ type: 'PROJECT', id: project.id, name: project.name }); setShowFilterDropdown(false); }}
                                                            className="nf-dashboard-filter-option"
                                                        >
                                                            <span>{project.name}</span>
                                                            {entityFilter.type === 'PROJECT' && entityFilter.id === project.id && <span className="material-symbols-outlined nf-dashboard-filter-check">check</span>}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}

                                            {clients.length === 0 && projects.length === 0 && (
                                                <div className="nf-dashboard-filter-empty">
                                                    Nenhum filtro disponível
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <button
                            onClick={() => navigate('/tasks/new')}
                            className="nf-dashboard-new-task">
                            <span className="material-symbols-outlined">add</span>
                            <span>Nova Tarefa</span>
                        </button>
                    </div>

                    {/* Widgets Section */}
                    <section className="nf-dashboard-overview">
                        {/* Metrics & Timer Container (Col Span 8) */}
                        <div className="nf-dashboard-primary-column">
                            {/* Summary Metrics Row */}
                            <div className="nf-dashboard-stat-grid">

                                {/* Atrasadas */}
                                <div className="nf-dashboard-stat nf-dashboard-stat--overdue">

                                    <div className="nf-dashboard-stat-heading">
                                        <span className="material-symbols-outlined">warning</span>
                                        <span>ATRASADAS</span>
                                    </div>

                                    <div className="nf-dashboard-stat-value">{overdueCount}</div>

                                    <div className="nf-dashboard-stat-track">
                                        <div
                                            className="nf-dashboard-stat-fill"
                                            style={{ width: `${Math.min(metrics.overdue * 10, 100)}%` }}
                                        ></div>
                                    </div>

                                </div>


                                {/* Vencendo Hoje */}
                                <div className="nf-dashboard-stat nf-dashboard-stat--today">

                                    <div className="nf-dashboard-stat-heading">
                                        <span className="material-symbols-outlined">event</span>
                                        <span>VENCE HOJE</span>
                                    </div>

                                    <div className="nf-dashboard-stat-value">{dueTodayCount}</div>

                                    <div className="nf-dashboard-stat-track">
                                        <div
                                            className="nf-dashboard-stat-fill"
                                            style={{ width: `${Math.min(metrics.dueToday * 10, 100)}%` }}
                                        ></div>
                                    </div>

                                </div>


                                {/* Revisão */}
                                <div className="nf-dashboard-stat nf-dashboard-stat--review">

                                    <div className="nf-dashboard-stat-heading">
                                        <span className="material-symbols-outlined">rate_review</span>
                                        <span>RREVISÃO</span>
                                    </div>

                                    <div className="nf-dashboard-stat-value">{reviewCount}</div>

                                    <div className="nf-dashboard-stat-track">
                                        <div
                                            className="nf-dashboard-stat-fill"
                                            style={{ width: `${Math.min(metrics.waitingReview * 10, 100)}%` }}
                                        ></div>
                                    </div>

                                </div>


                                {/* Concluídas */}
                                <div className="nf-dashboard-stat nf-dashboard-stat--done">

                                    <div className="nf-dashboard-stat-heading">
                                        <span className="material-symbols-outlined">task_alt</span>
                                        <span>CONCLUÍDAS</span>
                                    </div>

                                    <div className="nf-dashboard-stat-value">{doneWeekCount}</div>

                                    <div className="nf-dashboard-stat-track">
                                        <div
                                            className="nf-dashboard-stat-fill"
                                            style={{ width: `${Math.min(metrics.doneThisWeek * 10, 100)}%` }}
                                        ></div>
                                    </div>

                                </div>

                            </div>

                            {/* Timer / Active Task Widget */}
                            <div className="nf-dashboard-timer-card">
                                <div className="nf-dashboard-timer-decoration" aria-hidden="true">
                                    <span className="material-symbols-outlined">timer</span>
                                </div>
                                <div className="nf-dashboard-timer-layout">
                                    <div className="nf-dashboard-timer-copy">
                                        <div className="nf-dashboard-timer-context">
                                            <span className={`nf-dashboard-timer-status ${activeTimerTask ? 'nf-dashboard-timer-status--active' : suggestedTask ? 'nf-dashboard-timer-status--suggested' : 'nf-dashboard-timer-status--idle'}`}>
                                                {activeTimerTask ? 'Em Andamento' : (suggestedTask ? 'Sugestão Inteligente' : 'Sem Atividade')}
                                            </span>
                                            <span className="nf-dashboard-timer-client">• {(() => {
                                                const t = activeTimerTask || suggestedTask;
                                                if (!t) return 'Geral';
                                                return (t as any).client?.name || (t.project as any)?.client?.name || t.project?.name || 'Geral';
                                            })()}</span>
                                        </div>
                                        <h3
                                            className="nf-dashboard-timer-task-title"
                                            onClick={() => (activeTimerTask || suggestedTask) && navigate(`/tasks/${(activeTimerTask || suggestedTask).task_number}`)}
                                        >
                                            {activeTimerTask?.title || suggestedTask?.title || 'Nenhuma tarefa iniciada'}
                                        </h3>
                                        <p className="nf-dashboard-timer-hint">
                                            {activeTimerTask
                                                ? `Responsável: ${activeTimerTask.assignee?.full_name || 'Você'}`
                                                : (suggestedTask ? 'Sua próxima missão. Clique para iniciar.' : 'Dê play em uma tarefa para começar a trackear.')}
                                        </p>
                                    </div>
                                    <div className="nf-dashboard-clock-panel">
                                        <div className="nf-dashboard-clock-display">
                                            <div className="nf-dashboard-clock-unit">
                                                <div className="nf-dashboard-clock-value">{currentTimerDisplay.h}</div>
                                                <span className="nf-dashboard-clock-label">Hr</span>
                                            </div>
                                            <div className="nf-dashboard-clock-separator">:</div>
                                            <div className="nf-dashboard-clock-unit">
                                                <div className="nf-dashboard-clock-value">{currentTimerDisplay.m}</div>
                                                <span className="nf-dashboard-clock-label">Min</span>
                                            </div>
                                            <div className="nf-dashboard-clock-separator">:</div>
                                            <div className="nf-dashboard-clock-unit">
                                                <div className="nf-dashboard-clock-value">{currentTimerDisplay.s}</div>
                                                <span className="nf-dashboard-clock-label">Seg</span>
                                            </div>
                                        </div>
                                        <div className="nf-dashboard-clock-divider"></div>
                                        {activeTimerTask ? (
                                            <button
                                                onClick={handlePauseTimer}
                                                className="nf-dashboard-timer-control nf-dashboard-timer-control--pause"
                                                title="Pausar Timer"
                                            >
                                                <span className="material-symbols-outlined">pause</span>
                                            </button>
                                        ) : (
                                            <button
                                                onClick={(e) => suggestedTask && handleStartTask(e, suggestedTask)}
                                                className={`nf-dashboard-timer-control ${suggestedTask ? 'nf-dashboard-timer-control--start' : 'nf-dashboard-timer-control--disabled'}`}
                                                disabled={!suggestedTask}
                                                title={suggestedTask ? "Iniciar Tarefa Sugerida" : "Nenhuma tarefa para iniciar"}
                                            >
                                                <span className="material-symbols-outlined">play_arrow</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>

                        </div>

                        {/* Productivity / Gamification Widget */}
                        <div className="nf-dashboard-productivity-column">
                            <ProductivityWidgetNew />
                        </div>
                    </section>

                    {/* Columns Section */}
                    <section className="nf-dashboard-task-columns">
                        {/* Em Aberto Column */}
                        <div className="nf-dashboard-task-column nf-dashboard-task-column--open">
                            <div className="nf-dashboard-task-column-header">
                                <div className="nf-dashboard-task-column-title">
                                    <div className="nf-dashboard-task-column-dot"></div>
                                    <h3>Em Aberto</h3>
                                    <span className="nf-dashboard-task-column-count">{openTasks.length}</span>
                                </div>
                                <button
                                    onClick={() => navigate('/tasks/new?status=TODO')}
                                    className="nf-dashboard-add-task-link"
                                >
                                    <span className="material-symbols-outlined">add</span>
                                </button>
                            </div>

                            {openTasks.map(task => (
                                <div key={task.id} onClick={() => navigate(`/tasks/${task.task_number}`)} className={`nf-dashboard-task-card nf-dashboard-task-card--open ${task.priority === 'HIGH' ? 'nf-dashboard-task-card--high' : task.priority === 'MEDIUM' ? 'nf-dashboard-task-card--medium' : ''} ${task.status === 'REVIEW' ? 'nf-dashboard-task-card--review' : ''}`}>
                                    {/* Quick Actions Hover */}
                                    <div className="nf-dashboard-task-quick-actions">
                                        <button
                                            onClick={(e) => { e.stopPropagation(); activeTimerTask?.id === task.id ? handlePauseTimer() : handleStartTask(e, task); }}
                                            className={`nf-dashboard-task-action nf-dashboard-task-action--timer ${activeTimerTask?.id === task.id ? 'nf-dashboard-task-action--active' : ''}`}
                                            title={activeTimerTask?.id === task.id ? "Pausar Tarefa" : "Iniciar Tarefa"}
                                        >
                                            <span className="material-symbols-outlined">{activeTimerTask?.id === task.id ? 'pause' : 'play_arrow'}</span>
                                        </button>
                                        <button
                                            onClick={(e) => handleQuickComplete(e, task)}
                                            className="nf-dashboard-task-action nf-dashboard-task-action--complete"
                                            title="Concluir"
                                        >
                                            <span className="material-symbols-outlined">check</span>
                                        </button>
                                        <div className="nf-dashboard-task-menu-wrap">
                                            <TaskActionMenu
                                                task={task}
                                                onEdit={() => handleEdit(task)}
                                                onClone={handleCloneSuccess}
                                                onUpdate={handleUpdateList}
                                            />
                                        </div>
                                    </div>

                                    <div className="nf-dashboard-task-meta-header nf-dashboard-task-meta-header--actions">
                                        <div className="nf-dashboard-task-badges">
                                            {(() => {
                                                const displayText =
                                                    task.client?.name ||
                                                    task.project?.client?.name ||
                                                    task.project?.name ||
                                                    null;

                                                return displayText ? (
                                                    <span className="nf-dashboard-task-client-badge">
                                                        {displayText}
                                                    </span>
                                                ) : null;
                                            })()}
                                            {task.status === 'REVIEW' && (
                                                <span className="nf-dashboard-task-review-badge">Review</span>
                                            )}
                                            {/* Creator View: Delegated Tag */}
                                            {(userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER') && task.creator?.id === user?.id && task.assignee_id !== user?.id && (
                                                <div className="nf-dashboard-task-delegated">
                                                    <span>Delegada</span>
                                                    {task.assignee?.avatar_url && (
                                                        <img src={task.assignee.avatar_url} className="nf-dashboard-task-delegated-avatar" alt="Assignee" />
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <h4 className="nf-dashboard-task-title">{task.title}</h4>
                                    <div className="nf-dashboard-task-footer">
                                        <div className="nf-dashboard-task-footer-main">
                                            <div className="nf-dashboard-task-schedule">
                                                <div className="nf-dashboard-task-date-row">
                                                    {task.due_date ? (
                                                        <div className={`nf-dashboard-task-due ${new Date(task.due_date).getTime() < new Date().setHours(0, 0, 0, 0) || new Date(task.due_date).toDateString() === new Date().toDateString() ? 'nf-dashboard-task-due--urgent' : ''}`}>
                                                            <span className="material-symbols-outlined">calendar_today</span>
                                                            <span>
                                                                {(() => {
                                                                    const [y, m, d] = task.due_date!.split('T')[0].split('-').map(Number);
                                                                    return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                                                                })()}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <>
                                                            {task.is_continuous ? (
                                                                <div className="nf-dashboard-task-special nf-dashboard-task-special--continuous" title="Tarefa Contínua">
                                                                    <span className="material-symbols-outlined">all_inclusive</span>
                                                                    <span>Contínua</span>
                                                                </div>
                                                            ) : (
                                                                <div className="nf-dashboard-task-special nf-dashboard-task-special--no-due" title="Sem Prazo Definido">
                                                                    <span className="material-symbols-outlined">warning</span>
                                                                    <span>Sem Prazo</span>
                                                                </div>
                                                            )}
                                                        </>
                                                    )}
                                                </div>

                                                {/* Checklist Bar */}
                                                {(() => {
                                                    const stats = extractChecklistFromHtml(task.description || '');
                                                    if (stats.total === 0) return null;
                                                    const progress = Math.round((stats.completed / stats.total) * 100);
                                                    return (
                                                        <div className="nf-dashboard-task-checklist">
                                                            <div className="nf-dashboard-task-checklist-track">
                                                                <div className="nf-dashboard-task-checklist-fill" style={{ width: `${progress}%` }}></div>
                                                            </div>
                                                        </div>
                                                    )
                                                })()}
                                            </div>
                                        </div>
                                        <div className="nf-dashboard-task-footer-badges">
                                            {/* Total Time Badge */}
                                            {(() => {
                                                let totalSeconds = task.total_duration || 0;

                                                if (activeTimerTask?.id === task.id) {
                                                    totalSeconds += timerElapsedTime;
                                                }

                                                if (totalSeconds > 0 && activeTimerTask?.id !== task.id) {
                                                    return (
                                                        <div className="nf-dashboard-task-time" title="Tempo Total">
                                                            <span className="material-symbols-outlined">schedule</span>
                                                            <span>{formatTimer(totalSeconds).h}:{formatTimer(totalSeconds).m}:{formatTimer(totalSeconds).s}</span>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            })()}

                                            {/* Active Team Indicator */}
                                            {activeTeamLogs[task.id] && (
                                                <div className="nf-dashboard-task-live" title={`Em andamento por: ${activeTeamLogs[task.id].user_name}`}>
                                                    <span className="nf-dashboard-task-live-dot"></span>
                                                    <span className="nf-dashboard-task-live-name">{activeTeamLogs[task.id].user_name.split(' ')[0]}</span>
                                                </div>
                                            )}

                                            {task.assignee ? (
                                                <div className="nf-dashboard-task-assignee" title={task.assignee.full_name}>
                                                    {task.assignee.full_name.charAt(0)}
                                                </div>
                                            ) : (
                                                <div className="nf-dashboard-task-assignee nf-dashboard-task-assignee--empty"></div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}

                            {openTasks.length === 0 && <p className="nf-dashboard-task-empty">Nenhuma tarefa por aqui</p>}
                        </div>

                        {/* Em Pausa Column */}
                        <div className="nf-dashboard-task-column nf-dashboard-task-column--paused">
                            <div className="nf-dashboard-task-column-header">
                                <div className="nf-dashboard-task-column-title">
                                    <div className="nf-dashboard-task-column-dot"></div>
                                    <h3>Em Pausa</h3>
                                    <span className="nf-dashboard-task-column-count">{pausedTasks.length}</span>
                                </div>
                                <button
                                    onClick={() => navigate('/tasks/new?status=WAITING_CLIENT')}
                                    className="nf-dashboard-add-task-link"
                                >
                                    <span className="material-symbols-outlined">add</span>
                                </button>
                            </div>

                            {pausedTasks.map(task => (
                                <div key={task.id} onClick={() => navigate(`/tasks/${task.task_number}`)} className="nf-dashboard-task-card nf-dashboard-task-card--paused">
                                    <div className="nf-dashboard-task-quick-actions">
                                        <button
                                            onClick={(e) => handleStartTask(e, task)}
                                            className="nf-dashboard-task-action nf-dashboard-task-action--timer"
                                            title="Continuar Tarefa"
                                        >
                                            <span className="material-symbols-outlined">play_arrow</span>
                                        </button>
                                        <TaskActionMenu
                                            task={task}
                                            onEdit={() => handleEdit(task)}
                                            onClone={handleCloneSuccess}
                                            onUpdate={handleUpdateList}
                                        />
                                    </div>
                                    <div className="nf-dashboard-task-meta-header">
                                        {(() => {
                                            const taskClientName = (task as any).client?.name;
                                            const projectClientName = (task.project as any)?.client?.name;
                                            const lookupClientName = clients.find(c => c.id === task.project?.client_id)?.name;
                                            const displayText = taskClientName || projectClientName || lookupClientName || task.project?.name;

                                            return displayText ? (
                                                <span className="nf-dashboard-task-client-badge">
                                                    {displayText}
                                                </span>
                                            ) : null;
                                        })()}
                                    </div>
                                    <h4 className="nf-dashboard-task-title">{task.title}</h4>
                                    <div className="nf-dashboard-task-footer">
                                        <div className="nf-dashboard-task-date-row">
                                            {task.due_date ? (
                                                <div className={`nf-dashboard-task-due ${new Date(task.due_date).getTime() < new Date().setHours(0, 0, 0, 0) ? 'nf-dashboard-task-due--urgent' : ''}`}>
                                                    <span className="material-symbols-outlined">calendar_today</span>
                                                    <span>
                                                        {(() => {
                                                            const [y, m, d] = task.due_date!.split('T')[0].split('-').map(Number);
                                                            return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                                                        })()}
                                                    </span>
                                                </div>
                                            ) : (
                                                <>
                                                    {task.is_continuous ? (
                                                        <div className="nf-dashboard-task-special nf-dashboard-task-special--continuous" title="Tarefa Contínua">
                                                            <span className="material-symbols-outlined">all_inclusive</span>
                                                            <span>Contínua</span>
                                                        </div>
                                                    ) : (
                                                        <div className="nf-dashboard-task-special nf-dashboard-task-special--no-due" title="Sem Prazo Definido">
                                                            <span className="material-symbols-outlined">warning</span>
                                                            <span>Sem Prazo</span>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                        {task.assignee ? (
                                            <div className="nf-dashboard-task-assignee nf-dashboard-task-assignee--paused">
                                                {task.assignee.full_name.slice(0, 2).toUpperCase()}
                                            </div>
                                        ) : <div className="nf-dashboard-task-assignee nf-dashboard-task-assignee--empty"></div>}
                                        {/* Total Time Badge */}
                                        {(() => {
                                            const totalSeconds = task.time_logs?.reduce((acc, log) => acc + (log.duration_seconds || 0), 0) || 0;
                                            if (totalSeconds > 0) {
                                                return (
                                                    <div className="nf-dashboard-task-time" title="Tempo Total">
                                                        <span className="material-symbols-outlined">schedule</span>
                                                        <span>{formatTimer(totalSeconds).h}:{formatTimer(totalSeconds).m}:{formatTimer(totalSeconds).s}</span>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        })()}
                                    </div>
                                </div>
                            ))}

                            {pausedTasks.length === 0 && <p className="nf-dashboard-task-empty">Nenhuma tarefa por aqui</p>}
                        </div>

                        {/* Concluído Column */}
                        <div className="nf-dashboard-task-column nf-dashboard-task-column--done">
                            <div className="nf-dashboard-task-column-header">
                                <div className="nf-dashboard-task-column-title">
                                    <div className="nf-dashboard-task-column-dot"></div>
                                    <h3>Concluído</h3>
                                    <span className="nf-dashboard-task-column-count">{doneTasks.length}</span>
                                </div>
                                <button
                                    onClick={() => navigate('/tasks/new?status=DONE')}
                                    className="nf-dashboard-add-task-link"
                                >
                                    <span className="material-symbols-outlined">add</span>
                                </button>
                            </div>

                            {doneTasks.map(task => (
                                <div key={task.id} onClick={() => navigate(`/tasks/${task.task_number}`)} className="nf-dashboard-task-card nf-dashboard-task-card--done">
                                    <div className="nf-dashboard-task-quick-actions">
                                        <TaskActionMenu
                                            task={task}
                                            onEdit={() => handleEdit(task)}
                                            onClone={handleCloneSuccess}
                                            onUpdate={handleUpdateList}
                                        />
                                    </div>
                                    <div className="nf-dashboard-task-meta-header">
                                        {(() => {
                                            const taskClientName = (task as any).client?.name;
                                            const projectClientName = (task.project as any)?.client?.name;
                                            const lookupClientName = clients.find(c => c.id === task.project?.client_id)?.name;
                                            const displayText = taskClientName || projectClientName || lookupClientName || task.project?.name;

                                            return displayText ? (
                                                <span className="nf-dashboard-task-client-badge nf-dashboard-task-client-badge--done">
                                                    {displayText}
                                                </span>
                                            ) : null;
                                        })()}
                                        <span className="material-symbols-outlined nf-dashboard-task-done-icon">check_circle</span>
                                    </div>
                                    <h4 className="nf-dashboard-task-title nf-dashboard-task-title--done">{task.title}</h4>
                                    <div className="nf-dashboard-task-footer nf-dashboard-task-footer--done">
                                        <span className="nf-dashboard-task-done-label">Concluído</span>
                                        <div className="nf-dashboard-task-footer-badges">
                                            {/* Done Column Total Time Badge */}
                                            {(() => {
                                                const totalSeconds = task.time_logs?.reduce((acc, log) => acc + (log.duration_seconds || 0), 0) || 0;
                                                if (totalSeconds > 0) {
                                                    return (
                                                        <div className="nf-dashboard-task-time nf-dashboard-task-time--muted" title="Tempo Total">
                                                            <span className="material-symbols-outlined">schedule</span>
                                                            <span>{formatTimer(totalSeconds).h}:{formatTimer(totalSeconds).m}:{formatTimer(totalSeconds).s}</span>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            })()}
                                            <div className="nf-dashboard-task-assignee nf-dashboard-task-assignee--empty"></div>
                                        </div>
                                    </div>
                                </div>
                            ))}

                            {doneTasks.length === 0 && <p className="nf-dashboard-task-empty">Nenhuma tarefa por aqui</p>}
                        </div>
                    </section>
                </div >
            </div >

            {/* Edit Drawer Modal */}
            < TaskEditDrawer
                isOpen={isDrawerOpen}
                onClose={() => {
                    setIsDrawerOpen(false);
                    setEditTaskNumber(undefined);
                }
                }
                taskNumber={editTaskNumber}
                onSuccess={handleUpdateList}
            />
        </div >
    );
}
