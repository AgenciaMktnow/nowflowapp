import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { ProductivityWidgetNew } from '../components/ProductivityWidgetNew';
import TaskActionMenu from '../components/TaskActionMenu';
import { taskService } from '../services/task.service';
import TaskEditDrawer from '../components/TaskEditDrawer';
import Header from '../components/layout/Header/Header';
import { useClickOutside } from '../hooks/useClickOutside';
import { startOfWeek as getStartOfWeek } from 'date-fns';
import { toast } from 'sonner';
import { useSettings } from '../contexts/SettingsContext';

type Task = {
    id: string;
    title: string;
    status: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH';
    due_date: string | null;
    created_at: string;
    completed_at?: string | null;
    assignee_id?: string | null;
    project_id?: string | null;
    client_id?: string | null;
    column_id?: string | null;
    category?: string | null;
    task_number: number;
    total_duration?: number | null;
    is_continuous?: boolean;
    client?: {
        id: string;
        name: string;
    } | null;
    project?: {
        id?: string;
        name: string;
        client_id?: string;
        client?: {
            id: string;
            name: string;
        } | null;
    } | null;
    assignee?: {
        full_name: string;
        avatar_url?: string;
    } | null;
    creator?: {
        id: string;
        full_name: string;
    } | null;
    task_assignees?: {
        user_id: string;
        completed_at?: string | null;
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

type BoardColumnMeta = {
    id: string;
    title: string;
    statuses?: string[] | null;
    board_id?: string;
};

const DONE_VISIBLE_STEP = 15;
const REVIEW_TITLE_REGEX = /revis|aprov|valida|review/i;
const DONE_TITLE_REGEX = /conclu|finaliz|done|entregue/i;

function unwrapRelation<T>(value: T | T[] | null | undefined): T | null {
    if (!value) return null;
    return Array.isArray(value) ? (value[0] ?? null) : value;
}

function toLocalDateKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function parseDueDateLocal(dateStr: string): Date {
    const [y, m, d] = dateStr.split('T')[0].split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function useCountUp(value: number, duration = 450) {
    const [display, setDisplay] = useState(value);

    useEffect(() => {
        if (value === 0) {
            setDisplay(0);
            return;
        }

        let current = 0;
        const step = Math.max(1, Math.ceil(value / (duration / 16)));
        const interval = setInterval(() => {
            current += step;
            if (current >= value) {
                current = value;
                clearInterval(interval);
            }
            setDisplay(current);
        }, 16);

        return () => clearInterval(interval);
    }, [value, duration]);

    return display;
}

export default function Dashboard() {
    const { user, userProfile } = useAuth();
    const navigate = useNavigate();
    const { settings } = useSettings();

    const [tasks, setTasks] = useState<Task[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [boardColumns, setBoardColumns] = useState<BoardColumnMeta[]>([]);
    const [visibleDoneCount, setVisibleDoneCount] = useState(10);

    // Filter States
    const [ownerFilter, setOwnerFilter] = useState<'ALL' | 'MINE'>('MINE');
    const [entityFilter, setEntityFilter] = useState<{ type: 'CLIENT' | 'PROJECT' | null; id: string | null; name: string | null }>({
        type: null,
        id: null,
        name: null,
    });
    const [showFilterDropdown, setShowFilterDropdown] = useState(false);
    const filterDropdownRef = useRef<HTMLDivElement>(null);

    // Timer State
    const [activeTimerTask, setActiveTimerTask] = useState<any>(null);
    const [timerElapsedTime, setTimerElapsedTime] = useState(0);
    const [timerHistoricTime, setTimerHistoricTime] = useState(0);
    const [activeTimeLogId, setActiveTimeLogId] = useState<string | null>(null);
    const [activeStartTime, setActiveStartTime] = useState<number | null>(null);

    // Active Team Logs
    const [activeTeamLogs, setActiveTeamLogs] = useState<Record<string, { user_name: string }>>({});

    // Edit Drawer State
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [editTaskNumber, setEditTaskNumber] = useState<string | undefined>(undefined);

    useClickOutside(filterDropdownRef, () => setShowFilterDropdown(false));

    const checkActiveTimer = useCallback(async () => {
        if (!user) return;
        try {
            const { data: activeLogs } = await supabase
                .from('time_logs')
                .select(`
                    id,
                    task_id,
                    start_time,
                    task:tasks (
                        id,
                        title,
                        task_number,
                        project:projects(name),
                        client:client_id(name),
                        assignee:users!tasks_assignee_id_fkey(full_name)
                    )
                `)
                .eq('user_id', user.id)
                .is('end_time', null)
                .limit(1);

            const activeLog = activeLogs && activeLogs.length > 0 ? activeLogs[0] : null;
            const activeTask = unwrapRelation(activeLog?.task as any);

            if (activeLog && activeTask) {
                setActiveTimerTask({
                    ...activeTask,
                    project: unwrapRelation(activeTask.project),
                    client: unwrapRelation(activeTask.client),
                    assignee: unwrapRelation(activeTask.assignee),
                });
                setActiveTimeLogId(activeLog.id);

                const startTime = new Date(activeLog.start_time).getTime();
                setActiveStartTime(startTime);
                setTimerElapsedTime(Math.max(0, Math.floor((Date.now() - startTime) / 1000)));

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
    }, [user]);

    const checkActiveTeamLogs = useCallback(async () => {
        try {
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
                    const logUser = unwrapRelation(log.user);
                    if (log.task_id && logUser?.full_name) {
                        activeMap[log.task_id] = { user_name: logUser.full_name };
                    }
                });
                setActiveTeamLogs(activeMap);
            }
        } catch (error) {
            console.error('Error checking active team logs:', error);
        }
    }, []);

    const fetchFilters = useCallback(async () => {
        try {
            const [clientsRes, projectsRes, columnsRes] = await Promise.all([
                supabase.from('clients').select('id, name').order('name'),
                supabase.from('projects').select('id, name, client_id').order('name'),
                supabase.from('board_columns').select('id, title, statuses, board_id'),
            ]);

            if (clientsRes.data) setClients(clientsRes.data);
            if (projectsRes.data) setProjects(projectsRes.data);
            if (columnsRes.data) setBoardColumns(columnsRes.data as BoardColumnMeta[]);
        } catch (error) {
            console.error('Error fetching filters:', error);
        }
    }, []);

    const fetchTasks = useCallback(async () => {
        if (!user) return;
        try {
            const isElevated = userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER';
            let participantTaskIds: string[] = [];

            if (!isElevated) {
                const { data: participantRows } = await supabase
                    .from('task_assignees')
                    .select('task_id')
                    .eq('user_id', user.id);

                participantTaskIds = (participantRows || []).map((r) => r.task_id).filter(Boolean);
            }

            let query = supabase
                .from('tasks')
                .select(`
                    id,
                    title,
                    status,
                    priority,
                    due_date,
                    created_at,
                    completed_at,
                    assignee_id,
                    project_id,
                    client_id,
                    column_id,
                    category,
                    task_number,
                    total_duration,
                    is_continuous,
                    client:client_id(id, name),
                    project:projects(
                        id,
                        name,
                        client_id,
                        client:client_id(id, name)
                    ),
                    assignee:users!tasks_assignee_id_fkey(full_name, avatar_url),
                    creator:users!tasks_created_by_fkey(id, full_name),
                    task_assignees(user_id, completed_at)
                `)
                .order('created_at', { ascending: false });

            if (!isElevated) {
                const orFilters = [`assignee_id.eq.${user.id}`];
                if (participantTaskIds.length > 0) {
                    orFilters.push(`id.in.(${participantTaskIds.join(',')})`);
                }
                query = query.or(orFilters.join(','));
            }

            const { data, error } = await query;
            if (error) throw error;

            const formattedTasks: Task[] = (data || []).map((task: any) => {
                const client = unwrapRelation(task.client);
                const project = unwrapRelation(task.project);
                const assignee = unwrapRelation(task.assignee);
                const creator = unwrapRelation(task.creator);
                const projectClient = unwrapRelation(project?.client);

                return {
                    ...task,
                    client: client ? { id: client.id, name: client.name } : null,
                    project: project
                        ? {
                            id: project.id,
                            name: project.name,
                            client_id: project.client_id,
                            client: projectClient ? { id: projectClient.id, name: projectClient.name } : null,
                        }
                        : null,
                    assignee: assignee
                        ? { full_name: assignee.full_name, avatar_url: assignee.avatar_url }
                        : null,
                    creator: creator ? { id: creator.id, full_name: creator.full_name } : null,
                };
            });

            setTasks(formattedTasks);
        } catch (error) {
            console.error('Error fetching tasks:', error);
        }
    }, [user, userProfile?.role]);

    const handlePauseTimer = useCallback(async () => {
        if (!activeTimeLogId) return;
        try {
            const { data: logEntry } = await supabase
                .from('time_logs')
                .select('start_time')
                .eq('id', activeTimeLogId)
                .single();

            if (!logEntry) return;

            const startTime = new Date(logEntry.start_time).getTime();
            const finalDuration = Math.max(0, Math.floor((Date.now() - startTime) / 1000));

            const { error } = await supabase
                .from('time_logs')
                .update({
                    end_time: new Date().toISOString(),
                    duration_seconds: finalDuration,
                })
                .eq('id', activeTimeLogId);

            if (error) throw error;

            if (activeTimerTask) {
                await supabase
                    .from('tasks')
                    .update({ status: 'WAITING_CLIENT' })
                    .eq('id', activeTimerTask.id);
            }

            checkActiveTimer();
            fetchTasks();
            window.dispatchEvent(new Event('taskUpdated'));
        } catch (error) {
            console.error('Error pausing timer:', error);
        }
    }, [activeTimeLogId, activeTimerTask, checkActiveTimer, fetchTasks]);

    useEffect(() => {
        fetchTasks();
        fetchFilters();
        checkActiveTimer();
        checkActiveTeamLogs();

        // Poll team activity every 20s (much lighter than 5s)
        const teamPoll = setInterval(() => {
            checkActiveTeamLogs();
        }, 20_000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                checkActiveTimer();
                checkActiveTeamLogs();
            }
        };

        const handleTaskUpdated = () => {
            fetchTasks();
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleVisibilityChange);
        window.addEventListener('taskUpdated', handleTaskUpdated);

        return () => {
            clearInterval(teamPoll);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleVisibilityChange);
            window.removeEventListener('taskUpdated', handleTaskUpdated);
        };
    }, [fetchTasks, fetchFilters, checkActiveTimer, checkActiveTeamLogs]);

    // Timer tick (pure local calculation, zero DB spam)
    useEffect(() => {
        if (!activeTimerTask) return;
        const interval = setInterval(() => {
            if (activeStartTime) {
                setTimerElapsedTime(Math.max(0, Math.floor((Date.now() - activeStartTime) / 1000)));
            } else {
                setTimerElapsedTime((prev) => prev + 1);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [activeTimerTask, activeStartTime]);

    // Auto-pause daily journey check (local every 30s — no 1-second Supabase queries!)
    useEffect(() => {
        if (!activeTimerTask || !activeStartTime || !activeTimeLogId) return;

        const limitHours = Number(settings?.daily_journey_hours ?? 8);
        const limitSeconds = (Number.isFinite(limitHours) && limitHours > 0 ? limitHours : 8) * 3600;

        const checkLimit = () => {
            const realElapsed = Math.floor((Date.now() - activeStartTime) / 1000);
            if (realElapsed >= limitSeconds) {
                toast.warning('Limite diário atingido. Timer pausado automaticamente.');
                handlePauseTimer();
            }
        };

        const interval = setInterval(checkLimit, 30_000);
        return () => clearInterval(interval);
    }, [activeTimerTask, activeStartTime, activeTimeLogId, settings?.daily_journey_hours, handlePauseTimer]);

    const columnsById = useMemo(() => {
        const map = new Map<string, BoardColumnMeta>();
        boardColumns.forEach((col) => map.set(String(col.id), col));
        return map;
    }, [boardColumns]);

    const clientsById = useMemo(() => {
        const map = new Map<string, Client>();
        clients.forEach((c) => map.set(c.id, c));
        return map;
    }, [clients]);

    const isTaskInDoneColumn = useCallback(
        (task: Task): boolean => {
            if (task.status === 'DONE') return true;
            const col = task.column_id ? columnsById.get(String(task.column_id)) : null;
            if (col?.statuses?.includes('DONE')) return true;
            if (col?.title && DONE_TITLE_REGEX.test(col.title)) return true;
            return false;
        },
        [columnsById]
    );

    const isTaskInReview = useCallback(
        (task: Task): boolean => {
            if (isTaskInDoneColumn(task)) return false;
            const upperStatus = (task.status || '').toUpperCase();
            if (upperStatus === 'REVIEW' || REVIEW_TITLE_REGEX.test(upperStatus)) return true;
            const col = task.column_id ? columnsById.get(String(task.column_id)) : null;
            if (col?.statuses?.includes('REVIEW')) return true;
            if (col?.title && REVIEW_TITLE_REGEX.test(col.title)) return true;
            return false;
        },
        [columnsById, isTaskInDoneColumn]
    );

    const isUserAssigned = useCallback((task: Task, userId?: string): boolean => {
        if (!userId) return false;
        if (task.assignee_id === userId) return true;
        return Boolean(task.task_assignees?.some((a) => a.user_id === userId));
    }, []);

    const getUserCompletionDate = useCallback((task: Task, userId?: string): string | null => {
        if (!userId) return null;
        const entry = task.task_assignees?.find((a) => a.user_id === userId && a.completed_at);
        return entry?.completed_at || null;
    }, []);

    const isDoneForCurrentView = useCallback(
        (task: Task): boolean => {
            if (isTaskInDoneColumn(task)) return true;
            if (ownerFilter === 'MINE' && user?.id) {
                return Boolean(getUserCompletionDate(task, user.id));
            }
            return false;
        },
        [isTaskInDoneColumn, ownerFilter, user?.id, getUserCompletionDate]
    );

    // Filter Logic (supports assignee_id + task_assignees + creator for Admin/Manager)
    const filteredTasks = useMemo(() => {
        return tasks.filter((task) => {
            if (ownerFilter === 'MINE') {
                if (!user) return false;
                const assigned = isUserAssigned(task, user.id);
                const isCreator =
                    (userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER') &&
                    task.creator?.id === user.id;

                if (!assigned && !isCreator) return false;
            }

            if (entityFilter.type === 'PROJECT') {
                if (task.project_id !== entityFilter.id) return false;
            } else if (entityFilter.type === 'CLIENT') {
                const taskClientId = task.client_id;
                const projectClientId = task.project?.client_id;
                if (taskClientId !== entityFilter.id && projectClientId !== entityFilter.id) return false;
            }

            return true;
        });
    }, [tasks, ownerFilter, user, userProfile?.role, entityFilter, isUserAssigned]);

    // Reset done column pagination when filters change
    useEffect(() => {
        setVisibleDoneCount(10);
    }, [ownerFilter, entityFilter.type, entityFilter.id]);

    // Derived Columns
    const { openTasks, pausedTasks, doneTasks } = useMemo(() => {
        const open: Task[] = [];
        const paused: Task[] = [];
        const done: Task[] = [];

        filteredTasks.forEach((t) => {
            if (isDoneForCurrentView(t)) {
                done.push(t);
            } else if (t.status === 'WAITING_CLIENT' || t.status === 'PAUSED') {
                paused.push(t);
            } else {
                open.push(t);
            }
        });

        // Order done tasks by most recent completion first
        done.sort((a, b) => {
            const dateA = new Date(a.completed_at || getUserCompletionDate(a, user?.id) || a.created_at).getTime();
            const dateB = new Date(b.completed_at || getUserCompletionDate(b, user?.id) || b.created_at).getTime();
            return dateB - dateA;
        });

        return { openTasks: open, pausedTasks: paused, doneTasks: done };
    }, [filteredTasks, isDoneForCurrentView, getUserCompletionDate, user?.id]);

    const visibleDoneTasks = useMemo(
        () => doneTasks.slice(0, visibleDoneCount),
        [doneTasks, visibleDoneCount]
    );

    // Smart Suggestion Logic: ONLY tasks assigned to user that are NOT done AND where user has NOT delivered their part
    const suggestedTask = useMemo(() => {
        if (!user?.id) return null;

        const candidates = filteredTasks.filter((t) => {
            if (!isUserAssigned(t, user.id)) return false;
            if (isTaskInDoneColumn(t)) return false;
            if (getUserCompletionDate(t, user.id)) return false;
            return true;
        });

        if (candidates.length === 0) return null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const priorityWeight: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };

        return [...candidates].sort((a, b) => {
            const aOverdue = a.due_date ? parseDueDateLocal(a.due_date) < today : false;
            const bOverdue = b.due_date ? parseDueDateLocal(b.due_date) < today : false;
            if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;

            const diffPriority = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
            if (diffPriority !== 0) return diffPriority;

            if (a.due_date && b.due_date) {
                return parseDueDateLocal(a.due_date).getTime() - parseDueDateLocal(b.due_date).getTime();
            }
            if (a.due_date) return -1;
            if (b.due_date) return 1;
            return 0;
        })[0];
    }, [filteredTasks, user?.id, isUserAssigned, isTaskInDoneColumn, getUserCompletionDate]);

    // Dashboard Metrics (100% consistent with active filters, local timezone, and multi-assignees)
    const metrics = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayKey = toLocalDateKey(today);

        const weekStart = getStartOfWeek(today, { weekStartsOn: 1 });
        weekStart.setHours(0, 0, 0, 0);

        let dueToday = 0;
        let overdue = 0;
        let waitingReview = 0;
        let doneThisWeek = 0;

        filteredTasks.forEach((task) => {
            const doneForView = isDoneForCurrentView(task);

            if (doneForView) {
                const completedAtStr =
                    ownerFilter === 'MINE'
                        ? getUserCompletionDate(task, user?.id) || task.completed_at
                        : task.completed_at;
                if (completedAtStr) {
                    const completed = new Date(completedAtStr);
                    completed.setHours(0, 0, 0, 0);
                    if (completed >= weekStart) {
                        doneThisWeek++;
                    }
                }
                return;
            }

            if (isTaskInReview(task)) {
                waitingReview++;
            }

            if (task.due_date) {
                const dueKey = task.due_date.split('T')[0];
                if (dueKey === todayKey) {
                    dueToday++;
                } else if (parseDueDateLocal(task.due_date) < today) {
                    overdue++;
                }
            }
        });

        return { dueToday, overdue, waitingReview, doneThisWeek };
    }, [filteredTasks, isDoneForCurrentView, isTaskInReview, ownerFilter, getUserCompletionDate, user?.id]);

    const overdueCount = useCountUp(metrics.overdue);
    const dueTodayCount = useCountUp(metrics.dueToday);
    const reviewCount = useCountUp(metrics.waitingReview);
    const doneWeekCount = useCountUp(metrics.doneThisWeek);

    const resolveClientName = useCallback(
        (task: Task): string | null => {
            if (task.client?.name) return task.client.name;
            if (task.project?.client?.name) return task.project.client.name;
            const lookupId = task.client_id || task.project?.client_id;
            if (lookupId) {
                const found = clientsById.get(lookupId);
                if (found) return found.name;
            }
            return task.project?.name || null;
        },
        [clientsById]
    );

    // Quick Action Handlers
    const handleEdit = (task: Task) => {
        setEditTaskNumber(String(task.task_number));
        setIsDrawerOpen(true);
    };

    const handleCloneSuccess = (newTask: any) => {
        fetchTasks();
        if (newTask?.task_number) {
            setEditTaskNumber(String(newTask.task_number));
            setIsDrawerOpen(true);
        }
    };

    const handleUpdateList = () => {
        fetchTasks();
    };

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
            const doneCol = boardColumns.find(
                (col) => col.statuses?.includes('DONE') || DONE_TITLE_REGEX.test(col.title)
            );

            const updates: Record<string, any> = {
                status: 'DONE',
                completed_at: new Date().toISOString(),
            };

            if (doneCol) {
                updates.column_id = doneCol.id;
            }

            const { error } = await supabase.from('tasks').update(updates).eq('id', task.id);
            if (error) throw error;

            toast.success('Tarefa concluída!');
            fetchTasks();
            window.dispatchEvent(new Event('taskUpdated'));
        } catch (error: any) {
            console.error(error);
            toast.error(error?.message || 'Erro ao concluir tarefa');
        }
    };

    const formatTimer = (totalSeconds: number) => {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        return {
            h: hours.toString().padStart(2, '0'),
            m: minutes.toString().padStart(2, '0'),
            s: seconds.toString().padStart(2, '0'),
        };
    };

    const currentTimerDisplay = activeTimerTask
        ? formatTimer(timerHistoricTime + timerElapsedTime)
        : { h: '00', m: '00', s: '00' };

    const todayMidnight = useMemo(() => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d.getTime();
    }, []);

    return (
        <div className="nf-dashboard-shell">
            <Header title="Dashboard" />

            <div className="nf-dashboard-scroll">
                <div className="nf-dashboard-layout">
                    {/* Filter / Action Bar */}
                    <div className="nf-dashboard-toolbar">
                        <div className="nf-dashboard-toolbar-filters">
                            <div className="nf-dashboard-owner-switch">
                                <button
                                    type="button"
                                    onClick={() => setOwnerFilter('MINE')}
                                    className={`nf-dashboard-owner-button ${ownerFilter === 'MINE' ? 'nf-dashboard-owner-button--active' : ''}`}
                                >
                                    Minhas Tarefas
                                </button>
                                {(userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER') && (
                                    <button
                                        type="button"
                                        onClick={() => setOwnerFilter('ALL')}
                                        className={`nf-dashboard-owner-button ${ownerFilter === 'ALL' ? 'nf-dashboard-owner-button--active' : ''}`}
                                    >
                                        Todas
                                    </button>
                                )}
                            </div>

                            {/* Dropdown Filter */}
                            <div className="nf-dashboard-filter-wrap" ref={filterDropdownRef}>
                                <button
                                    type="button"
                                    onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                                    className={`nf-dashboard-filter-button ${showFilterDropdown ? 'nf-dashboard-filter-button--open' : entityFilter.type ? 'nf-dashboard-filter-button--selected' : ''}`}
                                >
                                    <span className="material-symbols-outlined nf-dashboard-filter-icon">filter_alt</span>
                                    <span className="nf-dashboard-filter-label">{entityFilter.name || 'Projetos ou Clientes'}</span>
                                    {entityFilter.type ? (
                                        <span
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setEntityFilter({ type: null, id: null, name: null });
                                            }}
                                            className="material-symbols-outlined nf-dashboard-filter-clear"
                                        >
                                            close
                                        </span>
                                    ) : (
                                        <span className={`material-symbols-outlined nf-dashboard-filter-chevron ${showFilterDropdown ? 'nf-dashboard-filter-chevron--open' : ''}`}>
                                            expand_more
                                        </span>
                                    )}
                                </button>

                                {showFilterDropdown && (
                                    <div className="nf-dashboard-filter-menu">
                                        <div className="nf-dashboard-filter-menu-scroll">
                                            {clients.length > 0 && (
                                                <div className="nf-dashboard-filter-section nf-dashboard-filter-section--bordered">
                                                    <p className="nf-dashboard-filter-section-label">Clientes</p>
                                                    {clients.map((client) => (
                                                        <button
                                                            key={client.id}
                                                            type="button"
                                                            onClick={() => {
                                                                setEntityFilter({ type: 'CLIENT', id: client.id, name: client.name });
                                                                setShowFilterDropdown(false);
                                                            }}
                                                            className="nf-dashboard-filter-option"
                                                        >
                                                            <span>{client.name}</span>
                                                            {entityFilter.type === 'CLIENT' && entityFilter.id === client.id && (
                                                                <span className="material-symbols-outlined nf-dashboard-filter-check">check</span>
                                                            )}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}

                                            {projects.length > 0 && (
                                                <div className="nf-dashboard-filter-section">
                                                    <p className="nf-dashboard-filter-section-label">Projetos</p>
                                                    {projects.map((project) => (
                                                        <button
                                                            key={project.id}
                                                            type="button"
                                                            onClick={() => {
                                                                setEntityFilter({ type: 'PROJECT', id: project.id, name: project.name });
                                                                setShowFilterDropdown(false);
                                                            }}
                                                            className="nf-dashboard-filter-option"
                                                        >
                                                            <span>{project.name}</span>
                                                            {entityFilter.type === 'PROJECT' && entityFilter.id === project.id && (
                                                                <span className="material-symbols-outlined nf-dashboard-filter-check">check</span>
                                                            )}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}

                                            {clients.length === 0 && projects.length === 0 && (
                                                <div className="nf-dashboard-filter-empty">Nenhum filtro disponível</div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <button type="button" onClick={() => navigate('/tasks/new')} className="nf-dashboard-new-task">
                            <span className="material-symbols-outlined">add</span>
                            <span>Nova Tarefa</span>
                        </button>
                    </div>

                    {/* Widgets Section */}
                    <section className="nf-dashboard-overview">
                        {/* Metrics & Timer Container */}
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
                                        <span>REVISÃO</span>
                                    </div>
                                    <div className="nf-dashboard-stat-value">{reviewCount}</div>
                                    <div className="nf-dashboard-stat-track">
                                        <div
                                            className="nf-dashboard-stat-fill"
                                            style={{ width: `${Math.min(metrics.waitingReview * 10, 100)}%` }}
                                        ></div>
                                    </div>
                                </div>

                                {/* Concluídas (Semana) */}
                                <div className="nf-dashboard-stat nf-dashboard-stat--done" title="Concluídas nesta semana">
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
                                            <span
                                                className={`nf-dashboard-timer-status ${
                                                    activeTimerTask
                                                        ? 'nf-dashboard-timer-status--active'
                                                        : suggestedTask
                                                            ? 'nf-dashboard-timer-status--suggested'
                                                            : 'nf-dashboard-timer-status--idle'
                                                }`}
                                            >
                                                {activeTimerTask ? 'Em Andamento' : suggestedTask ? 'Sugestão Inteligente' : 'Sem Atividade'}
                                            </span>
                                            <span className="nf-dashboard-timer-client">
                                                • {(() => {
                                                    const t = activeTimerTask || suggestedTask;
                                                    if (!t) return 'Geral';
                                                    return t.client?.name || t.project?.client?.name || t.project?.name || 'Geral';
                                                })()}
                                            </span>
                                        </div>
                                        <h3
                                            className="nf-dashboard-timer-task-title"
                                            onClick={() => (activeTimerTask || suggestedTask) && navigate(`/tasks/${(activeTimerTask || suggestedTask).task_number}`)}
                                        >
                                            {activeTimerTask?.title || suggestedTask?.title || 'Nenhuma tarefa pendente'}
                                        </h3>
                                        <p className="nf-dashboard-timer-hint">
                                            {activeTimerTask
                                                ? `Responsável: ${activeTimerTask.assignee?.full_name || 'Você'}`
                                                : suggestedTask
                                                    ? 'Sua próxima missão. Clique para iniciar.'
                                                    : 'Todas as suas tarefas atribuídas estão em dia.'}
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
                                                type="button"
                                                onClick={handlePauseTimer}
                                                className="nf-dashboard-timer-control nf-dashboard-timer-control--pause"
                                                title="Pausar Timer"
                                            >
                                                <span className="material-symbols-outlined">pause</span>
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={(e) => suggestedTask && handleStartTask(e, suggestedTask)}
                                                className={`nf-dashboard-timer-control ${suggestedTask ? 'nf-dashboard-timer-control--start' : 'nf-dashboard-timer-control--disabled'}`}
                                                disabled={!suggestedTask}
                                                title={suggestedTask ? 'Iniciar Tarefa Sugerida' : 'Nenhuma tarefa para iniciar'}
                                            >
                                                <span className="material-symbols-outlined">play_arrow</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Productivity Widget */}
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
                                    type="button"
                                    onClick={() => navigate('/tasks/new?status=TODO')}
                                    className="nf-dashboard-add-task-link"
                                    title="Nova tarefa"
                                >
                                    <span className="material-symbols-outlined">add</span>
                                </button>
                            </div>

                            {openTasks.map((task) => {
                                const displayClient = resolveClientName(task);
                                const inReview = isTaskInReview(task);
                                const isUrgentDue = task.due_date ? parseDueDateLocal(task.due_date).getTime() <= todayMidnight : false;
                                let totalSeconds = task.total_duration || 0;
                                if (activeTimerTask?.id === task.id) totalSeconds += timerElapsedTime;

                                return (
                                    <div
                                        key={task.id}
                                        onClick={() => navigate(`/tasks/${task.task_number}`)}
                                        className={`nf-dashboard-task-card nf-dashboard-task-card--open ${
                                            task.priority === 'HIGH'
                                                ? 'nf-dashboard-task-card--high'
                                                : task.priority === 'MEDIUM'
                                                    ? 'nf-dashboard-task-card--medium'
                                                    : ''
                                        } ${inReview ? 'nf-dashboard-task-card--review' : ''}`}
                                    >
                                        <div className="nf-dashboard-task-quick-actions">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (activeTimerTask?.id === task.id) {
                                                        handlePauseTimer();
                                                    } else {
                                                        handleStartTask(e, task);
                                                    }
                                                }}
                                                className={`nf-dashboard-task-action nf-dashboard-task-action--timer ${activeTimerTask?.id === task.id ? 'nf-dashboard-task-action--active' : ''}`}
                                                title={activeTimerTask?.id === task.id ? 'Pausar Tarefa' : 'Iniciar Tarefa'}
                                            >
                                                <span className="material-symbols-outlined">
                                                    {activeTimerTask?.id === task.id ? 'pause' : 'play_arrow'}
                                                </span>
                                            </button>
                                            <button
                                                type="button"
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
                                                {displayClient && (
                                                    <span className="nf-dashboard-task-client-badge">{displayClient}</span>
                                                )}
                                                {inReview && <span className="nf-dashboard-task-review-badge">Revisão</span>}
                                                {(userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER') &&
                                                    task.creator?.id === user?.id &&
                                                    !isUserAssigned(task, user?.id) && (
                                                        <div className="nf-dashboard-task-delegated">
                                                            <span>Delegada</span>
                                                            {task.assignee?.avatar_url && (
                                                                <img
                                                                    src={task.assignee.avatar_url}
                                                                    className="nf-dashboard-task-delegated-avatar"
                                                                    alt="Responsável"
                                                                />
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
                                                            <div className={`nf-dashboard-task-due ${isUrgentDue ? 'nf-dashboard-task-due--urgent' : ''}`}>
                                                                <span className="material-symbols-outlined">calendar_today</span>
                                                                <span>
                                                                    {parseDueDateLocal(task.due_date).toLocaleDateString('pt-BR', {
                                                                        day: '2-digit',
                                                                        month: '2-digit',
                                                                    })}
                                                                </span>
                                                            </div>
                                                        ) : task.is_continuous ? (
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
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="nf-dashboard-task-footer-badges">
                                                {totalSeconds > 0 && activeTimerTask?.id !== task.id && (
                                                    <div className="nf-dashboard-task-time" title="Tempo Total">
                                                        <span className="material-symbols-outlined">schedule</span>
                                                        <span>
                                                            {formatTimer(totalSeconds).h}:{formatTimer(totalSeconds).m}:{formatTimer(totalSeconds).s}
                                                        </span>
                                                    </div>
                                                )}

                                                {activeTeamLogs[task.id] && (
                                                    <div className="nf-dashboard-task-live" title={`Em andamento por: ${activeTeamLogs[task.id].user_name}`}>
                                                        <span className="nf-dashboard-task-live-dot"></span>
                                                        <span className="nf-dashboard-task-live-name">
                                                            {activeTeamLogs[task.id].user_name.split(' ')[0]}
                                                        </span>
                                                    </div>
                                                )}

                                                {task.assignee ? (
                                                    <div className="nf-dashboard-task-assignee" title={task.assignee.full_name}>
                                                        {task.assignee.full_name.charAt(0).toUpperCase()}
                                                    </div>
                                                ) : (
                                                    <div className="nf-dashboard-task-assignee nf-dashboard-task-assignee--empty"></div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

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
                                    type="button"
                                    onClick={() => navigate('/tasks/new?status=WAITING_CLIENT')}
                                    className="nf-dashboard-add-task-link"
                                    title="Nova tarefa em pausa"
                                >
                                    <span className="material-symbols-outlined">add</span>
                                </button>
                            </div>

                            {pausedTasks.map((task) => {
                                const displayClient = resolveClientName(task);
                                const isOverdue = task.due_date ? parseDueDateLocal(task.due_date).getTime() < todayMidnight : false;
                                const totalSeconds = task.total_duration || 0;

                                return (
                                    <div
                                        key={task.id}
                                        onClick={() => navigate(`/tasks/${task.task_number}`)}
                                        className="nf-dashboard-task-card nf-dashboard-task-card--paused"
                                    >
                                        <div className="nf-dashboard-task-quick-actions">
                                            <button
                                                type="button"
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
                                            {displayClient && <span className="nf-dashboard-task-client-badge">{displayClient}</span>}
                                        </div>

                                        <h4 className="nf-dashboard-task-title">{task.title}</h4>

                                        <div className="nf-dashboard-task-footer">
                                            <div className="nf-dashboard-task-date-row">
                                                {task.due_date ? (
                                                    <div className={`nf-dashboard-task-due ${isOverdue ? 'nf-dashboard-task-due--urgent' : ''}`}>
                                                        <span className="material-symbols-outlined">calendar_today</span>
                                                        <span>
                                                            {parseDueDateLocal(task.due_date).toLocaleDateString('pt-BR', {
                                                                day: '2-digit',
                                                                month: '2-digit',
                                                            })}
                                                        </span>
                                                    </div>
                                                ) : task.is_continuous ? (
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
                                            </div>

                                            <div className="nf-dashboard-task-footer-badges">
                                                {totalSeconds > 0 && (
                                                    <div className="nf-dashboard-task-time" title="Tempo Total">
                                                        <span className="material-symbols-outlined">schedule</span>
                                                        <span>
                                                            {formatTimer(totalSeconds).h}:{formatTimer(totalSeconds).m}:{formatTimer(totalSeconds).s}
                                                        </span>
                                                    </div>
                                                )}

                                                {task.assignee ? (
                                                    <div className="nf-dashboard-task-assignee nf-dashboard-task-assignee--paused" title={task.assignee.full_name}>
                                                        {task.assignee.full_name.slice(0, 2).toUpperCase()}
                                                    </div>
                                                ) : (
                                                    <div className="nf-dashboard-task-assignee nf-dashboard-task-assignee--empty"></div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {pausedTasks.length === 0 && <p className="nf-dashboard-task-empty">Nenhuma tarefa por aqui</p>}
                        </div>

                        {/* Concluído Column (Paginated) */}
                        <div className="nf-dashboard-task-column nf-dashboard-task-column--done">
                            <div className="nf-dashboard-task-column-header">
                                <div className="nf-dashboard-task-column-title">
                                    <div className="nf-dashboard-task-column-dot"></div>
                                    <h3>Concluído</h3>
                                    <span className="nf-dashboard-task-column-count">{doneTasks.length}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => navigate('/tasks/new?status=DONE')}
                                    className="nf-dashboard-add-task-link"
                                    title="Nova tarefa"
                                >
                                    <span className="material-symbols-outlined">add</span>
                                </button>
                            </div>

                            {visibleDoneTasks.map((task) => {
                                const displayClient = resolveClientName(task);
                                const totalSeconds = task.total_duration || 0;
                                const userDeliveredOnly =
                                    !isTaskInDoneColumn(task) && Boolean(getUserCompletionDate(task, user?.id));

                                return (
                                    <div
                                        key={task.id}
                                        onClick={() => navigate(`/tasks/${task.task_number}`)}
                                        className="nf-dashboard-task-card nf-dashboard-task-card--done"
                                    >
                                        <div className="nf-dashboard-task-quick-actions">
                                            <TaskActionMenu
                                                task={task}
                                                onEdit={() => handleEdit(task)}
                                                onClone={handleCloneSuccess}
                                                onUpdate={handleUpdateList}
                                            />
                                        </div>

                                        <div className="nf-dashboard-task-meta-header">
                                            {displayClient && (
                                                <span className="nf-dashboard-task-client-badge nf-dashboard-task-client-badge--done">
                                                    {displayClient}
                                                </span>
                                            )}
                                            <span className="material-symbols-outlined nf-dashboard-task-done-icon">check_circle</span>
                                        </div>

                                        <h4 className="nf-dashboard-task-title nf-dashboard-task-title--done">{task.title}</h4>

                                        <div className="nf-dashboard-task-footer nf-dashboard-task-footer--done">
                                            <span className="nf-dashboard-task-done-label">
                                                {userDeliveredOnly ? 'Sua parte entregue' : 'Concluído'}
                                            </span>
                                            <div className="nf-dashboard-task-footer-badges">
                                                {totalSeconds > 0 && (
                                                    <div className="nf-dashboard-task-time nf-dashboard-task-time--muted" title="Tempo Total">
                                                        <span className="material-symbols-outlined">schedule</span>
                                                        <span>
                                                            {formatTimer(totalSeconds).h}:{formatTimer(totalSeconds).m}:{formatTimer(totalSeconds).s}
                                                        </span>
                                                    </div>
                                                )}
                                                {task.assignee ? (
                                                    <div className="nf-dashboard-task-assignee" title={task.assignee.full_name}>
                                                        {task.assignee.full_name.charAt(0).toUpperCase()}
                                                    </div>
                                                ) : (
                                                    <div className="nf-dashboard-task-assignee nf-dashboard-task-assignee--empty"></div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {visibleDoneTasks.length < doneTasks.length && (
                                <button
                                    type="button"
                                    onClick={() => setVisibleDoneCount((prev) => prev + DONE_VISIBLE_STEP)}
                                    className="nf-dashboard-load-more"
                                >
                                    Mostrar mais ({doneTasks.length - visibleDoneTasks.length} restantes)
                                </button>
                            )}

                            {doneTasks.length === 0 && <p className="nf-dashboard-task-empty">Nenhuma tarefa por aqui</p>}
                        </div>
                    </section>
                </div>
            </div>

            <TaskEditDrawer
                isOpen={isDrawerOpen}
                onClose={() => {
                    setIsDrawerOpen(false);
                    setEditTaskNumber(undefined);
                }}
                taskNumber={editTaskNumber}
                onSuccess={handleUpdateList}
            />
        </div>
    );
}
