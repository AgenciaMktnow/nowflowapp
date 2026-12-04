import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import SelectDropdown from '../SelectDropdown';

interface User {
    id: string;
    full_name: string;
    email: string;
}

interface UserDeleteModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (targetUserId: string, newOwnerId: string | null) => Promise<void>;
    userToDelete: User;
    allUsers: User[];
}

export default function UserDeleteModal({
    isOpen,
    onClose,
    onConfirm,
    userToDelete,
    allUsers,
}: UserDeleteModalProps) {
    const [taskCount, setTaskCount] = useState<number | null>(null);
    const [isLoadingCount, setIsLoadingCount] = useState(false);
    const [selectedOwnerId, setSelectedOwnerId] = useState<string>('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const potentialOwners = allUsers.filter(u => u.id !== userToDelete.id);
    const ownerOptions = potentialOwners.map(u => ({
        label: u.full_name,
        value: u.id,
    }));

    useEffect(() => {
        if (!isOpen || !userToDelete.id) return;
        let cancelled = false;

        const fetchTaskCount = async () => {
            setIsLoadingCount(true);
            setSelectedOwnerId('');
            try {
                const { count, error } = await supabase
                    .from('tasks')
                    .select('*', { count: 'exact', head: true })
                    .eq('assignee_id', userToDelete.id);

                if (error) throw error;
                if (!cancelled) setTaskCount(count || 0);
            } catch (error) {
                console.error('Error fetching task count:', error);
                if (!cancelled) setTaskCount(0);
            } finally {
                if (!cancelled) setIsLoadingCount(false);
            }
        };

        fetchTaskCount();
        return () => {
            cancelled = true;
        };
    }, [isOpen, userToDelete]);

    const handleConfirm = async () => {
        setIsSubmitting(true);
        try {
            await onConfirm(userToDelete.id, selectedOwnerId || null);
            onClose();
        } catch (error) {
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="nf-modal-backdrop" onClick={() => !isSubmitting && onClose()}>
            <div
                className="nf-modal"
                style={{ maxWidth: '460px' }}
                onClick={e => e.stopPropagation()}
            >
                <div className="nf-modal__header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className="nf-icon nf-icon--xl" style={{ color: 'var(--status-danger)' }}>
                            warning
                        </span>
                        <h3 className="nf-modal__title">Excluir Usuário</h3>
                    </div>
                    <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={onClose}
                        className="nf-icon-btn"
                    >
                        <span className="nf-icon nf-icon--lg">close</span>
                    </button>
                </div>

                <div className="nf-modal__body" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                        Você está prestes a excluir{' '}
                        <strong style={{ color: 'var(--text-primary)' }}>{userToDelete.full_name}</strong>.
                    </p>

                    <div className="nf-cred-field">
                        <div className="nf-cred-field__top">
                            <span className="nf-cred-field__label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <span className="nf-icon nf-icon--sm">assignment</span>
                                Tarefas Vinculadas
                            </span>
                        </div>
                        {isLoadingCount ? (
                            <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Calculando...</span>
                        ) : (
                            <p style={{ margin: 0, fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {taskCount}{' '}
                                <span style={{ fontSize: '13px', fontWeight: 400, color: 'var(--text-secondary)' }}>
                                    tarefas pendentes
                                </span>
                            </p>
                        )}
                    </div>

                    {taskCount && taskCount > 0 ? (
                        <div>
                            <label className="nf-label">Para quem deseja transferi-las?</label>
                            <SelectDropdown
                                options={ownerOptions}
                                value={selectedOwnerId}
                                onChange={setSelectedOwnerId}
                                placeholder="Selecione um novo responsável"
                                icon="person"
                            />
                            {!selectedOwnerId && (
                                <p style={{ margin: '8px 0 0', fontSize: '12px', color: 'var(--status-warning)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span className="nf-icon nf-icon--xs">info</span>
                                    Se não transferir, as tarefas ficarão sem responsável.
                                </p>
                            )}
                        </div>
                    ) : (
                        <p style={{ margin: 0, fontSize: '13px', fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                            Este usuário não possui tarefas ativas para transferir.
                        </p>
                    )}
                </div>

                <div className="nf-modal__footer">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="nf-btn nf-btn--secondary"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={isSubmitting}
                        className="nf-btn nf-btn--danger"
                    >
                        {isSubmitting ? (
                            <>
                                <span className="nf-icon nf-icon--md nf-spin">progress_activity</span>
                                Processando...
                            </>
                        ) : (
                            <>
                                <span className="nf-icon nf-icon--md">delete</span>
                                {selectedOwnerId ? 'Transferir e Excluir' : 'Confirmar Exclusão'}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
