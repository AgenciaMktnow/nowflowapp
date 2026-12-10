import { Draggable } from '@hello-pangea/dnd';
import { memo, useMemo } from 'react';
import TaskActionMenu from './TaskActionMenu';
import { extractChecklistFromHtml } from '../utils/checklist';
import { useNavigate } from 'react-router-dom';
import UserAvatar from './common/UserAvatar';
import { useCredentialAccess } from '../hooks/useCredentialAccess';

interface Task {
    id: string;
    task_number: number;
    title: string;
    description?: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH';
    status: string;
    due_date?: string;
    assignee?: { full_name?: string; avatar_url?: string };
    task_assignees?: { user_id: string; completed_at?: string }[];
    client?: { name: string };
    project?: { name: string; client?: { name: string }; client_id?: string; board?: { color?: string } };
    client_id?: string;
    board_ids?: string[];
    attachments?: any[];
    is_continuous?: boolean;
}

interface TaskCardProps {
    task: Task;
    index: number;
    columnVariant?: string;
    isOverdue: boolean;
    clientsList: { id: string; name: string }[];
    activeTeamLog?: boolean;
    onEdit: (task: Task) => void;
    onClone: (newTask: any) => void;
    onUpdate: () => void;
    onOpenCredentials?: (clientId: string, clientName: string) => void;
}

const getPriorityClass = (priority: string) => {
    switch (priority) {
        case 'HIGH': return 'nf-prio-high';
        case 'MEDIUM': return 'nf-prio-medium';
        case 'LOW': return 'nf-prio-low';
        default: return 'nf-prio-default';
    }
};

const getPriorityIcon = (priority: string) => {
    switch (priority) {
        case 'HIGH': return <span className="material-symbols-outlined nf-prio-high" title="Alta Prioridade">flag</span>;
        case 'MEDIUM': return <span className="material-symbols-outlined nf-prio-medium" title="Média Prioridade">flag</span>;
        case 'LOW': return <span className="material-symbols-outlined nf-prio-low" title="Baixa Prioridade">flag</span>;
        default: return null;
    }
};

const TaskCard = ({ task, index, columnVariant, isOverdue, clientsList, activeTeamLog, onEdit, onClone, onUpdate, onOpenCredentials }: TaskCardProps) => {
    const navigate = useNavigate();
    const { canAccessClientCredentials } = useCredentialAccess();
    const resolvedClientId = task.client_id || task.project?.client_id || null;
    const resolvedClientName =
        clientsList.find(c => c.id === task.client_id)?.name ||
        task.client?.name ||
        task.project?.client?.name ||
        clientsList.find(c => c.id === task.project?.client_id)?.name ||
        task.project?.name ||
        'Cliente';

    const attachmentCount = task.attachments?.length || 0;
    const hasChecklist = task.description?.includes('ul data-type="taskList"');
    const checklistStats = useMemo(() => extractChecklistFromHtml(task.description || ''), [task.description]);
    const checklistProgress = checklistStats.total > 0 ? Math.round((checklistStats.completed / checklistStats.total) * 100) : 0;

    return (
        <Draggable draggableId={task.id} index={index}>
            {(provided, snapshot) => (
                <div
                    ref={provided.innerRef}
                    {...provided.draggableProps}
                    {...provided.dragHandleProps}
                    onClick={() => navigate(`/tasks/${task.task_number}`)}
                    className={`nf-task-card ${isOverdue ? 'nf-task-card--overdue' : ''} ${columnVariant === 'done' ? 'nf-task-card--done' : ''} ${snapshot.isDragging ? 'nf-task-card--dragging' : ''}`}
                    style={{ ...provided.draggableProps.style }}
                >
                    {/* Priority Color Strip (Left) */}
                    <div
                        className={`nf-task-card-strip nf-prio-strip ${getPriorityClass(task.priority)}`}
                    ></div>

                    <div className="nf-task-card-body">
                        {/* Task Action Menu (Absolute Right) */}
                        <div className="nf-task-card-menu">
                            <TaskActionMenu
                                task={task}
                                onEdit={() => onEdit(task)}
                                onClone={onClone}
                                onUpdate={onUpdate}
                            />
                        </div>

                        {/* Header: ID & Client/Project */}
                        <div className="nf-task-card-top">
                            <div className="nf-task-card-meta-left">
                                <span className="nf-task-number">#{task.task_number}</span>
                                {/* Client Name Lookup Logic */}
                                {(() => {
                                    const lookupClientName = clientsList.find(c => c.id === task.client_id)?.name;
                                    const taskClientName = task.client?.name;
                                    const projectClientName = task.project?.client?.name;
                                    const projectLookupName = clientsList.find(c => c.id === task.project?.client_id)?.name;
                                    const displayText = lookupClientName || taskClientName || projectClientName || projectLookupName || task.project?.name;

                                    return displayText && (
                                        <span className="nf-task-client-chip">
                                            {displayText}
                                        </span>
                                    );
                                })()}
                            </div>
                            {getPriorityIcon(task.priority)}
                        </div>

                        {/* Title */}
                        <h4 className={`nf-task-card-title ${columnVariant === 'done' ? 'nf-task-card-title--done' : ''}`}>
                            {task.title}
                        </h4>

                        {/* Metadata Footer */}
                        <div className="nf-task-card-footer">
                            {/* Left: Date / Continuous */}
                            <div className="nf-task-card-date-row">
                                {task.due_date ? (
                                    <div className={`nf-task-date ${isOverdue || new Date(task.due_date).toDateString() === new Date().toDateString() ? 'nf-task-date--danger' : ''}`}>
                                        <span className="material-symbols-outlined nf-task-card-meta-icon">calendar_today</span>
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
                                            <div className="nf-task-date nf-task-date--muted" title="Tarefa Contínua (Sem Prazo por Estratégia)">
                                                <span className="material-symbols-outlined nf-task-card-meta-icon nf-task-card-meta-icon--small">all_inclusive</span>
                                                <span>Contínua</span>
                                            </div>
                                        ) : (
                                            <div className="nf-task-date nf-task-date--warning" title="Sem Prazo Definido (Atenção: Data Esquecida)">
                                                <span className="material-symbols-outlined nf-task-card-meta-icon nf-task-card-meta-icon--small">warning</span>
                                                <span>Sem Prazo</span>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>

                            {/* Right: Icons */}
                            <div className="nf-task-card-icons">
                                {resolvedClientId && canAccessClientCredentials(resolvedClientId) && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (onOpenCredentials) {
                                                onOpenCredentials(resolvedClientId, resolvedClientName);
                                            } else {
                                                navigate(`/credentials/${resolvedClientId}`);
                                            }
                                        }}
                                        className="nf-task-cred-btn"
                                        title="Abrir credenciais do cliente"
                                    >
                                        <span className="material-symbols-outlined nf-task-card-credential-icon">vpn_key</span>
                                    </button>
                                )}
                                {task.board_ids && task.board_ids.length > 1 && (
                                    <div className="nf-task-chip nf-task-chip--info" title="Tarefa Espelhada em Múltiplos Quadros">
                                        <span className="material-symbols-outlined nf-task-card-count-icon">dashboard_customize</span>
                                        <span className="nf-task-card-count-label">+{task.board_ids.length - 1}</span>
                                    </div>
                                )}
                                {task.task_assignees && task.task_assignees.length > 1 && (
                                    <div className={`nf-task-chip ${task.task_assignees.filter(t => t.completed_at).length === task.task_assignees.length
                                        ? 'nf-task-chip--success'
                                        : 'nf-task-chip--warning'
                                        }`} title="Participantes que entregaram sua parte">
                                        <span className="material-symbols-outlined nf-task-card-count-icon">group_add</span>
                                        <span className="nf-task-card-count-label">
                                            {task.task_assignees.filter(t => t.completed_at).length}/{task.task_assignees.length}
                                        </span>
                                    </div>
                                )}
                                {(hasChecklist || attachmentCount > 0) && (
                                    <div className="nf-task-card-icons">
                                        {hasChecklist && (
                                            <span className="material-symbols-outlined nf-task-card-detail-icon" title="Contém Checklist">check_box</span>
                                        )}
                                        {attachmentCount > 0 && (
                                            <div className="nf-task-card-attachment-count" title={`${attachmentCount} Anexos`}>
                                                <span className="material-symbols-outlined nf-task-card-detail-icon nf-task-card-attachment-icon">attach_file</span>
                                                <span className="nf-task-card-count-label">{attachmentCount}</span>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Checklist Bar */}
                            {checklistStats.total > 0 && (
                                <div className="nf-task-checklist-bar">
                                    <div className="nf-task-checklist-meta">
                                        <span>Checklist</span>
                                        <span>{checklistStats.completed}/{checklistStats.total}</span>
                                    </div>
                                    <div className="nf-task-checklist-track">
                                        <div
                                            className="nf-task-checklist-fill"
                                            style={{ width: `${checklistProgress}%` }}
                                        ></div>
                                    </div>
                                </div>
                            )}

                            {/* Avatar */}
                            <div className="nf-task-avatar-wrap">
                                {activeTeamLog && (
                                    <span className="nf-task-avatar-ping"></span>
                                )}
                                <UserAvatar
                                    user={task.assignee}
                                    size="xs"
                                    showBorder={true}
                                    className={activeTeamLog ? 'nf-avatar-active' : 'nf-avatar-subtle'}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )
            }
        </Draggable >
    );
};

export default memo(TaskCard);
