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
            setClientId(initialData.client_id);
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => !saving && onClose()}
        >
            <div
                className="w-full max-w-xl overflow-hidden rounded-xl border border-white/10 bg-surface-dark shadow-2xl"
                onClick={event => event.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
                    <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
                            <span className="material-symbols-outlined text-[20px]">
                                {isEditing ? 'edit' : 'add_circle'}
                            </span>
                        </div>
                        <h2 className="text-lg font-bold text-white">
                            {isEditing ? 'Editar Credencial' : 'Nova Credencial'}
                        </h2>
                    </div>

                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="flex size-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-white/5 hover:text-white"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="max-h-[80vh] overflow-y-auto px-6 py-5">
                    <div className="space-y-4">
                        {/* Cliente */}
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                                Cliente *
                            </label>
                            <select
                                value={clientId}
                                onChange={event => setClientId(event.target.value)}
                                required
                                className="w-full rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-primary/60"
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

                        {/* Serviço / Acesso */}
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                                Nome do Acesso / Serviço *
                            </label>
                            <input
                                type="text"
                                value={serviceName}
                                onChange={event => setServiceName(event.target.value)}
                                placeholder="Ex.: Hostgator, Google Workspace, Instagram..."
                                required
                                className="w-full rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                            />
                            {!isEditing && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {SERVICE_SUGGESTIONS.map(suggestion => (
                                        <button
                                            key={suggestion}
                                            type="button"
                                            onClick={() => setServiceName(suggestion)}
                                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${serviceName === suggestion
                                                ? 'border-primary/50 bg-primary/15 text-primary'
                                                : 'border-white/10 bg-white/5 text-text-muted hover:border-white/20 hover:text-white'
                                                }`}
                                        >
                                            {suggestion}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* URL */}
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                                URL / Portal do Cliente
                            </label>
                            <input
                                type="text"
                                value={url}
                                onChange={event => setUrl(event.target.value)}
                                placeholder="https://portal.exemplo.com.br"
                                className="w-full rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                            />
                        </div>

                        {/* Usuário & Senha */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                                    Usuário / E-mail
                                </label>
                                <input
                                    type="text"
                                    value={username}
                                    onChange={event => setUsername(event.target.value)}
                                    placeholder="usuario@empresa.com.br"
                                    autoComplete="off"
                                    className="w-full rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                                />
                            </div>

                            <div>
                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                                        Senha
                                    </label>
                                    {isEditing && initialData?.has_password && !passwordDirty && (
                                        <button
                                            type="button"
                                            disabled={loadingExistingPassword}
                                            onClick={handleLoadCurrentPassword}
                                            className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
                                        >
                                            {loadingExistingPassword ? 'Carregando...' : 'Ver/editar atual'}
                                        </button>
                                    )}
                                </div>
                                <div className="relative">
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
                                        className="w-full rounded-lg border border-white/10 bg-background-dark py-2.5 pl-3.5 pr-10 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(prev => !prev)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted transition-colors hover:text-white"
                                        title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                    >
                                        <span className="material-symbols-outlined text-[18px]">
                                            {showPassword ? 'visibility_off' : 'visibility'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Observações */}
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-text-secondary">
                                Observações
                            </label>
                            <textarea
                                rows={3}
                                value={notes}
                                onChange={event => setNotes(event.target.value)}
                                placeholder="Ex.: Autenticação em 2 fatores no celular do financeiro, e-mail de recuperação, instruções..."
                                className="w-full resize-none rounded-lg border border-white/10 bg-background-dark px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/60"
                            />
                        </div>
                    </div>

                    <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={onClose}
                            className="rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-white"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                            {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Cadastrar credencial'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
