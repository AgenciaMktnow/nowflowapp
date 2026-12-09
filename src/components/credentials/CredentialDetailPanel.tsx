import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    credentialService,
    type ClientCredential,
    type CredentialClient,
    type CredentialPayload,
} from '../../services/credential.service';

interface CredentialDetailPanelProps {
    credential: ClientCredential;
    clientName: string;
    clients: CredentialClient[];
    updatedBy?: { full_name: string | null; email: string } | null;
    onClose: () => void;
    onUpdate: (id: string, payload: CredentialPayload) => Promise<boolean>;
    onDelete: (credential: ClientCredential) => Promise<void>;
}

function toSafeHref(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    return `https://${trimmed}`;
}

export default function CredentialDetailPanel({
    credential,
    clientName,
    clients,
    updatedBy,
    onClose,
    onUpdate,
    onDelete,
}: CredentialDetailPanelProps) {
    const versionKey = `${credential.id}:${credential.updated_at}`;

    const [revealedState, setRevealedState] = useState<{
        versionKey: string;
        visible: boolean;
        value: string | null;
    }>({
        versionKey: '',
        visible: false,
        value: null,
    });
    const [loadingPassword, setLoadingPassword] = useState(false);

    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const [editingId, setEditingId] = useState<string | null>(null);
    const [editClientId, setEditClientId] = useState(credential.client_id || '');
    const [editServiceName, setEditServiceName] = useState(credential.service_name);
    const [editUrl, setEditUrl] = useState(credential.url || '');
    const [editUsername, setEditUsername] = useState(credential.username || '');
    const [editPassword, setEditPassword] = useState('');
    const [editPasswordDirty, setEditPasswordDirty] = useState(false);
    const [editShowPassword, setEditShowPassword] = useState(false);
    const [loadingEditPassword, setLoadingEditPassword] = useState(false);
    const [editNotes, setEditNotes] = useState(credential.notes || '');
    const [saving, setSaving] = useState(false);

    const isEditing = editingId === credential.id;
    const isSameVersion = revealedState.versionKey === versionKey;
    const showPassword = isSameVersion && revealedState.visible;
    const cachedPassword = isSameVersion ? revealedState.value : null;
    const confirmDelete = confirmDeleteId === credential.id;

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (isEditing) {
                if (!saving) {
                    setEditingId(null);
                }
            } else {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isEditing, saving, onClose]);

    const fetchPassword = async (): Promise<string | null> => {
        if (isSameVersion && revealedState.value !== null) {
            return revealedState.value;
        }
        setLoadingPassword(true);
        try {
            const { data, error } = await credentialService.getCredentialPassword(credential.id);
            if (error) {
                toast.error(`Erro ao carregar senha: ${error.message}`);
                return null;
            }
            return data;
        } finally {
            setLoadingPassword(false);
        }
    };

    const handleTogglePassword = async () => {
        if (showPassword) {
            setRevealedState(prev => ({ ...prev, versionKey, visible: false }));
            return;
        }

        const secret = await fetchPassword();
        if (secret !== null) {
            setRevealedState({ versionKey, visible: true, value: secret });
        }
    };

    const handleCopy = async (value: string | null, label: string) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            toast.success(`${label} copiado!`);
        } catch {
            toast.error(`Não foi possível copiar ${label.toLowerCase()}.`);
        }
    };

    const handleCopyPassword = async () => {
        const secret = await fetchPassword();
        if (secret === null) return;
        setRevealedState(prev => ({
            versionKey,
            visible: prev.versionKey === versionKey ? prev.visible : false,
            value: secret,
        }));
        await handleCopy(secret, 'Senha');
    };

    const handleStartEdit = () => {
        setConfirmDeleteId(null);
        setEditClientId(credential.client_id || '');
        setEditServiceName(credential.service_name);
        setEditUrl(credential.url || '');
        setEditUsername(credential.username || '');
        setEditPassword('');
        setEditPasswordDirty(false);
        setEditShowPassword(false);
        setEditNotes(credential.notes || '');
        setEditingId(credential.id);
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setSaving(false);
    };

    const handleLoadCurrentPasswordForEdit = async () => {
        setLoadingEditPassword(true);
        try {
            const { data, error } = await credentialService.getCredentialPassword(credential.id);
            if (error) {
                toast.error(`Erro ao carregar senha atual: ${error.message}`);
                return;
            }
            setEditPassword(data || '');
            setEditPasswordDirty(true);
            setEditShowPassword(true);
        } finally {
            setLoadingEditPassword(false);
        }
    };

    const handleSubmitEdit = async (event: React.FormEvent) => {
        event.preventDefault();

        const isUnassignedTriage = credential.client_id === null;
        if (!isUnassignedTriage && !editClientId) {
            toast.error('Selecione um cliente.');
            return;
        }
        if (!editServiceName.trim()) {
            toast.error('Informe o nome do serviço/acesso.');
            return;
        }

        setSaving(true);
        try {
            const ok = await onUpdate(credential.id, {
                client_id: editClientId || null,
                service_name: editServiceName.trim(),
                url: editUrl.trim() || null,
                username: editUsername.trim() || null,
                password: editPasswordDirty ? (editPassword || null) : null,
                update_password: editPasswordDirty,
                notes: editNotes.trim() || null,
            });

            if (ok) {
                setEditingId(null);
                setRevealedState({ versionKey: '', visible: false, value: null });
            }
        } finally {
            setSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        setDeleting(true);
        try {
            await onDelete(credential);
        } finally {
            setDeleting(false);
        }
    };

    const formattedUpdatedAt = new Date(credential.updated_at).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    const updatedByName = updatedBy?.full_name?.trim() || '';
    const updatedByEmail = updatedBy?.email?.trim() || '';
    const updatedByLabel =
        updatedByName && updatedByEmail && updatedByName.toLowerCase() !== updatedByEmail.toLowerCase()
            ? `${updatedByName} (${updatedByEmail})`
            : updatedByEmail || updatedByName || null;

    if (isEditing) {
        return (
            <div className="nf-cred-panel">
                <div className="nf-cred-panel__header">
                    <div className="nf-cred-card__left">
                        <div className="nf-cred-card__icon">
                            <span className="nf-icon nf-icon--lg">edit</span>
                        </div>
                        <div className="nf-cred-card__body">
                            <h2 className="nf-cred-card__title" style={{ fontSize: '17px' }}>
                                Editando: {credential.service_name}
                            </h2>
                            <p className="nf-cred-card__meta">
                                Altere os campos abaixo e salve para atualizar
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleCancelEdit}
                        className="nf-icon-btn"
                        title="Cancelar edição"
                    >
                        <span className="nf-icon nf-icon--lg">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmitEdit} className="nf-cred-panel__body">
                    <div>
                        <label className="nf-label">
                            Cliente {credential.client_id !== null ? '*' : '(opcional na Triagem)'}
                        </label>
                        <select
                            value={editClientId}
                            onChange={event => setEditClientId(event.target.value)}
                            required={credential.client_id !== null}
                            className="nf-select"
                        >
                            {credential.client_id === null && (
                                <option value="">Manter na Triagem (sem cliente)</option>
                            )}
                            {clients.map(client => (
                                <option key={client.id} value={client.id}>
                                    {client.name}
                                    {client.status === 'INACTIVE' ? ' (Inativo)' : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="nf-label">Nome do Acesso / Serviço *</label>
                        <input
                            type="text"
                            value={editServiceName}
                            onChange={event => setEditServiceName(event.target.value)}
                            placeholder="Ex.: Hostgator, Google Workspace, Instagram..."
                            required
                            className="nf-input"
                        />
                    </div>

                    <div>
                        <label className="nf-label">URL / Portal do Cliente</label>
                        <input
                            type="text"
                            value={editUrl}
                            onChange={event => setEditUrl(event.target.value)}
                            placeholder="https://portal.exemplo.com.br"
                            className="nf-input"
                        />
                    </div>

                    <div className="nf-form-grid-2">
                        <div>
                            <label className="nf-label">Usuário / E-mail</label>
                            <input
                                type="text"
                                value={editUsername}
                                onChange={event => setEditUsername(event.target.value)}
                                placeholder="usuario@empresa.com.br"
                                autoComplete="off"
                                className="nf-input"
                            />
                        </div>

                        <div>
                            <div className="nf-cred-field__top" style={{ marginBottom: '6px' }}>
                                <label className="nf-label" style={{ marginBottom: 0 }}>Senha</label>
                                {credential.has_password && !editPasswordDirty && (
                                    <button
                                        type="button"
                                        disabled={loadingEditPassword}
                                        onClick={handleLoadCurrentPasswordForEdit}
                                        className="nf-notif-panel__action-btn"
                                        style={{ color: 'var(--text-primary)', textDecoration: 'underline' }}
                                    >
                                        {loadingEditPassword ? 'Carregando...' : 'Ver/editar atual'}
                                    </button>
                                )}
                            </div>
                            <div className="nf-password-input-wrap">
                                <input
                                    type={editShowPassword ? 'text' : 'password'}
                                    value={editPassword}
                                    onChange={event => {
                                        setEditPassword(event.target.value);
                                        setEditPasswordDirty(true);
                                    }}
                                    placeholder={
                                        credential.has_password && !editPasswordDirty
                                            ? 'Manter senha atual (digite para alterar)'
                                            : '••••••••'
                                    }
                                    autoComplete="new-password"
                                    className="nf-input"
                                />
                                <button
                                    type="button"
                                    onClick={() => setEditShowPassword(prev => !prev)}
                                    className="nf-password-input-wrap__toggle"
                                    title={editShowPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                >
                                    <span className="nf-icon nf-icon--md">
                                        {editShowPassword ? 'visibility_off' : 'visibility'}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="nf-label">Observações</label>
                        <textarea
                            rows={3}
                            value={editNotes}
                            onChange={event => setEditNotes(event.target.value)}
                            placeholder="Ex.: Autenticação em 2 fatores, e-mail de recuperação, instruções..."
                            className="nf-textarea"
                        />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={handleCancelEdit}
                            className="nf-btn nf-btn--secondary"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="nf-btn nf-btn--primary"
                        >
                            {saving ? 'Salvando...' : 'Salvar alterações'}
                        </button>
                    </div>
                </form>
            </div>
        );
    }

    return (
        <div className="nf-cred-panel">
            <div className="nf-cred-panel__header">
                <div className="nf-cred-card__left">
                    <div className="nf-cred-card__icon">
                        <span className="nf-icon nf-icon--lg">vpn_key</span>
                    </div>
                    <div className="nf-cred-card__body">
                        <h2 className="nf-cred-card__title" style={{ fontSize: '18px' }}>
                            {credential.service_name}
                        </h2>
                        <p className="nf-cred-card__meta">
                            Cliente: <strong style={{ color: 'var(--text-primary)' }}>{clientName}</strong>
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    className="nf-icon-btn"
                    title="Fechar detalhes (Esc)"
                >
                    <span className="nf-icon nf-icon--lg">close</span>
                </button>
            </div>

            <div className="nf-cred-panel__body">
                {/* URL */}
                <div className="nf-cred-field">
                    <div className="nf-cred-field__top">
                        <span className="nf-cred-field__label">URL</span>
                        {credential.url && (
                            <div className="nf-cred-field__actions">
                                <a
                                    href={toSafeHref(credential.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="nf-btn nf-btn--sm nf-btn--ghost"
                                >
                                    <span className="nf-icon nf-icon--xs">open_in_new</span>
                                    Abrir
                                </a>
                                <button
                                    type="button"
                                    onClick={() => handleCopy(credential.url, 'URL')}
                                    className="nf-btn nf-btn--sm nf-btn--ghost"
                                >
                                    <span className="nf-icon nf-icon--xs">content_copy</span>
                                    Copiar
                                </button>
                            </div>
                        )}
                    </div>
                    {credential.url ? (
                        <p className="nf-cred-field__value">{credential.url}</p>
                    ) : (
                        <p className="nf-cred-field__empty">Não informada</p>
                    )}
                </div>

                {/* Usuário */}
                <div className="nf-cred-field">
                    <div className="nf-cred-field__top">
                        <span className="nf-cred-field__label">Usuário / E-mail</span>
                        {credential.username && (
                            <button
                                type="button"
                                onClick={() => handleCopy(credential.username, 'Usuário')}
                                className="nf-btn nf-btn--sm nf-btn--ghost"
                            >
                                <span className="nf-icon nf-icon--xs">content_copy</span>
                                Copiar
                            </button>
                        )}
                    </div>
                    {credential.username ? (
                        <p className="nf-cred-field__value nf-cred-field__value--mono">{credential.username}</p>
                    ) : (
                        <p className="nf-cred-field__empty">Não informado</p>
                    )}
                </div>

                {/* Senha */}
                <div className="nf-cred-field">
                    <div className="nf-cred-field__top">
                        <span className="nf-cred-field__label">Senha</span>
                        {credential.has_password && (
                            <div className="nf-cred-field__actions">
                                <button
                                    type="button"
                                    disabled={loadingPassword}
                                    onClick={handleTogglePassword}
                                    className="nf-btn nf-btn--sm nf-btn--ghost"
                                >
                                    <span className="nf-icon nf-icon--xs">
                                        {showPassword ? 'visibility_off' : 'visibility'}
                                    </span>
                                    {loadingPassword ? 'Carregando...' : showPassword ? 'Ocultar' : 'Mostrar'}
                                </button>
                                <button
                                    type="button"
                                    disabled={loadingPassword}
                                    onClick={handleCopyPassword}
                                    className="nf-btn nf-btn--sm nf-btn--secondary"
                                >
                                    <span className="nf-icon nf-icon--xs">content_copy</span>
                                    Copiar
                                </button>
                            </div>
                        )}
                    </div>
                    {credential.has_password ? (
                        <p className="nf-cred-field__value nf-cred-field__value--mono">
                            {showPassword && cachedPassword !== null ? cachedPassword : '••••••••••••'}
                        </p>
                    ) : (
                        <p className="nf-cred-field__empty">Não informada</p>
                    )}
                </div>

                {/* Observações */}
                <div className="nf-cred-field">
                    <div className="nf-cred-field__top">
                        <span className="nf-cred-field__label">Observações</span>
                    </div>
                    {credential.notes ? (
                        <p className="nf-cred-field__value nf-cred-field__value--notes">
                            {credential.notes}
                        </p>
                    ) : (
                        <p className="nf-cred-field__empty">Sem observações cadastradas</p>
                    )}
                </div>
            </div>

            <div className="nf-cred-panel__footer">
                <div className="nf-cred-panel__audit">
                    <p>Atualizado em {formattedUpdatedAt}</p>
                    {updatedByLabel && (
                        <p className="nf-cred-panel__audit-author">
                            Por: <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{updatedByLabel}</strong>
                        </p>
                    )}
                </div>

                {confirmDelete ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--status-danger)' }}>
                            Confirmar exclusão?
                        </span>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="nf-btn nf-btn--sm nf-btn--secondary"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={handleConfirmDelete}
                            className="nf-btn nf-btn--sm nf-btn--danger-solid"
                        >
                            {deleting ? 'Excluindo...' : 'Excluir'}
                        </button>
                    </div>
                ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <button
                            type="button"
                            onClick={() => setConfirmDeleteId(credential.id)}
                            className="nf-btn nf-btn--sm nf-btn--danger"
                        >
                            <span className="nf-icon nf-icon--xs">delete</span>
                            Excluir
                        </button>
                        <button
                            type="button"
                            onClick={handleStartEdit}
                            className="nf-btn nf-btn--sm nf-btn--primary"
                        >
                            <span className="nf-icon nf-icon--xs">edit</span>
                            Editar
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
