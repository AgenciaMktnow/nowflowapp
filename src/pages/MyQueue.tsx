import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import Header from '../components/layout/Header/Header';
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd';
import Dropdown from '../components/common/Dropdown';
import TaskActionMenu from '../components/TaskActionMenu';
import TaskEditDrawer from '../components/TaskEditDrawer';
import SelectDropdown from '../components/SelectDropdown';
import MultiSelectDropdown from '../components/MultiSelectDropdown';
import WorkloadBoard from '../components/WorkloadBoard';
import { taskService } from '../services/task.service';
import UserAvatar from '../components/common/UserAvatar';
import { isTaskAssignedToUser, matchesQueueStatus, mergeUserAssignment } from '../utils/myQueue';
import { useCredentialAccess } from '../hooks/useCredentialAccess';
import ClientCredentialsDrawer from '../components/credentials/ClientCredentialsDrawer';

type Task = {
    id: string;
    title: string;
    status: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'WAITING_CLIENT' | 'REVIEW' | 'DONE';
    priority: 'LOW' | 'MEDIUM' | 'HIGH';
    due_date: string;
    created_at: string;
    created_by?: string;
    assignee_id?: string;
    project_id?: string;
    client_id?: string;
    queue_position?: number;
    position?: number | null;
    project?: {
        name: string;
        client_id?: string;
        client?: { name: string };
    };
    client?: { name: string };
    assignee?: {
        full_name: string;
        avatar_url?: string;
    };
    creator?: {
        id: string;
        full_name: string;
    };
    task_number: number;
    total_duration?: number | null;
    time_logs?: { duration_seconds: number | null }[];

    // Board logic
    board_id?: string; // Resolved effective board ID
    task_boards?: { board_id: string }[];
    task_assignees?: {
        user_id: string;
        queue_position?: number | null;
        completed_at?: string | null;
        user?: {
            id: string;
            full_name: string;
            avatar_url?: string | null;
        };
    }[];
    column_id?: string;
    is_continuous?: boolean;
};

const queueMemoryCache = new Map<string, { tasks: Task[]; kanbanColumns: Record<string, any[]> }>();

const QueueLoadingSkeleton = () => (
    <div className="nf-queue-loading-list" role="status" aria-label="Carregando tarefas">
        {[0, 1, 2].map(index => (
            <div
                key={index}
                className="nf-queue-loading-row"
            >
                <div className="nf-queue-skeleton nf-queue-skeleton--icon" />
                <div className="nf-queue-loading-copy">
                    <div className="nf-queue-loading-tags">
                        <div className="nf-queue-skeleton nf-queue-skeleton--tag-wide" />
                        <div className="nf-queue-skeleton nf-queue-skeleton--tag" />
                    </div>
                    <div className="nf-queue-skeleton nf-queue-skeleton--title" />
                    <div className="nf-queue-skeleton nf-queue-skeleton--meta" />
                </div>
                <div className="nf-queue-skeleton nf-queue-skeleton--controls" />
                <div className="nf-queue-loading-avatars">
                    <div className="nf-queue-skeleton nf-queue-skeleton--avatar" />
                    <div className="nf-queue-skeleton nf-queue-skeleton--avatar" />
                </div>
            </div>
        ))}
        <span className="nf-visually-hidden">Carregando tarefas da sua fila...</span>
    </div>
);

export default function MyQueue() {
    const { user, userProfile } = useAuth();
    const navigate = useNavigate();
    const { canAccessClientCredentials } = useCredentialAccess();
    const [tasks, setTasks] = useState<Task[]>(() => {
        const key = user?.id ? `${user.id}:OPEN` : '';
        return (key && queueMemoryCache.get(key)?.tasks) || [];
    });
    const taskRequestId = useRef(0);
    const [isLoadingTasks, setIsLoadingTasks] = useState(() => {
        const key = user?.id ? `${user.id}:OPEN` : '';
        return !(key && queueMemoryCache.has(key));
    });
    const [showLoadingSkeleton, setShowLoadingSkeleton] = useState(false);
    const [displayTasks, setDisplayTasks] = useState<Task[]>([]);
    const [activeTab, setActiveTab] = useState<'MINE' | 'CREATED' | 'REVIEW'>('MINE');
    const [viewMode, setViewMode] = useState<'PERSONAL' | 'WORKLOAD'>('PERSONAL');

    // Workload View State
    const [teams, setTeams] = useState<any[]>([]);
    const [selectedTeam, setSelectedTeam] = useState<string>('');
    const [availableUsers, setAvailableUsers] = useState<any[]>([]);
    const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

    const [activeTimerTask, setActiveTimerTask] = useState<any>(null);
    const [timerElapsedTime, setTimerElapsedTime] = useState(0);
    const [historicTime, setHistoricTime] = useState(0); // Add state for historic time
    const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

    useEffect(() => {
        if (!isLoadingTasks || tasks.length > 0) {
            setShowLoadingSkeleton(false);
            return;
        }

        const timer = window.setTimeout(() => setShowLoadingSkeleton(true), 300);
        return () => window.clearTimeout(timer);
    }, [isLoadingTasks, tasks.length]);

    // Lazy-fetch Workload filters only when user switches to WORKLOAD mode
    useEffect(() => {
        if (viewMode !== 'WORKLOAD' || teams.length > 0) return;
        const fetchTeams = async () => {
            const { data } = await supabase.from('teams').select('id, name').order('name');
            if (data) setTeams(data);
        };
        fetchTeams();
    }, [viewMode, teams.length]);

    // Fetch Users when Team Changes (only in WORKLOAD mode)
    useEffect(() => {
        if (viewMode !== 'WORKLOAD') return;
        setSelectedUserIds([]);
        const fetchUsers = async () => {
            let query = supabase.from('users').select('id, full_name, avatar_url').order('full_name');

            if (selectedTeam) {
                const { data: teamMembers } = await supabase.from('user_teams').select('user_id').eq('team_id', selectedTeam);
                const memberIds = teamMembers?.map(tm => tm.user_id) || [];
                if (memberIds.length > 0) {
                    query = query.in('id', memberIds);
                } else {
                    setAvailableUsers([]);
                    return;
                }
            }

            const { data } = await query;
            if (data) setAvailableUsers(data);
        };

        fetchUsers();
    }, [viewMode, selectedTeam]);

    // Quick Actions State
    const [editTaskNumber, setEditTaskNumber] = useState<string | null>(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [credentialsDrawerClient, setCredentialsDrawerClient] = useState<{ id: string; name: string } | null>(null);

    const handleEdit = (task: Task) => {
        setEditTaskNumber(String(task.task_number));
        setIsDrawerOpen(true);
    };

    const handleDrawerSuccess = () => {
        setIsDrawerOpen(false);
        setEditTaskNumber(null);
        fetchTasks(); // Refresh list to show changes
        checkActiveTimer(); // Refresh timer to include any manual time added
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



    // Toolbar controls
    const [statusFilter, setStatusFilter] = useState<'OPEN' | 'OPEN_MY_PART_DONE' | 'DELIVERED'>('OPEN');
    const [sortOrder, setSortOrder] = useState<'PRIORITY' | 'TITLE' | 'CREATED_AT' | 'URGENCY' | 'MANUAL'>('MANUAL');

    const isAssignedToCurrentUser = (task: Task) => isTaskAssignedToUser(task, user?.id);

    const compareStablePosition = (a: Task, b: Task) => {
        const aPosition = a.position ?? Number.MAX_SAFE_INTEGER;
        const bPosition = b.position ?? Number.MAX_SAFE_INTEGER;
        return aPosition - bPosition || a.task_number - b.task_number;
    };

    const isDeliveredMode = statusFilter === 'DELIVERED';

    useEffect(() => {
        if (!user?.id) {
            queueMemoryCache.clear();
            return;
        }

        const cacheKey = `${user.id}:${isDeliveredMode ? 'DONE' : 'OPEN'}`;
        const cached = queueMemoryCache.get(cacheKey);
        if (cached) {
            setTasks(cached.tasks);
            if (Object.keys(cached.kanbanColumns).length > 0) {
                setKanbanColumns(cached.kanbanColumns);
            }
            setIsLoadingTasks(false);
        }

        fetchTasks(Boolean(cached));
        checkActiveTimer();
    }, [user?.id, isDeliveredMode]);

    // Separate lightweight timer tick so timer changes never re-fetch the whole queue
    useEffect(() => {
        if (!activeTimerTask?.id) return;
        const interval = setInterval(() => {
            setTimerElapsedTime(prev => prev + 1);
        }, 1000);
        return () => clearInterval(interval);
    }, [activeTimerTask?.id]);

    // Anti-Freeze & Cross-Tab Sync
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                console.log('MyQueue: Tab visible - Resyncing timer...');
                checkActiveTimer();
                fetchTasks(); // Also refresh task list to reflect status changes from other tabs
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleVisibilityChange); // Extra safety for window focus
        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleVisibilityChange);
        };
    }, [user]);

    useEffect(() => {
        let filtered: Task[] = [...tasks];

        // TAB FILTER
        filtered = filtered.filter(task => {
            if (activeTab === 'MINE') return isAssignedToCurrentUser(task);
            if (activeTab === 'CREATED') return task.created_by === user?.id;
            if (activeTab === 'REVIEW') {
                return (
                    (task.status === 'REVIEW' || task.status === 'WAITING_CLIENT') &&
                    (isAssignedToCurrentUser(task) || task.created_by === user?.id)
                );
            }
            return true;
        });

        // STATUS FILTER
        filtered = filtered.filter(task => matchesQueueStatus(task, user?.id, activeTab, statusFilter));

        // SORTING
        filtered.sort((a, b) => {
            switch (sortOrder) {

                case 'PRIORITY': {
                    const priorityRank = { HIGH: 1, MEDIUM: 2, LOW: 3 };
                    return priorityRank[a.priority] - priorityRank[b.priority] || compareStablePosition(a, b);
                }

                case 'TITLE':
                    return a.title.localeCompare(b.title) || a.task_number - b.task_number;

                case 'CREATED_AT':
                    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || a.task_number - b.task_number;

                case 'URGENCY':
                    if (!a.due_date && !b.due_date) return compareStablePosition(a, b);
                    if (!a.due_date) return 1;
                    if (!b.due_date) return -1;
                    return new Date(a.due_date).getTime() - new Date(b.due_date).getTime() || compareStablePosition(a, b);

                case 'MANUAL':
                    return (a.queue_position ?? Number.MAX_SAFE_INTEGER) - (b.queue_position ?? Number.MAX_SAFE_INTEGER) || compareStablePosition(a, b);

                default:
                    return 0;
            }
        });

        setDisplayTasks(filtered);

    }, [tasks, activeTab, statusFilter, sortOrder, user?.id]);

    const [kanbanColumns, setKanbanColumns] = useState<Record<string, any[]>>(() => {
        const key = user?.id ? `${user.id}:OPEN` : '';
        return (key && queueMemoryCache.get(key)?.kanbanColumns) || {};
    });

    // Helper to map variant to statuses (replicated from board.service.ts)
    const getStatusesForVariant = (variant: string): string[] => {
        switch (variant) {
            case 'default': return ['TODO', 'BACKLOG'];
            case 'progress': return ['IN_PROGRESS'];
            case 'review': return ['WAITING_CLIENT', 'REVIEW'];
            case 'done': return ['DONE'];
            default: return ['TODO'];
        }
    };

    const fetchTasks = async (silent = false) => {
        if (!user) return;
        const requestId = ++taskRequestId.current;
        const cacheKey = `${user.id}:${isDeliveredMode ? 'DONE' : 'OPEN'}`;
        if (!silent && !queueMemoryCache.has(cacheKey)) {
            setIsLoadingTasks(true);
        }
        try {
            const { data: assignmentRows, error: assignmentError } = await supabase
                .from('task_assignees')
                .select('task_id, user_id, queue_position, completed_at')
                .eq('user_id', user.id);

            if (assignmentError) throw assignmentError;

            const assignedTaskIds = assignmentRows?.map(row => row.task_id) || [];
            const ownershipFilters = [`assignee_id.eq.${user.id}`, `created_by.eq.${user.id}`];
            if (assignedTaskIds.length > 0) ownershipFilters.push(`id.in.(${assignedTaskIds.join(',')})`);

            let tasksQuery = supabase
                .from('tasks')
                .select(`
                    id, task_number, title, status, priority, due_date,
                    created_at, created_by, assignee_id, project_id, client_id,
                    position, queue_position, column_id, is_continuous, total_duration,
                    client:client_id(name),
                    project:projects(name, client_id, board_id, client:client_id(name)),
                    assignee:users!tasks_assignee_id_fkey(full_name, avatar_url),
                    creator:users!tasks_created_by_fkey(id, full_name),
                    task_boards(board_id),
                    task_assignees(
                        user_id,
                        queue_position,
                        completed_at,
                        user:users(id, full_name, avatar_url)
                    )
                `)
                .or(ownershipFilters.join(','));

            if (isDeliveredMode) {
                tasksQuery = tasksQuery
                    .eq('status', 'DONE')
                    .order('completed_at', { ascending: false })
                    .limit(50);
            } else {
                tasksQuery = tasksQuery
                    .neq('status', 'DONE')
                    .order('position', { ascending: true })
                    .order('task_number', { ascending: true });
            }

            const { data, error } = await tasksQuery;

            if (error) throw error;
            if (requestId !== taskRequestId.current) return;

            if (data) {
                const assignmentByTaskId = new Map(
                    (assignmentRows || []).map(assignment => [assignment.task_id, assignment]),
                );

                // 1. Resolve Effective Board ID for each task
                const processedTasks = data.map((t: any) => {
                    const explicitBoardId = t.task_boards?.[0]?.board_id;
                    const projectBoardId = t.project?.board_id;
                    const directAssignment = assignmentByTaskId.get(t.id);
                    const taskAssignees = mergeUserAssignment(t.task_assignees, directAssignment);
                    return {
                        ...t,
                        board_id: explicitBoardId || projectBoardId,
                        task_assignees: taskAssignees,
                        queue_position: directAssignment?.queue_position
                            ?? taskAssignees.find((assignment: any) => assignment.user_id === user.id)?.queue_position
                            ?? t.queue_position,
                    };
                });

                // Render tasks immediately without blocking on board_columns waterfall
                const sortedTasks = (processedTasks || []).sort((a: any, b: any) => {
                    if (a.position === null && b.position === null) return a.task_number - b.task_number;
                    if (a.position === null) return 1;
                    if (b.position === null) return -1;
                    return a.position - b.position || a.task_number - b.task_number;
                });
                setTasks(sortedTasks);
                setIsLoadingTasks(false);
                queueMemoryCache.set(cacheKey, {
                    tasks: sortedTasks,
                    kanbanColumns: queueMemoryCache.get(cacheKey)?.kanbanColumns || kanbanColumns,
                });

                // 2. Fetch columns for unique Board IDs in background (non-blocking)
                const uniqueBoardIds = Array.from(new Set(processedTasks.map((t: any) => t.board_id).filter(Boolean))) as string[];

                if (uniqueBoardIds.length > 0) {
                    supabase
                        .from('board_columns')
                        .select('id, board_id, title, variant, position')
                        .in('board_id', uniqueBoardIds)
                        .order('position', { ascending: true })
                        .then(({ data: colsData }) => {
                            if (requestId !== taskRequestId.current || !colsData) return;
                            const colsMap: Record<string, any[]> = {};
                            colsData.forEach(col => {
                                if (!colsMap[col.board_id]) colsMap[col.board_id] = [];
                                colsMap[col.board_id].push({
                                    ...col,
                                    statuses: getStatusesForVariant(col.variant)
                                });
                            });
                            setKanbanColumns(colsMap);
                            const existingCache = queueMemoryCache.get(cacheKey);
                            if (existingCache) {
                                queueMemoryCache.set(cacheKey, { ...existingCache, kanbanColumns: colsMap });
                            }
                        });
                }
            }
        } catch (error) {
            console.error('Error fetching queue:', error);
        } finally {
            if (requestId === taskRequestId.current) setIsLoadingTasks(false);
        }
    };

    useEffect(() => {
        if (!user?.id) return;

        let refreshTimer: ReturnType<typeof setTimeout> | undefined;
        const scheduleRefresh = () => {
            if (refreshTimer) return;
            refreshTimer = setTimeout(() => {
                refreshTimer = undefined;
                void fetchTasks();
            }, 250);
        };
        const channel = supabase
            .channel(`my-queue:${user.id}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, scheduleRefresh)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'task_assignees',
                filter: `user_id=eq.${user.id}`,
            }, scheduleRefresh)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'task_boards' }, scheduleRefresh)
            .subscribe();

        return () => {
            if (refreshTimer) clearTimeout(refreshTimer);
            supabase.removeChannel(channel);
        };
    }, [user?.id]);

    const handleDragEnd = async (result: DropResult) => {
        if (!result.destination || !user) return;

        // Auto-switch to MANUAL sort when user drags
        setSortOrder('MANUAL');

        const items = Array.from(displayTasks);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination.index, 0, reorderedItem);

        setDisplayTasks(items);
        const queuePositions = new Map(items.map((task, index) => [task.id, index]));
        setTasks(currentTasks => currentTasks.map(task => (
            queuePositions.has(task.id)
                ? { ...task, queue_position: queuePositions.get(task.id) }
                : task
        )));

        try {
            const { error } = await supabase.rpc('reorder_my_queue', {
                p_task_ids: items.map(task => task.id)
            });
            if (error) throw error;
        } catch (e) {
            console.error('Could not persist order:', e);
            fetchTasks();
        }
    };

    const checkActiveTimer = async () => {
        if (!user) return;
        const { data: activeLog } = await supabase.from('time_logs').select('*, task:tasks(*)').eq('user_id', user.id).is('end_time', null).single();

        if (activeLog && activeLog.task) {
            setActiveTimerTask(activeLog.task);
            const startTime = new Date(activeLog.start_time).getTime();
            setTimerElapsedTime(Math.floor((new Date().getTime() - startTime) / 1000));

            // FETCH HISTORIC TIME FOR THIS TASK
            const { data: historyData } = await supabase
                .from('time_logs')
                .select('duration_seconds')
                .eq('task_id', activeLog.task.id)
                .not('end_time', 'is', null);

            if (historyData) {
                const total = historyData.reduce((acc, curr) => acc + (curr.duration_seconds || 0), 0);
                setHistoricTime(total);
            } else {
                setHistoricTime(0);
            }

        } else {
            setActiveTimerTask(null);
            setTimerElapsedTime(0);
            setHistoricTime(0);
        }
    };

    const handleStartTask = async (e: React.MouseEvent, task: Task) => {
        e.stopPropagation();
        // Allow starting even if activeTimerTask exists (Auto-Switch logic in service handles it)
        if (!user) return;

        try {
            await taskService.startTimer(task.id, user.id);
            setActiveTimerTask(task); fetchTasks(); checkActiveTimer();
        } catch (error) { console.error(error); }
    };

    const handlePauseTimer = async (e: React.MouseEvent) => {
        e.stopPropagation(); if (!activeTimerTask) return;
        const { data: activeLog } = await supabase.from('time_logs').select('id, start_time').eq('user_id', user?.id).is('end_time', null).single();
        if (activeLog) {
            // Calculate final duration to be safe
            const startTime = new Date(activeLog.start_time).getTime();
            const now = new Date().getTime();
            const finalDuration = Math.floor((now - startTime) / 1000);

            await supabase.from('time_logs').update({
                end_time: new Date().toISOString(),
                duration_seconds: finalDuration
            }).eq('id', activeLog.id);

            await supabase.from('tasks').update({ status: 'WAITING_CLIENT' }).eq('id', activeTimerTask.id);
            setActiveTimerTask(null); fetchTasks();
        }
    };

    const handleQuickComplete = async (e: React.MouseEvent, task: Task) => {
        e.stopPropagation();
        try {
            const { data: doneCol } = await supabase.from('kanban_columns').select('id').eq('title', 'Done').single();
            const updates: any = { status: 'DONE' };
            if (doneCol) updates.column_id = doneCol.id;
            await supabase.from('tasks').update(updates).eq('id', task.id);
            fetchTasks();
        } catch (error) { console.error(error); }
    };

    const formatTimer = (totalSeconds: number) => {
        const h = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
        const m = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
        const s = (totalSeconds % 60).toString().padStart(2, '0');
        return `${h}:${m}:${s}`;
    };

    const handleStatusChange = async (newStatus: Task['status'], task: Task, specificColumnId?: string) => {

        try {
            // Find appropriate column_id for the new status
            const statusColumnMap: Record<string, string> = {
                'TODO': 'TODO',
                'IN_PROGRESS': 'In Progress',
                'WAITING_CLIENT': 'Waiting Client',
                'REVIEW': 'Review',
                'DONE': 'Done'
            };

            if (specificColumnId) {
                // Option 2: Direct update with specific column ID (Robust)
                const updates: any = { status: newStatus || 'TODO', column_id: specificColumnId };
                await supabase.from('tasks').update(updates).eq('id', task.id);
            } else {
                // Fallback: Infer column from status (Fragile)
                const { data: column } = await supabase
                    .from('kanban_columns')
                    .select('id')
                    .eq('title', statusColumnMap[newStatus])
                    .single();

                const updates: any = { status: newStatus };
                if (column) updates.column_id = column.id;

                await supabase.from('tasks').update(updates).eq('id', task.id);
            }

            // Optimistic Update
            setTasks(prev => prev.map(t =>
                t.id === task.id
                    ? { ...t, status: newStatus || 'TODO', column_id: specificColumnId || t.column_id } // Update both status and column_id
                    : t
            ));

            // Refresh tasks ensure consistency
            fetchTasks();
        } catch (error) {
            console.error('Error updating status:', error);
        }
    };

    const getStatusConfig = (status: Task['status']) => {
        const configs = {
            'BACKLOG': { label: 'Backlog', variant: 'neutral' },
            'TODO': { label: 'A Fazer', variant: 'info' },
            'IN_PROGRESS': { label: 'Em Andamento', variant: 'primary' },
            'WAITING_CLIENT': { label: 'Em Pausa', variant: 'warning' },
            'REVIEW': { label: 'Revisão', variant: 'review' },
            'DONE': { label: 'Concluído', variant: 'success' }
        };
        return configs[status] || configs['TODO'];
    };

    return (
        <div className="nf-queue-shell">
            <Header
                title="Minha Fila"
            />

            <div className="nf-queue-scroll">
                <div className="nf-queue-page">

                    {/* Header: Tabs + Filters */}
                    <div className="nf-queue-header">
                        {/* View Mode Tabs */}
                        <div className="nf-segmented">
                            <button
                                onClick={() => setViewMode('PERSONAL')}
                                className={`nf-segmented-btn ${viewMode === 'PERSONAL' ? 'nf-segmented-btn--active' : ''}`}
                            >
                                <span className="material-symbols-outlined nf-queue-view-icon">list</span>
                                Minha Fila
                            </button>

                            {/* Gestão tab - Only for ADMIN and MANAGER */}
                            {(userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER') && (
                                <button
                                    onClick={() => setViewMode('WORKLOAD')}
                                    className={`nf-segmented-btn ${viewMode === 'WORKLOAD' ? 'nf-segmented-btn--active' : ''}`}
                                >
                                    <span className="material-symbols-outlined nf-queue-view-icon">view_kanban</span>
                                    Gestão
                                </button>
                            )}
                        </div>

                        {/* WORKLOAD FILTERS */}
                        {viewMode === 'WORKLOAD' && (
                            <div className="nf-queue-workload-filters">
                                <SelectDropdown
                                    options={[{ label: 'Todas as Equipes', value: '' }, ...teams.map(t => ({ label: t.name, value: t.id }))]}
                                    value={selectedTeam}
                                    onChange={setSelectedTeam}
                                    placeholder="Filtrar Equipe"
                                    className="nf-queue-team-filter"
                                    icon="groups"
                                />
                                <MultiSelectDropdown
                                    options={availableUsers.map(u => ({ id: u.id, name: u.full_name }))}
                                    selectedValues={selectedUserIds}
                                    onChange={setSelectedUserIds}
                                    placeholder="Selecionar Usuários"
                                    className="nf-queue-user-filter"
                                    icon="person_add"
                                />
                            </div>
                        )}

                        {/* PERSONAL FILTERS - Only show in Personal Mode */}
                        {viewMode === 'PERSONAL' && (
                            <div className="nf-queue-personal-filters">
                                <div className="nf-segmented">
                                    {(['MINE', 'CREATED', 'REVIEW'] as const).map(tab => (
                                        <button
                                            key={tab}
                                            onClick={() => setActiveTab(tab)}
                                            className={`nf-segmented-btn ${activeTab === tab ? 'nf-segmented-btn--active' : ''}`}
                                        >
                                            {tab === 'MINE' ? 'Para mim' : (tab === 'CREATED' ? 'Criei' : 'Aprovações')}
                                        </button>
                                    ))}
                                </div>

                                <button
                                    onClick={() => navigate('/tasks/new')}
                                    className="nf-btn nf-btn--primary"
                                >
                                    <span className="material-symbols-outlined nf-queue-add-icon">add</span>
                                    <span>Nova Tarefa</span>
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Toolbar - Status Filter, Counter, Sort (PERSONAL ONLY) */}
                    {viewMode === 'PERSONAL' && (
                        <div className="nf-queue-toolbar">
                            {/* Status Filter - Custom Dropdown */}
                            <div className="nf-queue-toolbar-group">
                                <span className="nf-queue-toolbar-label">Exibir:</span>
                                <Dropdown
                                    value={statusFilter}
                                    onChange={(val) => setStatusFilter(val as any)}
                                    options={[
                                        { value: 'OPEN', label: 'Abertas' },
                                        { value: 'OPEN_MY_PART_DONE', label: 'Abertas (minha parte entregue)' },
                                        { value: 'DELIVERED', label: 'Entregues' }
                                    ]}
                                    minWidth="220px"
                                />
                            </div>

                            {/* Task Counter */}
                            <div className="nf-queue-task-count">
                                <span className={`material-symbols-outlined nf-queue-count-icon ${isLoadingTasks && tasks.length > 0 ? 'nf-queue-count-icon--loading' : ''}`}>
                                    {isLoadingTasks && tasks.length > 0 ? 'progress_activity' : 'task_alt'}
                                </span>
                                <span>{displayTasks.length} {displayTasks.length === 1 ? 'tarefa' : 'tarefas'}</span>
                            </div>

                            {/* Sort Dropdown - Custom */}
                            <div className="nf-queue-toolbar-group">
                                <span className="nf-queue-toolbar-label">Ordenar:</span>
                                <Dropdown
                                    value={sortOrder}
                                    onChange={(val) => setSortOrder(val as any)}
                                    options={[
                                        { value: 'PRIORITY', label: 'Por prioridade' },
                                        { value: 'TITLE', label: 'Por título' },
                                        { value: 'CREATED_AT', label: 'Por data de criação' },
                                        { value: 'URGENCY', label: 'Por urgência' },
                                        { value: 'MANUAL', label: 'Manual (Drag & Drop)' }
                                    ]}
                                    minWidth="200px"
                                    align="right"
                                />
                            </div>
                        </div>
                    )}

                    {/* PERSONAL VIEW: Task List */}
                    {viewMode === 'PERSONAL' && (
                        <DragDropContext onDragEnd={handleDragEnd}>
                            <Droppable droppableId="queue-list">
                                {(provided) => (
                                    <div
                                        className="nf-queue-list"
                                        {...provided.droppableProps}
                                        ref={provided.innerRef}
                                        aria-busy={isLoadingTasks}
                                    >
                                        {showLoadingSkeleton && tasks.length === 0 ? (
                                            <QueueLoadingSkeleton />
                                        ) : displayTasks.map((task, index) => {
                                            const isTimerActive = activeTimerTask?.id === task.id;
                                            return (
                                                <Draggable key={task.id} draggableId={task.id} index={index}>
                                                    {(provided, snapshot) => (
                                                        <div
                                                            ref={provided.innerRef}
                                                            {...provided.draggableProps}
                                                            onClick={() => navigate(`/tasks/${task.task_number}`)}
                                                            className={`nf-queue-row ${isTimerActive ? 'nf-queue-row--active' : ''} ${snapshot.isDragging ? 'nf-queue-row--dragging' : ''} ${task.priority === 'HIGH' ? 'nf-queue-row--high' : task.priority === 'MEDIUM' ? 'nf-queue-row--medium' : ''}`}
                                                        >
                                                            {/* Drag Handle */}
                                                            <div {...provided.dragHandleProps} className="nf-queue-drag-handle">
                                                                <span className="material-symbols-outlined">drag_indicator</span>
                                                            </div>

                                                            {/* Quick Actions Menu */}
                                                            <div className="nf-queue-row-actions-menu">
                                                                <TaskActionMenu
                                                                    task={task}
                                                                    onEdit={() => handleEdit(task)}
                                                                    onClone={handleCloneSuccess}
                                                                    onUpdate={handleUpdateList}
                                                                />
                                                            </div>

                                                            {/* Content */}
                                                            <div className="nf-queue-row-content">
                                                                <div className="nf-queue-row-tags">
                                                                    {(() => {
                                                                        const taskClientName = (task as any).client?.name;
                                                                        const projectClientName = (task.project as any)?.client?.name;
                                                                        const displayText = taskClientName || projectClientName || task.project?.name;
                                                                        return displayText ? (
                                                                            <span className="nf-queue-client-tag">
                                                                                {displayText}
                                                                            </span>
                                                                        ) : null;
                                                                    })()}
                                                                    <span className={`nf-task-chip ${task.priority === 'HIGH' ? 'nf-task-chip--warning' : task.priority === 'MEDIUM' ? 'nf-task-chip--info' : ''}`}>
                                                                        {task.priority === 'HIGH' ? 'Alta' : (task.priority === 'MEDIUM' ? 'Média' : 'Baixa')}
                                                                    </span>
                                                                    {(() => {
                                                                        const resolvedClientId = task.client_id || task.project?.client_id || null;
                                                                        const resolvedClientName = (task as any).client?.name || (task.project as any)?.client?.name || task.project?.name || 'Cliente';
                                                                        if (!resolvedClientId || !canAccessClientCredentials(resolvedClientId)) return null;
                                                                        return (
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setCredentialsDrawerClient({ id: resolvedClientId, name: resolvedClientName });
                                                                                }}
                                                                                className="nf-queue-credentials-button"
                                                                                title="Abrir credenciais do cliente"
                                                                            >
                                                                                <span className="material-symbols-outlined nf-queue-credentials-icon">vpn_key</span>
                                                                            </button>
                                                                        );
                                                                    })()}
                                                                </div>
                                                                <h3 className={`nf-queue-row-title ${isTimerActive ? 'nf-queue-row-title--active' : ''}`}>{task.title}</h3>

                                                                {/* Project / Client / Type Context */}
                                                                <div className="nf-queue-row-context">
                                                                    {(() => {
                                                                        const taskClientName = (task as any).client?.name;
                                                                        const projectClientName = (task.project as any)?.client?.name;
                                                                        const displayText = taskClientName || projectClientName || task.project?.name;
                                                                        return displayText ? (
                                                                            <>
                                                                                <span>{displayText}</span>
                                                                                <span className="nf-queue-context-separator"></span>
                                                                            </>
                                                                        ) : null;
                                                                    })()}
                                                                    <span>Tarefa</span>
                                                                </div>

                                                                <div className="nf-queue-row-metadata">
                                                                    {task.due_date && (
                                                                        <div className="nf-queue-row-due-date">
                                                                            <span className="material-symbols-outlined">calendar_today</span>
                                                                            <span>{new Date(task.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })}</span>
                                                                        </div>
                                                                    )}
                                                                    {(() => {
                                                                        const relatedAssignees = (task.task_assignees || [])
                                                                            .filter(assignment => assignment.user)
                                                                            .map(assignment => ({
                                                                                ...assignment.user!,
                                                                                completed_at: assignment.completed_at,
                                                                            }));
                                                                        const assignees = relatedAssignees.length > 0
                                                                            ? relatedAssignees
                                                                            : task.assignee
                                                                                ? [{ ...task.assignee, id: task.assignee_id || 'legacy', completed_at: null }]
                                                                                : [];

                                                                        if (assignees.length === 0) return null;

                                                                        return (
                                                                            <div
                                                                                className="nf-queue-row-assignees"
                                                                                title={assignees.map(assignee => assignee.full_name).join(', ')}
                                                                            >
                                                                                <div className="nf-queue-row-avatar-stack">
                                                                                    {assignees.slice(0, 3).map(assignee => (
                                                                                            <div key={assignee.id} className="nf-queue-row-avatar-wrap">
                                                                                            <UserAvatar
                                                                                                user={assignee}
                                                                                                size="xs"
                                                                                                className="nf-queue-row-avatar"
                                                                                            />
                                                                                            {assignee.completed_at && (
                                                                                                <span className="nf-queue-assignee-complete-mark">
                                                                                                    &#10003;
                                                                                                </span>
                                                                                            )}
                                                                                        </div>
                                                                                    ))}
                                                                                </div>
                                                                                <span className="nf-queue-row-assignee-names">
                                                                                    {assignees.map(assignee => assignee.full_name || 'Desconhecido').join(', ')}
                                                                                </span>
                                                                            </div>
                                                                        );
                                                                    })()}
                                                                </div>
                                                            </div>

                                                            {/* Timer Display */}
                                                            {isTimerActive && (
                                                                <div className="nf-timer-banner nf-timer-banner--running">
                                                                    <span className="material-symbols-outlined nf-queue-timer-icon">timelapse</span>
                                                                    <span className="nf-timer-digits">{formatTimer(historicTime + timerElapsedTime)}</span>
                                                                </div>
                                                            )}

                                                            {/* Info Bar - Status, Due Date, Assignee, Total Time */}
                                                            {!isTimerActive && (
                                                                <div className="nf-queue-row-info-bar">
                                                                    {/* Total Time Badge (Inactive) */}
                                                                    {(() => {
                                                                        const totalSeconds = task.total_duration || 0;
                                                                        if (totalSeconds > 0) {
                                                                            return (
                                                                                <div className="nf-queue-time-total" title="Tempo Total Investido">
                                                                                    <span className="material-symbols-outlined">schedule</span>
                                                                                    <span>{formatTimer(totalSeconds)}</span>
                                                                                </div>
                                                                            );
                                                                        }
                                                                        return null;
                                                                    })()}

                                                                    {/* Status Selector - Custom Dropdown */}
                                                                    <div className="nf-queue-status-wrap">
                                                                        <button
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                setOpenDropdownId(openDropdownId === task.id ? null : task.id);
                                                                            }}
                                                                            className={`nf-queue-status-button nf-queue-status-button--${getStatusConfig(task.status).variant}`}
                                                                        >
                                                                            <span>{(() => {
                                                                                if (task.board_id && kanbanColumns[task.board_id]) {
                                                                                    // Dynamic Label
                                                                                    // Find the column that matches current status or column_id
                                                                                    const cols = kanbanColumns[task.board_id];
                                                                                    const match = cols.find(c => task.column_id ? c.id === task.column_id : c.statuses?.includes(task.status));
                                                                                    return match ? match.title : getStatusConfig(task.status).label;
                                                                                }
                                                                                return getStatusConfig(task.status).label;
                                                                            })()}</span>
                                                                            <span className={`material-symbols-outlined nf-queue-status-chevron ${openDropdownId === task.id ? 'nf-queue-status-chevron--open' : ''}`}>expand_more</span>
                                                                        </button>

                                                                        {/* Dropdown Menu */}
                                                                        {openDropdownId === task.id && (
                                                                            <div className="nf-queue-status-menu">
                                                                                <div className="nf-queue-status-options">
                                                                                    {(task.board_id && kanbanColumns[task.board_id] ? kanbanColumns[task.board_id] : [
                                                                                        { id: 'todo', title: 'TODO' },
                                                                                        { id: 'in_progress', title: 'IN_PROGRESS' },
                                                                                        { id: 'waiting_client', title: 'WAITING_CLIENT' },
                                                                                        { id: 'review', title: 'REVIEW' },
                                                                                        { id: 'done', title: 'DONE' }
                                                                                    ]).map((column: any) => {
                                                                                        // Map status string to display label logic or use column title
                                                                                        const isDynamic = !!(task.board_id && kanbanColumns[task.board_id]);
                                                                                        const columnTitle = column.title;
                                                                                        // For static list, we use the status string to get label from config
                                                                                        const displayLabel = isDynamic ? columnTitle : getStatusConfig(column.title as any).label;


                                                                                        // Determine if selected
                                                                                        // For dynamic: check if task.status matches the column's mapped status or if we can match by ID?
                                                                                        // Current simple check:
                                                                                        const isSelected = isDynamic
                                                                                            // Complex match: Prioritize specific column_id if available to avoid duplicate checks for columns with same variant
                                                                                            ? (task.column_id ? column.id === task.column_id : column.statuses?.includes(task.status))
                                                                                            : task.status === columnTitle;


                                                                                        return (
                                                                                            <button
                                                                                                key={column.id || column.title}
                                                                                                onClick={(e) => {
                                                                                                    e.stopPropagation();
                                                                                                    // Logic for dynamic vs static update
                                                                                                    if (isDynamic) {
                                                                                                        // Handle dynamic column change - Option 2 logic later?
                                                                                                        // For now, prompt mentions Option 1 first (visuals) -> "se eu mudar a etapa... feita na opcao 2"
                                                                                                        // But the user said "do option 1 first (visuals/pulling), then option 2 (logic)"
                                                                                                        // So here we should probably trying to map back to a valid status if possible or just pass the column info
                                                                                                        // For now, let's keep using handleStatusChange but we might need to pass column ID if we implement Option 2 immediately or wait.
                                                                                                        // Wait, Option 1 is just "pulling according to board". Option 2 is "changing updates board".
                                                                                                        // To support "changing" correctly with dynamic columns we need Option 2 logic now or else it breaks.
                                                                                                        // Let's implement a safe handler.

                                                                                                        // Actually, if we just render the real columns, we need to pass the column ID to the update function
                                                                                                        handleStatusChange(column.statuses?.[0] || 'TODO', task, column.id);
                                                                                                    } else {
                                                                                                        handleStatusChange(column.title, task);
                                                                                                    }
                                                                                                    setOpenDropdownId(null);
                                                                                                }}
                                                                                                className="nf-queue-status-option"
                                                                                            >
                                                                                                <span className={isDynamic ? "nf-queue-status-option-label" : `nf-queue-status-option-label nf-queue-status-option-label--${getStatusConfig(column.title).variant}`}>
                                                                                                    {displayLabel}
                                                                                                </span>
                                                                                                {isSelected && <span className="material-symbols-outlined nf-queue-status-option-check">check</span>}
                                                                                            </button>
                                                                                        );
                                                                                    })}
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                    </div>

                                                                    {/* Due Date - Always render for alignment */}
                                                                    <div className={`nf-queue-due-badge ${task.due_date ? (new Date(task.due_date).getTime() < new Date().setHours(0, 0, 0, 0) ? 'nf-queue-due-badge--overdue' : '') : (task.is_continuous ? 'nf-queue-due-badge--continuous' : 'nf-queue-due-badge--missing')}`}>
                                                                        <span className="material-symbols-outlined">{task.due_date ? 'calendar_today' : (task.is_continuous ? 'all_inclusive' : 'warning')}</span>
                                                                        <span>{task.due_date ? new Date(task.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }) : (task.is_continuous ? 'Contínua' : 'Sem Prazo')}</span>
                                                                    </div>

                                                                    {/* Assignee Avatar - Always render for alignment */}
                                                                    {task.assignee ? (
                                                                        <div className="nf-queue-assignee-badge">
                                                                            <UserAvatar user={task.assignee} size="xs" />
                                                                            <span>{task.assignee?.full_name?.split(' ')[0] || 'User'}</span>
                                                                        </div>
                                                                    ) : (
                                                                        <div className="nf-queue-assignee-badge nf-queue-assignee-badge--empty">
                                                                            <div className="nf-queue-empty-avatar">
                                                                                <span className="material-symbols-outlined">person</span>
                                                                            </div>
                                                                            <span>Sem atribuição</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}

                                                            {/* Action Buttons */}
                                                            <div className="nf-queue-row-action-buttons">
                                                                {isTimerActive ? (
                                                                    <button onClick={handlePauseTimer} className="nf-round-action nf-round-action--pause" title="Pausar">
                                                                        <span className="material-symbols-outlined fill nf-queue-round-icon">pause</span>
                                                                    </button>
                                                                ) : (
                                                                    <button onClick={(e) => handleStartTask(e, task)} className="nf-round-action nf-round-action--start" title="Iniciar">
                                                                        <span className="material-symbols-outlined fill nf-queue-round-icon">play_arrow</span>
                                                                    </button>
                                                                )}
                                                                <button onClick={(e) => handleQuickComplete(e, task)} className="nf-round-action nf-round-action--complete" title="Concluir">
                                                                    <span className="material-symbols-outlined nf-queue-complete-icon">check</span>
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </Draggable>
                                            );
                                        })}
                                        {provided.placeholder}
                                        {!isLoadingTasks && displayTasks.length === 0 && (
                                            <div className="nf-queue-empty-state">
                                                <span className="material-symbols-outlined">inbox</span>
                                                <p>Sua fila está vazia.</p>
                                                <p>Crie uma nova tarefa ou aguarde atribuições.</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </Droppable>
                        </DragDropContext>
                    )}

                    {/* WORKLOAD VIEW */}
                    {viewMode === 'WORKLOAD' && (
                        <div className="nf-workload-grid">
                            <WorkloadBoard
                                onTaskClick={(task) => navigate(`/tasks/${task.task_number}`)}
                                onOpenCredentials={(clientId, clientName) =>
                                    setCredentialsDrawerClient({ id: clientId, name: clientName })
                                }
                                users={availableUsers.filter(u => selectedUserIds.includes(u.id))}
                                teamId={selectedTeam}
                            />
                        </div>
                    )}
                </div>
            </div>

            <ClientCredentialsDrawer
                isOpen={Boolean(credentialsDrawerClient)}
                clientId={credentialsDrawerClient?.id || null}
                clientName={credentialsDrawerClient?.name || null}
                onClose={() => setCredentialsDrawerClient(null)}
            />

            <TaskEditDrawer
                isOpen={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                taskNumber={editTaskNumber || undefined}
                onSuccess={handleDrawerSuccess}
            />
        </div >
    );
}
