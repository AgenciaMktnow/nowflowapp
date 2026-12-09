import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Calendar, dateFnsLocalizer, Views, type View } from 'react-big-calendar';
import {
    format,
    parse,
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    subDays,
    addDays,
    getDay,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { supabase } from '../lib/supabase';
import SelectDropdown from '../components/SelectDropdown';
import { useNavigate, Link } from 'react-router-dom';
import { taskService, type Task } from '../services/task.service';
import { boardService } from '../services/board.service';
import { useUsers } from '../hooks/useUsers';

const locales = {
    'pt-BR': ptBR,
};

const localizer = dateFnsLocalizer({
    format,
    parse,
    startOfWeek,
    getDay,
    locales,
});

interface ClientOption {
    id: string;
    name: string;
    color?: string;
}

interface BoardOption {
    id: string;
    name: string;
}

interface CalendarEvent {
    id: string;
    title: string;
    start: Date;
    end: Date;
    allDay: boolean;
    priority: string;
    status: string;
    resource: Omit<Task, 'client'> & {
        client: ClientOption | null;
    };
}

const CALENDAR_MESSAGES = {
    next: 'Próximo',
    previous: 'Anterior',
    today: 'Hoje',
    month: 'Mês',
    week: 'Semana',
    day: 'Dia',
    agenda: 'Agenda',
    date: 'Data',
    time: 'Hora',
    event: 'Evento',
    noEventsInRange: 'Sem tarefas neste período.',
    showMore: (total: number) => `+${total} tarefas`,
};

const VIEW_OPTIONS = [
    { label: 'Mês', value: Views.MONTH },
    { label: 'Semana', value: Views.WEEK },
    { label: 'Agenda', value: Views.AGENDA },
];

function parseLocalDate(dateStr?: string): Date {
    if (!dateStr) return new Date();
    const justDate = dateStr.split('T')[0];
    const [y, m, d] = justDate.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
}

function getVisibleDateRange(date: Date, view: View): { rangeStart: string; rangeEnd: string } {
    if (view === Views.WEEK) {
        const start = subDays(startOfWeek(date, { locale: ptBR }), 1);
        const end = addDays(endOfWeek(date, { locale: ptBR }), 1);
        return {
            rangeStart: format(start, 'yyyy-MM-dd'),
            rangeEnd: `${format(end, 'yyyy-MM-dd')}T23:59:59`,
        };
    }

    if (view === Views.AGENDA) {
        const start = subDays(date, 1);
        const end = addDays(date, 35);
        return {
            rangeStart: format(start, 'yyyy-MM-dd'),
            rangeEnd: `${format(end, 'yyyy-MM-dd')}T23:59:59`,
        };
    }

    const start = subDays(startOfMonth(date), 7);
    const end = addDays(endOfMonth(date), 7);
    return {
        rangeStart: format(start, 'yyyy-MM-dd'),
        rangeEnd: `${format(end, 'yyyy-MM-dd')}T23:59:59`,
    };
}

const PRIORITY_LABELS: Record<string, string> = {
    HIGH: 'Alta',
    MEDIUM: 'Média',
    LOW: 'Baixa',
};

export default function TaskCalendar() {
    const navigate = useNavigate();
    const users = useUsers();

    const [rawTasks, setRawTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRefetching, setIsRefetching] = useState(false);

    const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const requestCounterRef = useRef(0);
    const hasLoadedOnceRef = useRef(false);

    // Controlled Calendar State
    const [currentDate, setCurrentDate] = useState(() => new Date());
    const [currentView, setCurrentView] = useState<View>(Views.MONTH);

    // Filters State
    const [clients, setClients] = useState<ClientOption[]>([]);
    const [boards, setBoards] = useState<BoardOption[]>([]);
    const [selectedClientId, setSelectedClientId] = useState('');
    const [selectedUserId, setSelectedUserId] = useState('');
    const [selectedBoardId, setSelectedBoardId] = useState('');

    // Hover Tooltip State
    const [hoveredTask, setHoveredTask] = useState<{ event: CalendarEvent; position: { x: number; y: number } } | null>(null);

    // Load filter lists in parallel once
    useEffect(() => {
        let cancelled = false;

        const loadFilters = async () => {
            const [clientsRes, boardsRes] = await Promise.all([
                supabase.from('clients').select('id, name, color').order('name'),
                boardService.getBoards(),
            ]);

            if (cancelled) return;
            if (clientsRes.data) setClients(clientsRes.data);
            if (boardsRes.data) setBoards(boardsRes.data);
        };

        loadFilters();
        return () => {
            cancelled = true;
        };
    }, []);

    // Cleanup hover timeout on unmount
    useEffect(() => {
        return () => {
            if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
        };
    }, []);

    const visibleRange = useMemo(
        () => getVisibleDateRange(currentDate, currentView),
        [currentDate, currentView]
    );

    // Fetch only tasks in the visible period with lightweight columns
    useEffect(() => {
        const reqId = ++requestCounterRef.current;

        const fetchCalendarTasks = async () => {
            if (hasLoadedOnceRef.current) {
                setIsRefetching(true);
            } else {
                setLoading(true);
            }

            try {
                const { data, error } = await taskService.getCalendarTasks({
                    rangeStart: visibleRange.rangeStart,
                    rangeEnd: visibleRange.rangeEnd,
                    clientId: selectedClientId || undefined,
                    assigneeId: selectedUserId || undefined,
                    boardId: selectedBoardId || undefined,
                });

                if (reqId !== requestCounterRef.current) return;

                if (error) {
                    console.error(error);
                    setRawTasks([]);
                } else {
                    setRawTasks(data || []);
                }
            } catch (err) {
                if (reqId !== requestCounterRef.current) return;
                console.error(err);
                setRawTasks([]);
            } finally {
                if (reqId === requestCounterRef.current) {
                    hasLoadedOnceRef.current = true;
                    setLoading(false);
                    setIsRefetching(false);
                }
            }
        };

        fetchCalendarTasks();
    }, [visibleRange.rangeStart, visibleRange.rangeEnd, selectedClientId, selectedUserId, selectedBoardId]);

    // Map clients by id so we never re-fetch tasks when client list finishes loading
    const clientsById = useMemo(() => {
        const map = new Map<string, ClientOption>();
        clients.forEach((c) => map.set(c.id, c));
        return map;
    }, [clients]);

    const events = useMemo<CalendarEvent[]>(() => {
        return rawTasks
            .filter((task) => Boolean(task.due_date))
            .map((task) => {
                const dueDate = parseLocalDate(task.due_date);
                const resolvedClientId = task.client_id || task.project?.client_id;
                const resolvedClient = resolvedClientId ? clientsById.get(resolvedClientId) || null : null;

                return {
                    id: task.id,
                    title: task.title,
                    start: dueDate,
                    end: dueDate,
                    allDay: true,
                    priority: task.priority || 'MEDIUM',
                    status: task.status,
                    resource: {
                        ...task,
                        client: resolvedClient,
                    },
                };
            });
    }, [rawTasks, clientsById]);

    const eventPropGetter = useCallback((event: CalendarEvent) => {
        const isDone = event.status === 'DONE';
        const prioClass = isDone
            ? 'nf-cal-event-pill--done'
            : event.priority === 'HIGH'
                ? 'nf-cal-event-pill--high'
                : event.priority === 'LOW'
                    ? 'nf-cal-event-pill--low'
                    : 'nf-cal-event-pill--medium';

        return {
            className: `nf-cal-event-pill ${prioClass}`,
        };
    }, []);

    const handleEventMouseEnter = useCallback((event: CalendarEvent, el: HTMLElement) => {
        if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
        const rect = el.getBoundingClientRect();
        const clampedX = Math.min(Math.max(rect.left + rect.width / 2, 160), window.innerWidth - 160);
        const topY = rect.top < 220 ? rect.bottom + 12 : rect.top - 10;
        setHoveredTask({
            event,
            position: { x: clampedX, y: topY },
        });
    }, []);

    const handleEventMouseLeave = useCallback(() => {
        hoverTimeoutRef.current = setTimeout(() => {
            setHoveredTask(null);
        }, 220);
    }, []);

    const handleSelectEvent = useCallback(
        (event: CalendarEvent) => {
            if (event.resource?.task_number) {
                navigate(`/tasks/${event.resource.task_number}`);
            }
        },
        [navigate]
    );

    const handleBoardChange = useCallback((boardId: string) => {
        setSelectedBoardId(boardId);
        if (boardId) {
            setSelectedClientId('');
            setSelectedUserId('');
        }
    }, []);

    const handleNavigate = useCallback((newDate: Date) => {
        setHoveredTask(null);
        setCurrentDate(newDate);
    }, []);

    const handleViewChange = useCallback((newView: View) => {
        setHoveredTask(null);
        setCurrentView(newView);
    }, []);

    const CustomEvent = useCallback(
        ({ event }: { event: CalendarEvent }) => {
            const taskUrl = `/tasks/${event.resource.task_number}`;
            return (
                <Link
                    to={taskUrl}
                    className="nf-cal-event"
                    onMouseEnter={(e) => handleEventMouseEnter(event, e.currentTarget)}
                    onMouseLeave={handleEventMouseLeave}
                    onClick={(e) => e.stopPropagation()}
                >
                    <span className="nf-cal-event-title">
                        {event.title} <span>#{event.resource.task_number}</span>
                    </span>
                </Link>
            );
        },
        [handleEventMouseEnter, handleEventMouseLeave]
    );

    const CustomToolbar = useCallback(
        (toolbar: any) => {
            const goToBack = () => toolbar.onNavigate('PREV');
            const goToNext = () => toolbar.onNavigate('NEXT');
            const goToCurrent = () => toolbar.onNavigate('DATE', new Date());

            const getLabel = () => {
                const date: Date = toolbar.date;
                if (currentView === Views.MONTH) {
                    return format(date, 'MMMM yyyy', { locale: ptBR });
                }
                if (currentView === Views.WEEK) {
                    const start = startOfWeek(date, { locale: ptBR });
                    const end = endOfWeek(date, { locale: ptBR });
                    if (start.getFullYear() === end.getFullYear()) {
                        return `${format(start, 'dd MMM', { locale: ptBR })} – ${format(end, 'dd MMM yyyy', { locale: ptBR })}`;
                    }
                    return `${format(start, 'dd MMM yyyy', { locale: ptBR })} – ${format(end, 'dd MMM yyyy', { locale: ptBR })}`;
                }
                return format(date, 'PPP', { locale: ptBR });
            };

            return (
                <div className="nf-cal-toolbar">
                    <div className="nf-cal-toolbar-navigation">
                        <button
                            type="button"
                            onClick={goToBack}
                            className="nf-cal-toolbar-arrow"
                            title="Período anterior"
                        >
                            <span className="material-symbols-outlined nf-cal-navigation-icon">chevron_left</span>
                        </button>

                        <button
                            type="button"
                            onClick={goToCurrent}
                            className="nf-cal-toolbar-today"
                        >
                            Hoje
                        </button>

                        <h2 className="nf-cal-toolbar-label">{getLabel()}</h2>

                        <button
                            type="button"
                            onClick={goToNext}
                            className="nf-cal-toolbar-arrow"
                            title="Próximo período"
                        >
                            <span className="material-symbols-outlined nf-cal-navigation-icon">chevron_right</span>
                        </button>
                    </div>

                    <div className="nf-cal-toolbar-right">
                        <div className="nf-cal-legend" aria-label="Legenda de prioridades">
                            <span className="nf-cal-legend-item">
                                <span className="nf-cal-legend-dot nf-cal-legend-dot--high" />
                                Alta
                            </span>
                            <span className="nf-cal-legend-item">
                                <span className="nf-cal-legend-dot nf-cal-legend-dot--medium" />
                                Média
                            </span>
                            <span className="nf-cal-legend-item">
                                <span className="nf-cal-legend-dot nf-cal-legend-dot--low" />
                                Baixa
                            </span>
                            <span className="nf-cal-legend-item">
                                <span className="nf-cal-legend-dot nf-cal-legend-dot--done" />
                                Concluída
                            </span>
                        </div>

                        <div className="nf-cal-toolbar-view-select">
                            <SelectDropdown
                                options={VIEW_OPTIONS}
                                value={currentView}
                                onChange={(val) => handleViewChange(val as View)}
                                placeholder="Visualização"
                                icon="view_agenda"
                                className="nf-cal-view-select"
                            />
                        </div>
                    </div>
                </div>
            );
        },
        [currentView, handleViewChange]
    );

    const calendarComponents = useMemo(
        () => ({
            toolbar: CustomToolbar,
            event: CustomEvent,
        }),
        [CustomToolbar, CustomEvent]
    );

    const boardOptions = useMemo(
        () => [{ label: 'Todos os Quadros', value: '' }, ...boards.map((b) => ({ label: b.name, value: b.id }))],
        [boards]
    );

    const clientOptions = useMemo(
        () => [{ label: 'Todos os Clientes', value: '' }, ...clients.map((c) => ({ label: c.name, value: c.id }))],
        [clients]
    );

    const userOptions = useMemo(
        () => [{ label: 'Todos os Colaboradores', value: '' }, ...users.map((u) => ({ label: u.full_name, value: u.id }))],
        [users]
    );

    const renderHoverModal = () => {
        if (!hoveredTask) return null;

        const { event, position } = hoveredTask;
        const resource = event.resource;
        const clientName = resource.client?.name || 'Sem Cliente';
        const taskUrl = `/tasks/${resource.task_number}`;
        const openBelow = position.y < 220;

        const style: React.CSSProperties = {
            position: 'fixed',
            left: `${position.x}px`,
            top: `${position.y}px`,
            transform: openBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
            zIndex: 9999,
        };

        return (
            <div
                className="nf-cal-tooltip"
                style={style}
                onMouseEnter={() => {
                    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
                }}
                onMouseLeave={handleEventMouseLeave}
            >
                <div className="nf-cal-tooltip-header">
                    <h4>{event.title}</h4>
                    <span>#{resource.task_number}</span>
                </div>

                <div className="nf-cal-tooltip-details">
                    <div className="nf-cal-tooltip-row">
                        <span>Cliente:</span>
                        {resource.client ? (
                            <span className="nf-cal-client-chip">{clientName}</span>
                        ) : (
                            <span className="nf-cal-muted">N/A</span>
                        )}
                    </div>

                    {resource.project?.name && (
                        <div className="nf-cal-tooltip-row">
                            <span>Projeto:</span>
                            <span className="nf-cal-tooltip-value">{resource.project.name}</span>
                        </div>
                    )}

                    <div className="nf-cal-tooltip-row">
                        <span>Prioridade:</span>
                        <span className={`nf-cal-priority nf-cal-priority--${event.priority.toLowerCase()}`}>
                            {PRIORITY_LABELS[event.priority] || event.priority}
                        </span>
                    </div>

                    <div className="nf-cal-tooltip-row">
                        <span>Prazo:</span>
                        <span className="nf-cal-deadline">
                            {format(event.end, "dd 'de' MMMM, yyyy", { locale: ptBR })}
                        </span>
                    </div>
                </div>

                <div className="nf-cal-tooltip-action">
                    <button
                        type="button"
                        className="nf-btn nf-btn--secondary nf-cal-open-task"
                        onClick={(e) => {
                            e.stopPropagation();
                            navigate(taskUrl);
                        }}
                    >
                        Ir para Tarefa
                        <span className="material-symbols-outlined nf-cal-action-icon">arrow_forward</span>
                    </button>
                </div>
            </div>
        );
    };

    return (
        <div className="nf-cal-page">
            {/* Header / Filters */}
            <div className="nf-cal-header">
                <div className="nf-cal-title-group">
                    <h1 className="nf-op-title nf-cal-title">
                        <span className="material-symbols-outlined nf-cal-header-icon">calendar_month</span>
                        Calendário de Tarefas
                    </h1>
                    {isRefetching && (
                        <span className="nf-cal-sync-indicator" aria-live="polite">
                            <span className="nf-cal-sync-spinner" />
                            Atualizando...
                        </span>
                    )}
                </div>

                <div className="nf-cal-filters">
                    <SelectDropdown
                        options={boardOptions}
                        value={selectedBoardId}
                        onChange={handleBoardChange}
                        placeholder="Quadro"
                        icon="dashboard"
                        className="nf-cal-filter-select"
                    />
                    <SelectDropdown
                        options={clientOptions}
                        value={selectedClientId}
                        onChange={setSelectedClientId}
                        placeholder="Cliente"
                        icon="domain"
                        className="nf-cal-filter-select"
                    />
                    <SelectDropdown
                        options={userOptions}
                        value={selectedUserId}
                        onChange={setSelectedUserId}
                        placeholder="Colaborador"
                        icon="group"
                        className="nf-cal-filter-select"
                    />
                </div>
            </div>

            {/* Calendar */}
            <div className="nf-cal-content">
                {loading ? (
                    <div className="nf-cal-loading">
                        <div className="nf-cal-spinner" />
                    </div>
                ) : (
                    <>
                        <div className="nf-cal-surface">
                            <div className="nf-cal-min-width">
                                <Calendar
                                    localizer={localizer}
                                    events={events}
                                    startAccessor="start"
                                    endAccessor="end"
                                    style={{ height: '100%' }}
                                    culture="pt-BR"
                                    messages={CALENDAR_MESSAGES}
                                    eventPropGetter={eventPropGetter}
                                    components={calendarComponents}
                                    onSelectEvent={handleSelectEvent}
                                    date={currentDate}
                                    view={currentView}
                                    onView={handleViewChange}
                                    onNavigate={handleNavigate}
                                />
                            </div>
                        </div>
                        {renderHoverModal()}
                    </>
                )}
            </div>
        </div>
    );
}
