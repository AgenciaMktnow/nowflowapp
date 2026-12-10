import { memo, useMemo } from 'react';
import { Droppable } from '@hello-pangea/dnd';
import WorkloadTaskCard from './WorkloadTaskCard';
import UserAvatar from './common/UserAvatar';

interface WorkloadColumnProps {
    userId: string | 'unassigned';
    user?: { id: string; full_name: string; avatar_url?: string };
    tasks: any[];
    onTaskClick: (task: any) => void;
    onOpenCredentials?: (clientId: string, clientName: string) => void;
}

const WorkloadColumn = ({ userId, user, tasks, onTaskClick, onOpenCredentials }: WorkloadColumnProps) => {


    // Performance: Memoize total hours calculation
    const totalHours = useMemo(() => {
        return tasks.reduce((acc, task) => {
            return acc + (Number(task.estimated_time) || 0);
        }, 0);
    }, [tasks]);

    // Color Logic for Overload (example threshold: > 40h)
    const isOverloaded = totalHours > 40;
    const statsColor = isOverloaded ? 'nf-workload-overloaded' : 'nf-workload-normal';

    return (
        <div className="nf-workload-col">
            {/* Column Header */}
            <div className={`nf-workload-col-header ${userId === 'unassigned' ? 'nf-workload-col-header--unassigned' : ''}`}>
                <div className="nf-workload-col-user">
                    <div className="nf-workload-col-avatar-wrap">
                        {userId === 'unassigned' ? (
                            <div className="nf-workload-unassigned-avatar">
                                <span className="nf-icon nf-icon--xs">person_off</span>
                            </div>
                        ) : (
                            <UserAvatar
                                user={user}
                                size="md" // 32px
                                className="nf-avatar-subtle"
                            />
                        )}
                    </div>
                    <div className="nf-workload-col-user-meta">
                        <span className="nf-workload-user-name">
                            {userId === 'unassigned' ? 'Sem Responsável' : (user?.full_name || 'Usuário Indisponível')}
                        </span>
                        <span className="nf-workload-task-count">{tasks.length} Tarefa(s)</span>
                    </div>
                </div>

                {/* Hours Badge */}
                <div className={`nf-workload-hours ${statsColor}`}>
                    <span>Carga</span>
                    <strong>{totalHours}h</strong>
                </div>
            </div>

            {/* Droppable Area */}
            <Droppable droppableId={userId} type="TASK">
                {(provided, snapshot) => (
                    <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`nf-workload-col-body ${snapshot.isDraggingOver ? 'nf-workload-col--over' : ''}`}
                        style={{ minHeight: '200px' }}
                    >
                        {tasks.map((task, index) => (
                            <WorkloadTaskCard
                                key={task.draggable_id || task.id}
                                task={task}
                                index={index}
                                onClick={onTaskClick}
                                onOpenCredentials={onOpenCredentials}
                            />
                        ))}
                        {provided.placeholder}

                        {tasks.length === 0 && (
                            <div className="nf-workload-empty">
                                Livre
                            </div>
                        )}
                    </div>
                )}
            </Droppable>
        </div>
    );
};

export default memo(WorkloadColumn);
