import { useEffect, useMemo, useState } from 'react';
import type { OrgUserOption } from '../../services/credential.service';

interface ClientAccessModalProps {
    isOpen: boolean;
    clientName: string;
    users: OrgUserOption[];
    initialUserIds: string[];
    onClose: () => void;
    onSave: (selectedUserIds: string[]) => Promise<boolean>;
}

const SUPER_ADMIN_EMAILS = new Set([
    'neto@mktnow.com.br',
    'duqueneto@gmail.com',
    'duqueneto@gmail.com.br',
    'mauricio@mktnow.com.br',
]);

function isAlwaysManager(user: OrgUserOption): boolean {
    return (
        user.is_super_admin === true ||
        SUPER_ADMIN_EMAILS.has(user.email) ||
        user.role === 'ADMIN' ||
        user.role === 'MANAGER'
    );
}

function formatRoleLabel(user: OrgUserOption): string {
    if (user.is_super_admin || SUPER_ADMIN_EMAILS.has(user.email)) return 'Super Admin';
    switch (user.role) {
        case 'ADMIN':
            return 'Admin';
        case 'MANAGER':
            return 'Manager';
        case 'MEMBER':
            return 'Membro';
        case 'CLIENT':
            return 'Cliente';
        default:
            return user.role;
    }
}

export default function ClientAccessModal({
    isOpen,
    clientName,
    users,
    initialUserIds,
    onClose,
    onSave,
}: ClientAccessModalProps) {
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setSelectedIds(new Set(initialUserIds));
        setSearch('');
        setSaving(false);
    }, [isOpen, initialUserIds]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !saving) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, saving, onClose]);

    const { regularUsers, managerUsers } = useMemo(() => {
        const query = search.trim().toLocaleLowerCase('pt-BR');
        const filtered = users.filter(user => {
            if (!query) return true;
            return (
                (user.full_name || '').toLocaleLowerCase('pt-BR').includes(query) ||
                user.email.toLocaleLowerCase('pt-BR').includes(query)
            );
        });

        const regulars: OrgUserOption[] = [];
        const managers: OrgUserOption[] = [];

        filtered.forEach(user => {
            if (isAlwaysManager(user)) {
                managers.push(user);
            } else {
                regulars.push(user);
            }
        });

        return { regularUsers: regulars, managerUsers: managers };
    }, [users, search]);

    if (!isOpen) return null;

    const toggleUser = (userId: string) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(userId)) {
                next.delete(userId);
            } else {
                next.add(userId);
            }
            return next;
        });
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const ok = await onSave(Array.from(selectedIds));
            if (ok) {
                onClose();
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            className="nf-modal-backdrop"
            onClick={() => !saving && onClose()}
        >
            <div
                className="nf-modal"
                style={{ maxWidth: '520px' }}
                onClick={event => event.stopPropagation()}
            >
                <div className="nf-modal__header">
                    <div style={{ minWidth: 0 }}>
                        <h2 className="nf-modal__title">Acessos — {clientName}</h2>
                        <p className="nf-modal__subtitle">
                            Marque quais usuários podem visualizar, criar, editar e excluir credenciais deste cliente.
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="nf-icon-btn"
                        title="Fechar"
                    >
                        <span className="nf-icon nf-icon--lg">close</span>
                    </button>
                </div>

                <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div className="nf-search-field">
                        <span className="nf-icon nf-icon--md nf-search-field__icon">search</span>
                        <input
                            type="text"
                            value={search}
                            onChange={event => setSearch(event.target.value)}
                            placeholder="Buscar usuário por nome ou e-mail..."
                            className="nf-input nf-search-field__input"
                        />
                    </div>
                </div>

                <div className="nf-modal__body" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <div>
                        <span className="nf-label">
                            Usuários da equipe ({selectedIds.size} liberado{selectedIds.size === 1 ? '' : 's'})
                        </span>

                        {regularUsers.length === 0 ? (
                            <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-surface-subtle)' }}>
                                Nenhum usuário encontrado.
                            </p>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {regularUsers.map(user => {
                                    const checked = selectedIds.has(user.id);
                                    return (
                                        <label
                                            key={user.id}
                                            className={`nf-access-row ${checked ? 'nf-access-row--checked' : ''}`}
                                        >
                                            <div className="nf-access-row__left">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleUser(user.id)}
                                                    style={{ width: '16px', height: '16px', accentColor: 'var(--btn-primary-bg)' }}
                                                />
                                                <div style={{ minWidth: 0 }}>
                                                    <p className="nf-access-row__name">{user.full_name || user.email}</p>
                                                    <p className="nf-access-row__email">{user.email}</p>
                                                </div>
                                            </div>
                                            <span className="nf-badge nf-badge--neutral">
                                                {formatRoleLabel(user)}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {managerUsers.length > 0 && (
                        <div>
                            <span className="nf-label">
                                Acesso automático (Super Admin / Admin / Manager)
                            </span>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {managerUsers.map(user => (
                                    <div key={user.id} className="nf-access-row nf-access-row--readonly">
                                        <div className="nf-access-row__left">
                                            <span className="nf-icon nf-icon--md" style={{ color: 'var(--text-primary)' }}>
                                                verified_user
                                            </span>
                                            <div style={{ minWidth: 0 }}>
                                                <p className="nf-access-row__name">{user.full_name || user.email}</p>
                                                <p className="nf-access-row__email">{user.email}</p>
                                            </div>
                                        </div>
                                        <span className="nf-badge nf-badge--neutral">
                                            {formatRoleLabel(user)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className="nf-modal__footer">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="nf-btn nf-btn--secondary"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleSave}
                        className="nf-btn nf-btn--primary"
                    >
                        {saving ? 'Salvando...' : 'Salvar acessos'}
                    </button>
                </div>
            </div>
        </div>
    );
}
