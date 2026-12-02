import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import Header from '../components/layout/Header/Header';
import ClientAccessModal from '../components/credentials/ClientAccessModal';
import CredentialFormModal from '../components/credentials/CredentialFormModal';
import CredentialViewModal from '../components/credentials/CredentialViewModal';
import { useAuth } from '../contexts/AuthContext';
import { invalidateCredentialAccessCache } from '../hooks/useCredentialAccess';
import {
    credentialService,
    type ClientCredential,
    type ClientCredentialAccess,
    type CredentialClient,
    type CredentialPayload,
    type OrgUserOption,
} from '../services/credential.service';

function normalizeText(value?: string | null): string {
    return (value || '').trim().toLocaleLowerCase('pt-BR');
}

function credentialMatchesQuery(credential: ClientCredential, query: string): boolean {
    if (!query) return true;
    return (
        normalizeText(credential.service_name).includes(query) ||
        normalizeText(credential.url).includes(query) ||
        normalizeText(credential.username).includes(query) ||
        normalizeText(credential.notes).includes(query)
    );
}

function clientMatchesQuery(client: CredentialClient, query: string): boolean {
    if (!query) return true;
    return (
        normalizeText(client.name).includes(query) ||
        normalizeText(client.company_name).includes(query)
    );
}

function extractDomain(rawUrl?: string | null): string | null {
    if (!rawUrl) return null;
    try {
        const href = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        return new URL(href).hostname.replace(/^www\./, '');
    } catch {
        return rawUrl;
    }
}

export default function Credentials() {
    const navigate = useNavigate();
    const { clientId } = useParams<{ clientId?: string }>();
    const { user, userProfile, isSuperAdmin } = useAuth();

    const [clients, setClients] = useState<CredentialClient[]>([]);
    const [credentials, setCredentials] = useState<ClientCredential[]>([]);
    const [accessList, setAccessList] = useState<ClientCredentialAccess[]>([]);
    const [orgUsers, setOrgUsers] = useState<OrgUserOption[]>([]);

    const [loading, setLoading] = useState(true);
    const [migrationMissing, setMigrationMissing] = useState(false);
    const [searchState, setSearchState] = useState<{ scope: string; value: string }>({
        scope: '__root__',
        value: '',
    });

    // Modals
    const [viewingState, setViewingState] = useState<{ scope: string; credential: ClientCredential | null }>({
        scope: '__root__',
        credential: null,
    });
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingCredential, setEditingCredential] = useState<ClientCredential | null>(null);
    const [isAccessModalOpen, setIsAccessModalOpen] = useState(false);

    const currentScope = clientId || '__root__';
    const search = searchState.scope === currentScope ? searchState.value : '';
    const setSearch = (value: string) => setSearchState({ scope: currentScope, value });
    const viewingCredential = viewingState.scope === currentScope ? viewingState.credential : null;
    const setViewingCredential = (credential: ClientCredential | null) =>
        setViewingState({ scope: currentScope, credential });

    const organizationId = userProfile?.organization_id;

    const canManageAccess = Boolean(
        isSuperAdmin ||
        userProfile?.role === 'ADMIN' ||
        userProfile?.role === 'MANAGER'
    );

    const fetchAllData = useCallback(async (orgId: string, requireUsers: boolean) => {
        const [clientsRes, credentialsRes, accessRes, usersRes] = await Promise.all([
            credentialService.getClients(),
            credentialService.getCredentials(),
            credentialService.getAccessList(),
            credentialService.getOrganizationUsers(orgId),
        ]);

        const firstError =
            credentialsRes.error ||
            accessRes.error ||
            clientsRes.error ||
            (requireUsers ? usersRes.error : null);
        return {
            clients: clientsRes.data || [],
            credentials: credentialsRes.data || [],
            accessList: accessRes.data || [],
            orgUsers: usersRes.data || [],
            error: firstError,
        };
    }, []);

    const loadData = useCallback(async () => {
        if (!organizationId) return;

        setLoading(true);
        setMigrationMissing(false);

        const result = await fetchAllData(organizationId, canManageAccess);
        if (result.error) {
            const msg = result.error.message || '';
            if (
                msg.includes('client_credentials') ||
                msg.includes('client_credential_access') ||
                msg.includes('does not exist') ||
                msg.includes('Could not find the table')
            ) {
                setMigrationMissing(true);
            } else {
                console.error('Error loading credentials data:', result.error);
                toast.error('Erro ao carregar as credenciais.');
            }
            setLoading(false);
            return;
        }

        setClients(result.clients);
        setCredentials(result.credentials);
        setAccessList(result.accessList);
        setOrgUsers(result.orgUsers);
        setLoading(false);
    }, [canManageAccess, fetchAllData, organizationId]);

    useEffect(() => {
        if (!organizationId) return;
        let cancelled = false;

        fetchAllData(organizationId, canManageAccess).then(result => {
            if (cancelled) return;
            if (result.error) {
                const msg = result.error.message || '';
                if (
                    msg.includes('client_credentials') ||
                    msg.includes('client_credential_access') ||
                    msg.includes('does not exist') ||
                    msg.includes('Could not find the table')
                ) {
                    setMigrationMissing(true);
                } else {
                    console.error('Error loading credentials data:', result.error);
                    toast.error('Erro ao carregar as credenciais.');
                }
                setLoading(false);
                return;
            }

            setMigrationMissing(false);
            setClients(result.clients);
            setCredentials(result.credentials);
            setAccessList(result.accessList);
            setOrgUsers(result.orgUsers);
            setLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, [canManageAccess, fetchAllData, organizationId]);

    const clientMap = useMemo(() => {
        return new Map(clients.map(client => [client.id, client]));
    }, [clients]);

    const userMap = useMemo(() => {
        const map = new Map<string, { full_name: string | null; email: string }>();
        orgUsers.forEach(orgUser => {
            map.set(orgUser.id, { full_name: orgUser.full_name, email: orgUser.email });
        });
        if (userProfile?.id && !map.has(userProfile.id)) {
            map.set(userProfile.id, {
                full_name: userProfile.full_name || null,
                email: userProfile.email,
            });
        }
        return map;
    }, [orgUsers, userProfile]);

    const myAllowedClientIds = useMemo(() => {
        if (canManageAccess) {
            return new Set(clients.map(c => c.id));
        }
        return new Set(
            accessList
                .filter(item => item.user_id === user?.id)
                .map(item => item.client_id)
        );
    }, [accessList, canManageAccess, clients, user?.id]);

    const credentialsByClient = useMemo(() => {
        const map = new Map<string, ClientCredential[]>();
        credentials.forEach(cred => {
            const existing = map.get(cred.client_id) || [];
            existing.push(cred);
            map.set(cred.client_id, existing);
        });
        return map;
    }, [credentials]);

    // Clients that have at least 1 credential visible to the current user
    const clientsWithCredentials = useMemo(() => {
        return clients
            .filter(client => (credentialsByClient.get(client.id)?.length || 0) > 0)
            .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }, [clients, credentialsByClient]);

    // Clients eligible in the "Nova Credencial / Editar" dropdown
    const eligibleClientsForForm = useMemo(() => {
        return clients.filter(client => {
            const isEditingThisClient = editingCredential?.client_id === client.id;
            const isActiveOrEditing = client.status === 'ACTIVE' || isEditingThisClient || client.id === clientId;
            return isActiveOrEditing && myAllowedClientIds.has(client.id);
        });
    }, [clients, clientId, editingCredential?.client_id, myAllowedClientIds]);

    const normalizedQuery = normalizeText(search);

    // Page 1: filtered clients (match by client name OR by any credential inside that client)
    const filteredClientsPage1 = useMemo(() => {
        if (!normalizedQuery) {
            return clientsWithCredentials.map(client => ({
                client,
                count: credentialsByClient.get(client.id)?.length || 0,
                matchedCredentials: [] as ClientCredential[],
            }));
        }

        return clientsWithCredentials
            .map(client => {
                const clientCreds = credentialsByClient.get(client.id) || [];
                const clientMatches = clientMatchesQuery(client, normalizedQuery);
                const matchedCreds = clientCreds.filter(cred => credentialMatchesQuery(cred, normalizedQuery));

                if (!clientMatches && matchedCreds.length === 0) {
                    return null;
                }

                return {
                    client,
                    count: clientCreds.length,
                    matchedCredentials: matchedCreds,
                };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);
    }, [clientsWithCredentials, credentialsByClient, normalizedQuery]);

    // Page 2: selected client and its credentials
    const selectedClient = clientId ? clientMap.get(clientId) || null : null;
    const hasAccessToSelectedClient = Boolean(selectedClient && myAllowedClientIds.has(selectedClient.id));

    const selectedClientCredentials = useMemo(() => {
        if (!selectedClient) return [];
        return credentialsByClient.get(selectedClient.id) || [];
    }, [credentialsByClient, selectedClient]);

    const filteredClientCredentials = useMemo(() => {
        if (!normalizedQuery) return selectedClientCredentials;
        return selectedClientCredentials.filter(cred => credentialMatchesQuery(cred, normalizedQuery));
    }, [normalizedQuery, selectedClientCredentials]);

    // Page 2: cross-client search results (allows searching for another client OR a credential in another client)
    const otherMatchingClients = useMemo(() => {
        if (!selectedClient || !normalizedQuery) return [];

        return clientsWithCredentials
            .filter(client => client.id !== selectedClient.id)
            .map(client => {
                const clientCreds = credentialsByClient.get(client.id) || [];
                const clientMatch = clientMatchesQuery(client, normalizedQuery);
                const matchedCreds = clientCreds.filter(cred => credentialMatchesQuery(cred, normalizedQuery));
                if (!clientMatch && matchedCreds.length === 0) return null;
                return {
                    client,
                    count: clientCreds.length,
                    matchedCredentials: matchedCreds,
                };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);
    }, [clientsWithCredentials, credentialsByClient, normalizedQuery, selectedClient]);

    // Access user IDs for the currently selected client
    const selectedClientAccessUserIds = useMemo(() => {
        if (!selectedClient) return [];
        return accessList
            .filter(item => item.client_id === selectedClient.id)
            .map(item => item.user_id);
    }, [accessList, selectedClient]);

    const handleOpenNewModal = () => {
        setEditingCredential(null);
        setIsFormOpen(true);
    };

    const handleOpenEditModal = (credential: ClientCredential) => {
        setViewingCredential(null);
        setEditingCredential(credential);
        setIsFormOpen(true);
    };

    const handleSaveCredential = async (payload: CredentialPayload, editingId?: string): Promise<boolean> => {
        if (!user?.id || !userProfile?.organization_id) {
            toast.error('Sessão inválida. Faça login novamente.');
            return false;
        }

        if (editingId) {
            const { data, error } = await credentialService.updateCredential({
                id: editingId,
                payload,
            });
            if (error || !data) {
                toast.error(`Erro ao atualizar credencial: ${error?.message || 'erro desconhecido'}`);
                return false;
            }
            toast.success('Credencial atualizada com sucesso!');
            await loadData();
            return true;
        }

        const { data, error } = await credentialService.createCredential(payload);
        if (error || !data) {
            toast.error(`Erro ao cadastrar credencial: ${error?.message || 'erro desconhecido'}`);
            return false;
        }
        toast.success('Credencial cadastrada com sucesso!');
        await loadData();
        return true;
    };

    const handleDeleteCredential = async (credential: ClientCredential) => {
        const { error } = await credentialService.deleteCredential(credential.id);
        if (error) {
            toast.error(`Erro ao excluir credencial: ${error.message}`);
            return;
        }
        toast.success('Credencial excluída.');
        setViewingCredential(null);
        await loadData();
    };

    const handleSaveClientAccess = async (selectedUserIds: string[]): Promise<boolean> => {
        if (!selectedClient || !user?.id || !userProfile?.organization_id) return false;

        const { error } = await credentialService.syncClientAccess({
            organizationId: userProfile.organization_id,
            clientId: selectedClient.id,
            userIds: selectedUserIds,
        });

        if (error) {
            toast.error(`Erro ao salvar acessos: ${error.message}`);
            return false;
        }

        invalidateCredentialAccessCache();
        toast.success('Permissões de acesso atualizadas!');
        await loadData();
        return true;
    };

    const canCreateAnyCredential = eligibleClientsForForm.length > 0;

    return (
        <div className="flex min-h-full flex-col bg-background-dark">
            <Header title="Credenciais" />

            <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
                <div className="mx-auto w-full max-w-6xl">
                    {migrationMissing ? (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-amber-200">
                            <div className="flex items-start gap-3">
                                <span className="material-symbols-outlined mt-0.5 text-amber-400">warning</span>
                                <div>
                                    <h2 className="text-base font-bold text-white">
                                        Migration de Credenciais ainda não aplicada no banco de dados
                                    </h2>
                                    <p className="mt-1 text-sm text-amber-100/80">
                                        Aplique o arquivo <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">supabase/migrations/20261202131500_create_client_credentials.sql</code> no Supabase para ativar as tabelas <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">client_credentials</code> e <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">client_credential_access</code>.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={loadData}
                                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-black transition-opacity hover:opacity-90"
                                    >
                                        <span className="material-symbols-outlined text-[16px]">refresh</span>
                                        Tentar novamente
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : clientId ? (
                        /* =================================================================
                           PÁGINA 2: CREDENCIAIS DO CLIENTE SELECIONADO
                        ================================================================= */
                        !loading && !hasAccessToSelectedClient ? (
                            <div className="py-20 text-center">
                                <span className="material-symbols-outlined mb-3 text-5xl text-text-muted opacity-50">
                                    lock
                                </span>
                                <h2 className="text-lg font-bold text-white">Cliente não encontrado ou sem acesso</h2>
                                <p className="mt-1 text-sm text-text-muted">
                                    Você não tem permissão para visualizar as credenciais deste cliente.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => navigate('/credentials')}
                                    className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:border-primary/40 hover:text-primary"
                                >
                                    <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                                    Voltar para clientes
                                </button>
                            </div>
                        ) : selectedClient ? (
                            <>
                                {/* Page 2 Header */}
                                <div className="mb-6 flex flex-col gap-4 border-b border-white/5 pb-6 lg:flex-row lg:items-center lg:justify-between">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() => navigate('/credentials')}
                                            className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 text-text-secondary transition-colors hover:border-primary/40 hover:text-primary"
                                            title="Voltar para clientes"
                                        >
                                            <span className="material-symbols-outlined">arrow_back</span>
                                        </button>
                                        <div className="min-w-0">
                                            <h1 className="truncate text-2xl font-bold text-white">
                                                {selectedClient.name}
                                            </h1>
                                            <p className="text-sm text-text-muted">
                                                {selectedClientCredentials.length}{' '}
                                                {selectedClientCredentials.length === 1 ? 'credencial cadastrada' : 'credenciais cadastradas'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                                        <div className="relative w-full sm:w-72">
                                            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-lg text-text-muted">
                                                search
                                            </span>
                                            <input
                                                value={search}
                                                onChange={event => setSearch(event.target.value)}
                                                placeholder="Buscar credencial ou cliente"
                                                className="w-full rounded-lg border border-white/10 bg-surface-dark py-2.5 pl-10 pr-8 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/50"
                                            />
                                            {search && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSearch('')}
                                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-white"
                                                    title="Limpar busca"
                                                >
                                                    <span className="material-symbols-outlined text-[16px]">close</span>
                                                </button>
                                            )}
                                        </div>

                                        {canManageAccess && (
                                            <button
                                                type="button"
                                                onClick={() => setIsAccessModalOpen(true)}
                                                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-white/10 bg-surface-dark px-3.5 py-2.5 text-sm font-medium text-white transition-colors hover:border-primary/40 hover:text-primary"
                                            >
                                                <span className="material-symbols-outlined text-[18px]">manage_accounts</span>
                                                Acessos ({selectedClientAccessUserIds.length})
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={handleOpenNewModal}
                                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-black transition-opacity hover:opacity-90"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">add</span>
                                            Nova Credencial
                                        </button>
                                    </div>
                                </div>

                                {/* Credentials grid */}
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    {filteredClientCredentials.map(credential => {
                                        const domain = extractDomain(credential.url);
                                        return (
                                            <button
                                                key={credential.id}
                                                type="button"
                                                onClick={() => setViewingCredential(credential)}
                                                className="group flex min-h-24 items-center justify-between gap-4 rounded-lg border border-white/5 bg-surface-dark p-4 text-left transition-colors hover:border-primary/40 hover:bg-surface-highlight"
                                            >
                                                <div className="flex min-w-0 items-center gap-3.5">
                                                    <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                                                        <span className="material-symbols-outlined">vpn_key</span>
                                                    </span>
                                                    <div className="min-w-0">
                                                        <h2 className="truncate font-semibold text-white">
                                                            {credential.service_name}
                                                        </h2>
                                                        {domain && (
                                                            <p className="mt-0.5 truncate text-xs text-text-muted">
                                                                {domain}
                                                            </p>
                                                        )}
                                                        {credential.username && (
                                                            <p className="mt-1 truncate text-xs text-text-secondary">
                                                                {credential.username}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                <span className="material-symbols-outlined shrink-0 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-primary">
                                                    chevron_right
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {!loading && filteredClientCredentials.length === 0 && (
                                    <div className="py-16 text-center text-text-muted">
                                        <span className="material-symbols-outlined mb-3 text-4xl opacity-40">
                                            {normalizedQuery ? 'search_off' : 'vpn_key_off'}
                                        </span>
                                        <p>
                                            {normalizedQuery
                                                ? `Nenhuma credencial de "${selectedClient.name}" encontrada para "${search}".`
                                                : 'Nenhuma credencial cadastrada para este cliente ainda.'}
                                        </p>
                                    </div>
                                )}

                                {/* Cross-client quick jump when searching on Page 2 */}
                                {otherMatchingClients.length > 0 && (
                                    <div className="mt-8 border-t border-white/10 pt-6">
                                        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
                                            Outros clientes encontrados para &ldquo;{search}&rdquo;
                                        </h3>
                                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                            {otherMatchingClients.map(({ client, count, matchedCredentials }) => (
                                                <button
                                                    key={client.id}
                                                    type="button"
                                                    onClick={() => navigate(`/credentials/${client.id}`)}
                                                    className="group flex items-center justify-between gap-4 rounded-lg border border-white/5 bg-surface-dark/80 p-4 text-left transition-colors hover:border-primary/40 hover:bg-surface-highlight"
                                                >
                                                    <div className="min-w-0">
                                                        <p className="truncate font-semibold text-white">{client.name}</p>
                                                        <p className="mt-0.5 text-xs text-text-muted">
                                                            {count} {count === 1 ? 'credencial' : 'credenciais'}
                                                        </p>
                                                        {matchedCredentials.length > 0 && (
                                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                                {matchedCredentials.slice(0, 4).map(cred => (
                                                                    <span
                                                                        key={cred.id}
                                                                        className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
                                                                    >
                                                                        {cred.service_name}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <span className="material-symbols-outlined shrink-0 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-primary">
                                                        chevron_right
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        ) : null
                    ) : (
                        /* =================================================================
                           PÁGINA 1: LISTA DE CLIENTES COM CREDENCIAIS CADASTRADAS
                        ================================================================= */
                        <>
                            <div className="mb-6 flex flex-col gap-4 border-b border-white/5 pb-6 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <h1 className="text-2xl font-bold text-white">Credenciais por cliente</h1>
                                    <p className="mt-1 text-sm text-text-muted">
                                        Selecione um cliente para visualizar e gerenciar suas credenciais de acesso.
                                    </p>
                                </div>

                                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                                    <div className="relative w-full sm:w-72">
                                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-lg text-text-muted">
                                            search
                                        </span>
                                        <input
                                            value={search}
                                            onChange={event => setSearch(event.target.value)}
                                            placeholder="Buscar por cliente ou credencial"
                                            className="w-full rounded-lg border border-white/10 bg-surface-dark py-2.5 pl-10 pr-8 text-sm text-white outline-none transition-colors placeholder:text-text-muted focus:border-primary/50"
                                        />
                                        {search && (
                                            <button
                                                type="button"
                                                onClick={() => setSearch('')}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-white"
                                                title="Limpar busca"
                                            >
                                                <span className="material-symbols-outlined text-[16px]">close</span>
                                            </button>
                                        )}
                                    </div>

                                    {canCreateAnyCredential && (
                                        <button
                                            type="button"
                                            onClick={handleOpenNewModal}
                                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-black transition-opacity hover:opacity-90"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">add</span>
                                            Nova Credencial
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                {filteredClientsPage1.map(({ client, count, matchedCredentials }) => (
                                    <div
                                        key={client.id}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => navigate(`/credentials/${client.id}`)}
                                        onKeyDown={event => {
                                            if (event.key === 'Enter' || event.key === ' ') {
                                                event.preventDefault();
                                                navigate(`/credentials/${client.id}`);
                                            }
                                        }}
                                        className="group flex min-h-28 cursor-pointer items-center gap-4 rounded-lg border border-white/5 bg-surface-dark p-5 text-left transition-colors hover:border-primary/40 hover:bg-surface-highlight"
                                    >
                                        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                                            <span className="material-symbols-outlined">vpn_key</span>
                                        </span>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <span className="block truncate text-lg font-bold text-white">
                                                    {client.name}
                                                </span>
                                                {client.status === 'INACTIVE' && (
                                                    <span className="shrink-0 rounded bg-red-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-red-400">
                                                        Inativo
                                                    </span>
                                                )}
                                            </div>

                                            <span className="mt-1 block text-sm text-text-muted">
                                                {count} {count === 1 ? 'credencial cadastrada' : 'credenciais cadastradas'}
                                            </span>

                                            {normalizedQuery && matchedCredentials.length > 0 && (
                                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                                    {matchedCredentials.slice(0, 4).map(cred => (
                                                        <button
                                                            key={cred.id}
                                                            type="button"
                                                            onClick={event => {
                                                                event.stopPropagation();
                                                                setViewingCredential(cred);
                                                            }}
                                                            className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/20"
                                                            title={`Abrir credencial ${cred.service_name}`}
                                                        >
                                                            {cred.service_name}
                                                        </button>
                                                    ))}
                                                    {matchedCredentials.length > 4 && (
                                                        <span className="px-1 py-0.5 text-[11px] text-text-muted">
                                                            +{matchedCredentials.length - 4}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <span className="material-symbols-outlined shrink-0 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-primary">
                                            chevron_right
                                        </span>
                                    </div>
                                ))}
                            </div>

                            {!loading && filteredClientsPage1.length === 0 && (
                                <div className="py-20 text-center text-text-muted">
                                    <span className="material-symbols-outlined mb-3 text-4xl opacity-40">
                                        {normalizedQuery ? 'search_off' : 'vpn_key_off'}
                                    </span>
                                    <p>
                                        {normalizedQuery
                                            ? `Nenhum cliente ou credencial encontrado para "${search}".`
                                            : canCreateAnyCredential
                                                ? 'Nenhuma credencial cadastrada ainda. Clique em "Nova Credencial" para começar.'
                                                : 'Você ainda não possui acesso a credenciais de nenhum cliente.'}
                                    </p>
                                </div>
                            )}
                        </>
                    )}

                    {loading && (
                        <div className="flex items-center justify-center py-20 text-text-muted">
                            <span className="material-symbols-outlined animate-spin">progress_activity</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Modal de Visualização */}
            <CredentialViewModal
                credential={viewingCredential}
                clientName={
                    viewingCredential
                        ? clientMap.get(viewingCredential.client_id)?.name || 'Cliente'
                        : ''
                }
                updatedBy={
                    viewingCredential?.updated_by
                        ? userMap.get(viewingCredential.updated_by) || null
                        : null
                }
                onClose={() => setViewingCredential(null)}
                onEdit={handleOpenEditModal}
                onDelete={handleDeleteCredential}
            />

            {/* Modal de Cadastro / Edição */}
            <CredentialFormModal
                isOpen={isFormOpen}
                clients={eligibleClientsForForm}
                defaultClientId={selectedClient?.id}
                initialData={editingCredential}
                onClose={() => {
                    setIsFormOpen(false);
                    setEditingCredential(null);
                }}
                onSubmit={handleSaveCredential}
            />

            {/* Modal de Gestão de Usuários com Acesso ao Cliente */}
            {canManageAccess && selectedClient && (
                <ClientAccessModal
                    isOpen={isAccessModalOpen}
                    clientName={selectedClient.name}
                    users={orgUsers}
                    initialUserIds={selectedClientAccessUserIds}
                    onClose={() => setIsAccessModalOpen(false)}
                    onSave={handleSaveClientAccess}
                />
            )}
        </div>
    );
}
