import { useState, useEffect, useRef } from 'react';
import { Calendar, dateFnsLocalizer, Views } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { supabase } from '../lib/supabase';
import SelectDropdown from '../components/SelectDropdown';
import { extractChecklistFromHtml } from '../utils/checklist';
import { useNavigate, Link } from 'react-router-dom';
import { taskService } from '../services/task.service';
import { boardService } from '../services/board.service';
import { useUsers } from '../hooks/useUsers'

console.log('Calendário Renderizado com Sucesso v3');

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

interface Event {
    id: string;
    title: string;
    start: Date;
    end: Date;
    resource: any;
    priority: string;
}

export default function TaskCalendar() {
    const navigate = useNavigate();
    const users = useUsers()
    const [events, setEvents] = useState<Event[]>([]);
    const [loading, setLoading] = useState(true);
    const hoverTimeoutRef = useRef<any>(null);

    // Controlled Calendar State
    const [currentDate, setCurrentDate] = useState(new Date());
    const [currentView, setCurrentView] = useState<any>(Views.MONTH);

    // FiltersState
    const [clients, setClients] = useState<any[]>([]);
    const [boards, setBoards] = useState<any[]>([]);

    const [selectedClientId, setSelectedClientId] = useState('');
    const [selectedUserId, setSelectedUserId] = useState('');
    const [selectedBoardId, setSelectedBoardId] = useState('');

    useEffect(() => {
        fetchFilters();
    }, []);

    useEffect(() => {
        fetchTasks();
    }, [selectedClientId, selectedUserId, selectedBoardId, clients.length]);

    // Cascade Logic
    useEffect(() => {
        if (selectedBoardId) {
            setSelectedClientId('');
            setSelectedUserId('');
        }
    }, [selectedBoardId]);

    const fetchFilters = async () => {
        const { data: clientsData } = await supabase.from('clients').select('id, name, color').order('name');
        if (clientsData) setClients(clientsData);

        const { data: boardsData } = await boardService.getBoards();
        if (boardsData) setBoards(boardsData);
    };

    const fetchTasks = async () => {
        setLoading(true);

        try {
            const { data, error } = await taskService.getTasks({
                clientId: selectedClientId || undefined,
                assigneeId: selectedUserId || undefined,
                boardId: selectedBoardId || undefined
            });

            if (error) {
                console.error(error);
                setLoading(false);
                return;
            }

            if (!data) {
                setEvents([]);
                setLoading(false);
                return;
            }

            const calendarEvents: Event[] = data
                .filter((task: any) => task.due_date) // Filter out tasks without due date
                .map((task: any) => {
                    const parseDate = (dateStr: string) => {
                        if (!dateStr) return new Date();
                        const justDate = dateStr.split('T')[0];
                        const [y, m, d] = justDate.split('-').map(Number);
                        return new Date(y, m - 1, d, 12, 0, 0); // Noon
                    };

                    const dueDate = parseDate(task.due_date);
                    let start = task.start_date ? parseDate(task.start_date) : dueDate;
                    // If start is after due (invalid), or same, or no start_date, treat as single day
                    const isContinuous = start.toDateString() !== dueDate.toDateString();

                    // Parse Checklist (Now returns stats directly)
                    const checklistStats = extractChecklistFromHtml(task.description);

                    // Client Data (Robust Fallback)
                    // Hierarchy: Task Client > Project Client (Joined) > Lookup
                    // Note: taskService now performs deep joins
                    const robustClient = (task as any).client || (task.project as any)?.client || (task.project?.client_id ? clients.find(c => c.id === task.project?.client_id) : null);

                    return {
                        id: task.id,
                        title: task.title,
                        start: start,
                        end: dueDate,
                        allDay: true,
                        priority: task.priority,
                        resource: {
                            ...task,
                            isContinuous,
                            checklist_stats: checklistStats, // Use stats directly
                            client: robustClient
                        }
                    };
                });

            setEvents(calendarEvents);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const eventPropGetter = (event: Event) => {
        let backgroundColor = 'var(--status-info)';
        if (event.priority === 'HIGH') backgroundColor = 'var(--status-danger)';
        if (event.priority === 'MEDIUM') backgroundColor = 'var(--status-warning)';
        if (event.priority === 'LOW') backgroundColor = 'var(--status-success)';

        const isContinuous = event.resource.isContinuous;

        return {
            style: {
                backgroundColor,
                borderRadius: '6px',
                border: 'none',
                color: 'white',
                fontSize: '13px',
                fontWeight: '600',
                padding: '4px 8px',
                opacity: isContinuous ? 0.6 : 1,
                marginBottom: '2px',
                boxShadow: 'var(--shadow-xs)',
                cursor: 'pointer' // Force cursor pointer
            }
        };
    };



    // Hover State for robust Modal visibility
    const [hoveredTask, setHoveredTask] = useState<{ event: any; position: { x: number; y: number } } | null>(null);

    // Custom Event Component for Tooltip/Popover
    const CustomEvent = ({ event }: any) => {
        const resource = event.resource;
        const clientColor = resource.client?.color || 'var(--status-info)';
        const taskUrl = `/tasks/${resource.task_number}`;

        return (
            <Link
                to={taskUrl}
                className="group relative w-full h-full flex items-center overflow-hidden pl-1 cursor-pointer block hover:overflow-visible"
                onMouseEnter={(e) => {
                    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
                    const rect = e.currentTarget.getBoundingClientRect();
                    setHoveredTask({
                        event: event,
                        position: {
                            x: rect.left + (rect.width / 2),
                            y: rect.top
                        }
                    });
                }}
                onMouseLeave={() => {
                    hoverTimeoutRef.current = setTimeout(() => {
                        setHoveredTask(null);
                    }, 300); // 300ms delay to allow moving to popover
                }}
                onClick={(e) => {
                    e.stopPropagation();
                }}
            >
                {/* Tiny status indicator strip */}
                <div className={`absolute left-0 top-0 bottom-0 w-1 rounded-l-md`} style={{ backgroundColor: clientColor }}></div>
                <span className="truncate text-xs font-semibold ml-1">{event.title} <span className="opacity-70">#{resource.task_number}</span></span>
            </Link>
        );
    };

    // Render Global Popover
    const renderHoverModal = () => {
        if (!hoveredTask) return null;

        const { event, position } = hoveredTask;
        const resource = event.resource;
        const stats = extractChecklistFromHtml(resource.description || '');
        const progress = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
        const clientColor = resource.client?.color || 'var(--status-info)';
        const clientName = resource.client?.name || 'Sem Cliente';
        const taskUrl = `/tasks/${resource.task_number}`;

        // Calculate Position Style (Centered above the event)
        const style: React.CSSProperties = {
            position: 'fixed',
            left: `${position.x}px`,
            top: `${position.y}px`,
            transform: 'translate(-50%, -100%) translateY(-10px)',
            zIndex: 99999, // Extreme Z-Index 
            // User asked for "Click functionality" inside modal too.
            // But if it follows mouse or is static, hovering it is tricky if there's a gap.
            // Let's add a small buffer or make it interactive?
            // For now, let's keep it simple: The CARD itself is the link. 
            // The modal is informative. 
        };

        return (
            <div
                className="nf-cal-tooltip"
                style={style}
                onMouseEnter={() => {
                    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
                }}
                onMouseLeave={() => {
                    hoverTimeoutRef.current = setTimeout(() => {
                        setHoveredTask(null);
                    }, 300);
                }}
            >
                {/* Header */}
                <div className="nf-cal-tooltip-header">
                    <h4>{event.title}</h4>
                    <span>#{resource.task_number}</span>
                </div>

                {/* Details */}
                <div className="nf-cal-tooltip-details">
                    <div className="nf-cal-tooltip-row">
                        <span>Cliente:</span>
                        {resource.client ? (
                            <span className="nf-cal-client-chip" style={{ backgroundColor: clientColor }}>
                                {clientName}
                            </span>
                        ) : <span className="nf-cal-muted">N/A</span>}
                    </div>

                    <div className="nf-cal-tooltip-row">
                        <span>Prioridade:</span>
                        <span className={`nf-cal-priority nf-cal-priority--${event.priority.toLowerCase()}`}>
                            {event.priority === 'HIGH' ? 'Alta' : event.priority === 'MEDIUM' ? 'Média' : 'Baixa'}
                        </span>
                    </div>

                    <div className="nf-cal-tooltip-row">
                        <span>Prazo:</span>
                        <span className="nf-cal-deadline">{format(event.end, "dd 'de' MMMM, yyyy", { locale: ptBR })}</span>
                    </div>

                    {/* Checklist */}
                    {stats.total > 0 && (
                        <div className="nf-cal-tooltip-checklist">
                            <div className="nf-cal-tooltip-row">
                                <span>Checklist:</span>
                                <span>{stats.completed}/{stats.total} ({progress}%)</span>
                            </div>
                            <div className="nf-cal-checklist-track">
                                <div className="nf-cal-checklist-fill" style={{ width: `${progress}%` }}></div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Action Button */}
                <div className="nf-cal-tooltip-action">
                    <button
                        className="nf-btn nf-btn--secondary nf-cal-open-task"
                        onClick={(e) => {
                            e.stopPropagation();
                            navigate(taskUrl);
                        }}
                    >
                        Ir para Tarefa
                        <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                    </button>
                </div>

                {/* Arrow */}
                <div className="nf-cal-tooltip-arrow"></div>
            </div>
        );
    };

    const handleSelectEvent = (event: Event) => {
        // Robust navigation handler
        if (event.resource?.task_number) {
            navigate(`/tasks/${event.resource.task_number}`);
        }
    };

    const handleNavigate = (newDate: Date) => {
        setCurrentDate(newDate);
    };

    const handleViewChange = (newView: any) => {
        setCurrentView(newView);
    };

    // Custom Toolbar Component
    const CustomToolbar = (toolbar: any) => {
        const goToBack = () => { toolbar.onNavigate('PREV'); };
        const goToNext = () => { toolbar.onNavigate('NEXT'); };
        const goToCurrent = () => { toolbar.onNavigate('DATE', new Date()); };

        const viewOptions = [
            { label: 'Mês', value: Views.MONTH },
            { label: 'Semana', value: Views.WEEK },
            { label: 'Agenda', value: Views.AGENDA }
        ];

        // Dynamic Title Logic
        const getLabel = () => {
            const date = toolbar.date;
            if (currentView === Views.MONTH) {
                return format(date, 'MMMM yyyy', { locale: ptBR });
            }
            if (currentView === Views.WEEK) {
                const start = startOfWeek(date, { locale: ptBR });
                const end = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales }).endOf(date, 'week' as any);

                // Format: 25 Dez - 31 Dez 2025 (or intelligent regarding years)
                if (start.getFullYear() === end.getFullYear()) {
                    return `${format(start, 'dd MMM', { locale: ptBR })} – ${format(end, 'dd MMM yyyy', { locale: ptBR })}`;
                }
                return `${format(start, 'dd MMM yyyy', { locale: ptBR })} – ${format(end, 'dd MMM yyyy', { locale: ptBR })}`;
            }
            return format(date, 'PPP', { locale: ptBR }); // Day/Agenda default
        };

        return (
            <div className="nf-cal-toolbar">

                <div className="flex items-center gap-4 w-full md:w-auto justify-center md:justify-start">
                    {/* Left Arrow */}
                    <button
                        onClick={goToBack}
                        className="nf-cal-toolbar-arrow"
                    >
                        <span className="material-symbols-outlined text-[24px]">chevron_left</span>
                    </button>

                    {/* Today Button */}
                    <button
                        onClick={goToCurrent}
                        className="nf-cal-toolbar-today"
                    >
                        Hoje
                    </button>

                    {/* Title */}
                    <h2 className="nf-cal-toolbar-label">
                        {getLabel()}
                    </h2>

                    {/* Right Arrow */}
                    <button
                        onClick={goToNext}
                        className="nf-cal-toolbar-arrow"
                    >
                        <span className="material-symbols-outlined text-[24px]">chevron_right</span>
                    </button>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto">
                    <SelectDropdown
                        options={viewOptions}
                        value={currentView}
                        onChange={(val) => handleViewChange(val)}
                        placeholder="Visualização"
                        icon="view_agenda"
                        className="min-w-[140px] w-full"
                    />
                </div>
            </div>
        );
    };

    return (
        <div className="nf-cal-page">
{/* Header / Filters */}
            <div className="nf-cal-header">
                <h1 className="nf-op-title">
                    <span className="material-symbols-outlined text-primary">calendar_month</span>
                    Calendário de Tarefas
                </h1>

                <div className="nf-cal-filters">
                    <SelectDropdown
                        options={[{ label: 'Todos os Quadros', value: '' }, ...boards.map(b => ({ label: b.name, value: b.id }))]}
                        value={selectedBoardId}
                        onChange={setSelectedBoardId}
                        placeholder="Quadro"
                        icon="dashboard"
                        className="min-w-[160px]"
                    />
                    <SelectDropdown
                        options={[{ label: 'Todos os Clientes', value: '' }, ...clients.map(c => ({ label: c.name, value: c.id }))]}
                        value={selectedClientId}
                        onChange={setSelectedClientId}
                        placeholder="Cliente"
                        icon="domain"
                        className="min-w-[160px]"
                    />
                    <SelectDropdown
                        options={[{ label: 'Todos os Colaboradores', value: '' }, ...users.map(u => ({ label: u.full_name, value: u.id }))]}
                        value={selectedUserId}
                        onChange={setSelectedUserId}
                        placeholder="Colaborador"
                        icon="group"
                        className="min-w-[160px]"
                    />
                </div>
            </div>

            {/* Calendar */}
            <div className="nf-cal-content">
                {loading ? (
                    <div className="flex items-center justify-center h-full">
                        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
                    </div>
                ) : (
                    <>
                        <div className="nf-cal-surface">
                            <div className="nf-cal-min-width">
                                <Calendar
                                    localizer={localizer}
                                    events={events} // Pass events
                                    startAccessor="start"
                                    endAccessor="end"
                                    style={{ height: '100%' }}
                                    culture="pt-BR"
                                    messages={{
                                        next: "Próximo",
                                        previous: "Anterior",
                                        today: "Hoje",
                                        month: "Mês",
                                        week: "Semana",
                                        day: "Dia",
                                        agenda: "Agenda",
                                        date: "Data",
                                        time: "Hora",
                                        event: "Evento",
                                        noEventsInRange: "Sem tarefas neste período."
                                    }}
                                    eventPropGetter={eventPropGetter}
                                    components={{
                                        toolbar: CustomToolbar,
                                        event: CustomEvent // Use custom event renderer
                                    }}
                                    onSelectEvent={handleSelectEvent}

                                    // Controlled Props - View Switched
                                    date={currentDate}
                                    view={currentView}
                                    onView={handleViewChange} // Allow view change
                                    onNavigate={handleNavigate}
                                />
                            </div>
                        </div>
                        {/* Render Global Popover Portal */}
                        {renderHoverModal()}
                    </>
                )}
            </div>
        </div>
    );
};
