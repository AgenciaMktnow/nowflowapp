import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import NewTask from '../pages/NewTask';

interface TaskEditDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    taskNumber?: string;
    onSuccess: () => void;
}

export default function TaskEditDrawer({ isOpen, onClose, taskNumber, onSuccess }: TaskEditDrawerProps) {

    // Prevent body scroll when drawer is open
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return createPortal(
        <div className="nf-drawer-overlay">
            {/* Backdrop */}
            <div
                className="nf-drawer-backdrop"
                onClick={onClose}
            />

            {/* Modal Panel */}
            <div className="nf-drawer-panel">
                <div className="nf-drawer-header">
                    <h2 className="nf-drawer-title">
                        <span className="nf-icon nf-icon--lg nf-task-edit-drawer-icon">edit_document</span>
                        Editar Tarefa <span className="nf-text-muted">#{taskNumber}</span>
                    </h2>
                    <button
                        onClick={onClose}
                        className="nf-icon-btn"
                    >
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                <div className="nf-drawer-body">
                    {/* Render NewTask in Drawer/Modal Mode */}
                    <NewTask
                        isDrawer={true}
                        taskNumber={taskNumber}
                        onClose={onClose}
                        onSuccess={onSuccess}
                    />
                </div>
            </div>
        </div>,
        document.body
    );
}
