import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    credentialService,
    type ClientCredential,
    type CredentialClient,
    type CredentialPayload,
} from '../../services/credential.service';

interface CredentialFormModalProps {
    isOpen: boolean;
    clients: CredentialClient[];
    defaultClientId?: string;
    initialData?: ClientCredential | null;
    onClose: () => void;
    onSubmit: (payload: CredentialPayload, editingId?: string) => Promise<boolean>;
}

const SERVICE_SUGGESTIONS = [
    'Hostgator',
    'Google Workspace',
    'Instagram',
    'Facebook',
    'Meta Ads',
    'Google Ads',
    'WordPress',
    'Registro.br',
];

export default function CredentialFormModal({
    isOpen,
    clients,
    defaultClientId,
    initialData,
    onClose,
    onSubmit,
}: CredentialFormModalProps) {
    const [clientId, setClientId] = useState('');
    const [serviceName, setServiceName] = useState('');
    const [url, setUrl] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [passwordDirty, setPasswordDirty] = useState(false);
    const [loadingExistingPassword, setLoadingExistingPassword] = useState(false);
    const [notes, setNotes] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;

        if (initialData) {
            setClientId(initialData.client_id || '');
            setServiceName(initialData.service_name);
            setUrl(initialData.url || '');
            setUsername(initialData.username || '');
            setPassword('');
            setPasswordDirty(false);
            setNotes(initialData.notes || '');
        } else {
            setClientId(defaultClientId || (clients.length === 1 ? clients[0].id : ''));
            setServiceName('');
            setUrl('');
            setUsername('');
            setPassword('');
            setPasswordDirty(true);
            setNotes('');
        }
        setShowPassword(false);
        setLoadingExistingPassword(false);
        setSaving(false);
    }, [isOpen, initialData, defaultClientId, clients]);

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

    if (!isOpen) return null;

    const isEditing = Boolean(initialData);

    const handleLoadCurrentPassword = async () => {
        if (!initialData) return;
        setLoadingExistingPassword(true);
        try {
            const { data, error } = await credentialService.getCredentialPassword(initialData.id);
            if (error) {
                toast.error(`Erro ao carregar senha atual: ${error.message}`);
                return;
            }
            setPassword(data || '');
            setPasswordDirty(true);
            setShowPassword(true);
        } finally {
            setLoadingExistingPassword(false);
        }
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();

        if (!clientId) {
            toast.error('Selecione um cliente.');
            return;
        }
        if (!serviceName.trim()) {
            toast.error('Informe o nome do serviço/acesso (ex.: Hostgator).');
            return;
        }

        setSaving(true);
        try {
            const ok = await onSubmit(
                {
                    client_id: clientId,
                    service_name: serviceName.trim(),
                    url: url.trim() || null,
                    username: username.trim() || null,
                    password: passwordDirty ? (password || null) : null,
                    update_password: !isEditing || passwordDirty,
                    notes: notes.trim() || null,
                },
                initialData?.id
            );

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
                onClick={event => event.stopPropagation()}
            >
                <div className="nf-modal__header">
                    <div className="nf-cred-card__left">
                        <div className="nf-cred-card__icon" style={{ width: '36px', height: '36px' }}>
                            <span className="nf-icon nf-icon--lg">
                                {isEditing ? 'edit' : 'add_circle'}
                            </span>
                        </div>
                        <h2 className="nf-modal__title">
                            {isEditing ? 'Editar Credencial' : 'Nova Credencial'}
                        </h2>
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

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
                    <div className="nf-modal__body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div>
                            <label className="nf-label">Cliente *</label>
                            <select
                                value={clientId}
                                onChange={event => setClientId(event.target.value)}
                                required
                                className="nf-select"
                            >
                                <option value="">Selecione um cliente...</option>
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
                                value={serviceName}
                                onChange={event => setServiceName(event.target.value)}
                                placeholder="Ex.: Hostgator, Google Workspace, Instagram..."
                                required
                                className="nf-input"
                            />
                            {!isEditing && (
                                <div className="nf-suggestion-pills">
                                    {SERVICE_SUGGESTIONS.map(suggestion => (
                                        <button
                                            key={suggestion}
                                            type="button"
                                            onClick={() => setServiceName(suggestion)}
                                            className={`nf-suggestion-pill ${serviceName === suggestion ? 'nf-suggestion-pill--active' : ''}`}
                                        >
                                            {suggestion}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div>
                            <label className="nf-label">URL / Portal do Cliente</label>
                            <input
                                type="text"
                                value={url}
                                onChange={event => setUrl(event.target.value)}
                                placeholder="https://portal.exemplo.com.br"
                                className="nf-input"
                            />
                        </div>

                        <div className="nf-form-grid-2">
                            <div>
                                <label className="nf-label">Usuário / E-mail</label>
                                <input
                                    type="text"
                                    value={username}
                                    onChange={event => setUsername(event.target.value)}
                                    placeholder="usuario@empresa.com.br"
                                    autoComplete="off"
                                    className="nf-input"
                                />
                            </div>

                            <div>
                                <div className="nf-cred-field__top" style={{ marginBottom: '6px' }}>
                                    <label className="nf-label" style={{ marginBottom: 0 }}>Senha</label>
                                    {isEditing && initialData?.has_password && !passwordDirty && (
                                        <button
                                            type="button"
                                            disabled={loadingExistingPassword}
                                            onClick={handleLoadCurrentPassword}
                                            className="nf-notif-panel__action-btn"
                                            style={{ color: 'var(--text-primary)', textDecoration: 'underline' }}
                                        >
                                            {loadingExistingPassword ? 'Carregando...' : 'Ver/editar atual'}
                                        </button>
                                    )}
                                </div>
                                <div className="nf-password-input-wrap">
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={event => {
                                            setPassword(event.target.value);
                                            setPasswordDirty(true);
                                        }}
                                        placeholder={
                                            isEditing && initialData?.has_password && !passwordDirty
                                                ? 'Manter senha atual (digite para alterar)'
                                                : '••••••••'
                                        }
                                        autoComplete="new-password"
                                        className="nf-input"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(prev => !prev)}
                                        className="nf-password-input-wrap__toggle"
                                        title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                    >
                                        <span className="nf-icon nf-icon--md">
                                            {showPassword ? 'visibility_off' : 'visibility'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="nf-label">Observações</label>
                            <textarea
                                rows={3}
                                value={notes}
                                onChange={event => setNotes(event.target.value)}
                                placeholder="Ex.: Autenticação em 2 fatores no celular do financeiro, e-mail de recuperação, instruções..."
                                className="nf-textarea"
                            />
                        </div>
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
                            type="submit"
                            disabled={saving}
                            className="nf-btn nf-btn--primary"
                        >
                            {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Cadastrar credencial'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
