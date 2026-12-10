import { Draggable } from '@hello-pangea/dnd';
import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCredentialAccess } from '../hooks/useCredentialAccess';

interface WorkloadTaskCardProps {
    task: any;
    index: number;
    onClick: (task: any) => void;
    onOpenCredentials?: (clientId: string, clientName: string) => void;
}

const getPriorityClass = (priority: string) => {
    switch (priority) {
        case 'HIGH':
        case 'URGENT': return 'nf-prio-high';
        case 'MEDIUM': return 'nf-prio-medium';
        case 'LOW': return 'nf-prio-low';
        default: return 'nf-prio-default';
    }
};

const WorkloadTaskCard = ({ task, index, onClick, onOpenCredentials }: WorkloadTaskCardProps) => {
    const navigate = useNavigate();
    const { canAccessClientCredentials } = useCredentialAccess();

    // Resolve Client Name & ID: Try Task Client -> Project Client -> Project Name
    const clientName = task.client?.name || task.project?.client?.name || task.project?.name || 'Cliente N/A';
    const resolvedClientId = task.client_id || task.client?.id || task.project?.client_id || null;

    // Check Overdue
    const isOverdue = task.due_date && new Date(task.due_date) < new Date() && task.status !== 'DONE';
    const isDone = task.status === 'DONE';

    return (
        <Draggable draggableId={task.draggable_id || task.id} index={index}>
            {(provided, snapshot) => (
                <div
                    ref={provided.innerRef}
                    {...provided.draggableProps}
                    {...provided.dragHandleProps}
                    onClick={() => onClick(task)}
                    className={`nf-workload-task ${snapshot.isDragging ? 'nf-workload-task--dragging' : ''} ${isOverdue ? 'nf-workload-task--overdue' : ''} ${isDone ? 'nf-workload-task--done' : ''}`}
                    style={{
                        ...provided.draggableProps.style,
                        // Specific overrides for priority strip implementation
                    }}
                >
                    {/* Priority Strip (Left Border Simulation or internal element) */}
                    <div
                        className={`nf-workload-task-strip nf-prio-strip ${getPriorityClass(task.priority)}`}
                    />

                    <div className="nf-workload-task-body">

                        {/* Header: Client Name (Hierarquia: Small & Muted) */}
                        <div className="nf-workload-task-top">
                            <span className="nf-workload-task-client" title={clientName}>
                                {clientName}
                            </span>
                            {/* Optional: Task Number for tech feel */}
                            <span className="nf-workload-task-number">
                                #{task.task_number}
                            </span>
                        </div>

                        {/* Title (Standard System Font) */}
                        <h4 className={`nf-workload-task-title ${isDone ? 'nf-workload-task-title--done' : ''}`}>
                            {task.title}
                        </h4>

                        {/* Footer: Date & Meta */}
                        <div className="nf-workload-task-footer">
                            {/* Due Date Badge */}
                            {task.due_date ? (
                                <div className={`nf-workload-task-date ${isOverdue ? 'nf-workload-task-date--overdue' : ''}`}>
                                    <span className="material-symbols-outlined nf-workload-task-date-icon">calendar_today</span>
                                    <span>
                                        {new Date(task.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })}
                                    </span>
                                </div>
                            ) : (
                                <>
                                    {task.is_continuous ? (
                                        <div className="nf-workload-task-meta" title="Tarefa Contínua">
                                            <span className="material-symbols-outlined nf-workload-task-date-icon">all_inclusive</span>
                                            <span className="nf-workload-task-meta-label">Contínua</span>
                                        </div>
                                    ) : (
                                        <div className="nf-workload-task-meta nf-workload-task-meta--warning" title="Sem Prazo Definido">
                                            <span className="material-symbols-outlined nf-workload-task-date-icon">warning</span>
                                            <span className="nf-workload-task-meta-label">Sem Prazo</span>
                                        </div>
                                    )}
                                </>
                            )}

                            <div className="nf-workload-task-actions">
                                {resolvedClientId && canAccessClientCredentials(resolvedClientId) && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (onOpenCredentials) {
                                                onOpenCredentials(resolvedClientId, clientName);
                                            } else {
                                                navigate(`/credentials/${resolvedClientId}`);
                                            }
                                        }}
                                        className="nf-task-cred-btn"
                                        title="Abrir credenciais do cliente"
                                    >
                                        <span className="material-symbols-outlined nf-workload-task-credential-icon">vpn_key</span>
                                    </button>
                                )}

                                {/* Estimated Time (Workload Context) */}
                                {Number(task.estimated_time) > 0 && (
                                    <span className="nf-workload-estimate">
                                        {task.estimated_time}h
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )
            }
        </Draggable >
    );
};

export default memo(WorkloadTaskCard);
