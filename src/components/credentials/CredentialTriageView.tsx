import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
    credentialService,
    type ClientCredential,
    type CredentialBoardOption,
    type CredentialClient,
} from '../../services/credential.service';
import SelectDropdown from '../SelectDropdown';

interface CredentialTriageViewProps {
    credentials: ClientCredential[];
    clients: CredentialClient[];
    boards: CredentialBoardOption[];
    organizationId: string | null;
    selectedCredentialId: string | null;
    onSelectCredential: (cred: ClientCredential) => void;
    onAssigned: (targetClient: CredentialClient, assignedCount: number) => void;
    onClientCreated: (newClient: CredentialClient) => void;
    onOpenImport: () => void;
}

interface TriageGroup {
    vaultName: string;
    items: ClientCredential[];
}

function isInactiveBoardName(name: string): boolean {
    return name.trim().toLocaleLowerCase('pt-BR') === 'inativos';
}

export default function CredentialTriageView({
    credentials,
    clients,
    boards,
    organizationId,
    selectedCredentialId,
    onSelectCredential,
    onAssigned,
    onClientCreated,
    onOpenImport,
}: CredentialTriageViewProps) {
    const [search, setSearch] = useState('');
    const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
    const [targetClientId, setTargetClientId] = useState('');
    const [assigning, setAssigning] = useState(false);

    // Quick create client inline state
    const [showCreateClient, setShowCreateClient] = useState(false);
    const [newClientName, setNewClientName] = useState('');
    const [newClientStatus, setNewClientStatus] = useState<'ACTIVE' | 'INACTIVE' | null>(null);
    const [newClientBoardId, setNewClientBoardId] = useState('');
    const [creatingClient, setCreatingClient] = useState(false);

    const activeBoards = useMemo(
        () =>
            boards
                .filter((board) => !isInactiveBoardName(board.name))
                .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })),
        [boards]
    );

    const inactiveBoard = useMemo(
        () => boards.find((board) => isInactiveBoardName(board.name)) || null,
        [boards]
    );

    const activeBoardOptions = useMemo(
        () => [
            { label: 'Selecione o quadro (núcleo)...', value: '' },
            ...activeBoards.map((board) => ({ label: board.name, value: board.id })),
        ],
        [activeBoards]
    );

    const requiresBoardSelection = newClientStatus === 'ACTIVE' && activeBoards.length > 0;
    const canSubmitNewClient =
        Boolean(newClientName.trim()) &&
        newClientStatus !== null &&
        (!requiresBoardSelection || Boolean(newClientBoardId));

    const groups = useMemo<TriageGroup[]>(() => {
        const term = search.trim().toLowerCase();
        const filtered = credentials.filter((cred) => {
            if (!term) return true;
            return (
                cred.service_name.toLowerCase().includes(term) ||
                (cred.username || '').toLowerCase().includes(term) ||
                (cred.import_source_vault || '').toLowerCase().includes(term) ||
                (cred.notes || '').toLowerCase().includes(term)
            );
        });

        const map = new Map<string, ClientCredential[]>();
        filtered.forEach((cred) => {
            const vault = cred.import_source_vault?.trim() || 'Sem pasta';
            const list = map.get(vault) || [];
            list.push(cred);
            map.set(vault, list);
        });

        return Array.from(map.entries())
            .sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }))
            .map(([vaultName, items]) => ({
                vaultName,
                items: items.sort((a, b) =>
                    a.service_name.localeCompare(b.service_name, 'pt-BR', { sensitivity: 'base' })
                ),
            }));
    }, [credentials, search]);

    // Keep only IDs that still exist in triage
    const validSelectedIds = useMemo(() => {
        const currentIds = new Set(credentials.map((c) => c.id));
        const next = new Set<string>();
        selectedIds.forEach((id) => {
            if (currentIds.has(id)) next.add(id);
        });
        return next;
    }, [credentials, selectedIds]);

    const toggleOne = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleGroup = (items: ClientCredential[]) => {
        const allSelected = items.every((item) => validSelectedIds.has(item.id));
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (allSelected) {
                items.forEach((item) => next.delete(item.id));
            } else {
                items.forEach((item) => next.add(item.id));
            }
            return next;
        });
    };

    const resetCreateClientForm = () => {
        setShowCreateClient(false);
        setNewClientName('');
        setNewClientStatus(null);
        setNewClientBoardId('');
    };

    const clearSelection = () => {
        setSelectedIds(new Set());
        setTargetClientId('');
        resetCreateClientForm();
    };

    const handleAssign = async (clientOverride?: CredentialClient) => {
        const ids = Array.from(validSelectedIds);
        if (ids.length === 0) return;

        const targetClient =
            clientOverride || clients.find((c) => c.id === targetClientId);

        if (!targetClient) {
            toast.warning('Selecione um cliente de destino ou crie um novo cliente.');
            return;
        }

        setAssigning(true);
        const { count, error } = await credentialService.assignCredentialsToClient({
            credentialIds: ids,
            clientId: targetClient.id,
        });
        setAssigning(false);

        if (error) {
            toast.error(error.message || 'Erro ao vincular credenciais.');
            return;
        }

        toast.success(`${count || ids.length} credencial(is) vinculada(s) a ${targetClient.name}!`);
        clearSelection();
        onAssigned(targetClient, count || ids.length);
    };

    const handleQuickCreateAndAssign = async () => {
        if (!organizationId) {
            toast.error('Organização não identificada.');
            return;
        }
        const trimmed = newClientName.trim();
        if (!trimmed) {
            toast.warning('Digite o nome do novo cliente.');
            return;
        }
        if (!newClientStatus) {
            toast.warning('Informe se o cliente será Ativo ou Inativo.');
            return;
        }
        if (requiresBoardSelection && !newClientBoardId) {
            toast.warning('Selecione o quadro (núcleo) para este cliente ativo.');
            return;
        }

        const defaultBoardId =
            newClientStatus === 'ACTIVE'
                ? newClientBoardId || null
                : inactiveBoard?.id ?? null;

        setCreatingClient(true);
        const { data: createdClient, error } = await credentialService.createClientQuick({
            organizationId,
            name: trimmed,
            status: newClientStatus,
            defaultBoardId,
        });
        setCreatingClient(false);

        if (error || !createdClient) {
            toast.error(error?.message || 'Erro ao criar cliente.');
            return;
        }

        onClientCreated(createdClient);
        setTargetClientId(createdClient.id);
        resetCreateClientForm();

        if (validSelectedIds.size > 0) {
            await handleAssign(createdClient);
        } else {
            toast.success(`Cliente "${createdClient.name}" criado!`);
        }
    };

    const clientOptions = useMemo(
        () => [
            { label: 'Selecione um cliente...', value: '' },
            ...clients
                .slice()
                .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }))
                .map((c) => ({
                    label: c.status === 'INACTIVE' ? `${c.name} (Inativo)` : c.name,
                    value: c.id,
                })),
        ],
        [clients]
    );

    return (
        <div className="nf-triage-panel">
            {/* Search & Action Header */}
            <div className="nf-triage-toolbar">
                <div className="nf-input-with-icon nf-triage-search">
                    <span className="nf-icon nf-icon--md">search</span>
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filtrar por pasta, serviço ou usuário..."
                        className="nf-input"
                    />
                </div>
                <button type="button" onClick={onOpenImport} className="nf-btn nf-btn--secondary nf-btn--sm">
                    <span className="nf-icon nf-icon--sm">upload_file</span>
                    Importar JSON
                </button>
            </div>

            {/* Bulk Assign Bar (when 1+ selected) */}
            {validSelectedIds.size > 0 && (
                <div className="nf-triage-bulk-bar">
                    <div className="nf-triage-bulk-top">
                        <span className="nf-triage-bulk-count">
                            <strong>{validSelectedIds.size}</strong> credencial(is) selecionada(s)
                        </span>
                        <button
                            type="button"
                            onClick={clearSelection}
                            className="nf-btn nf-btn--ghost nf-btn--sm"
                            disabled={assigning || creatingClient}
                        >
                            Limpar seleção
                        </button>
                    </div>

                    {!showCreateClient ? (
                        <div className="nf-triage-bulk-controls">
                            <SelectDropdown
                                options={clientOptions}
                                value={targetClientId}
                                onChange={setTargetClientId}
                                placeholder="Escolha o cliente..."
                                icon="domain"
                                className="nf-triage-client-select"
                            />
                            <button
                                type="button"
                                onClick={() => void handleAssign()}
                                className="nf-btn nf-btn--primary nf-btn--sm"
                                disabled={!targetClientId || assigning}
                            >
                                <span className="nf-icon nf-icon--sm">link</span>
                                {assigning ? 'Vinculando...' : 'Vincular'}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    // Suggest group name if all selected items share the same vault
                                    const selectedItems = credentials.filter((c) => validSelectedIds.has(c.id));
                                    const vaults = new Set(selectedItems.map((c) => c.import_source_vault).filter(Boolean));
                                    if (vaults.size === 1) {
                                        setNewClientName(Array.from(vaults)[0] || '');
                                    }
                                    setNewClientStatus(null);
                                    setNewClientBoardId('');
                                    setShowCreateClient(true);
                                }}
                                className="nf-btn nf-btn--secondary nf-btn--sm"
                                disabled={assigning}
                            >
                                <span className="nf-icon nf-icon--sm">add_business</span>
                                Criar cliente
                            </button>
                        </div>
                    ) : (
                        <div className="nf-triage-create-box">
                            <input
                                type="text"
                                value={newClientName}
                                onChange={(e) => setNewClientName(e.target.value)}
                                placeholder="Nome do novo cliente..."
                                className="nf-input nf-triage-create-input"
                                autoFocus
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void handleQuickCreateAndAssign();
                                    }
                                }}
                            />

                            <div className="nf-triage-create-field">
                                <span className="nf-triage-create-label">Status do cliente</span>
                                <div className="nf-triage-choice-row" role="radiogroup" aria-label="Status do cliente">
                                    <button
                                        type="button"
                                        role="radio"
                                        aria-checked={newClientStatus === 'ACTIVE'}
                                        onClick={() => setNewClientStatus('ACTIVE')}
                                        className={`nf-triage-choice-pill ${
                                            newClientStatus === 'ACTIVE' ? 'nf-triage-choice-pill--active' : ''
                                        }`}
                                        disabled={creatingClient || assigning}
                                    >
                                        <span className="nf-icon nf-icon--xs">check_circle</span>
                                        Ativo
                                    </button>
                                    <button
                                        type="button"
                                        role="radio"
                                        aria-checked={newClientStatus === 'INACTIVE'}
                                        onClick={() => {
                                            setNewClientStatus('INACTIVE');
                                            setNewClientBoardId('');
                                        }}
                                        className={`nf-triage-choice-pill ${
                                            newClientStatus === 'INACTIVE' ? 'nf-triage-choice-pill--inactive' : ''
                                        }`}
                                        disabled={creatingClient || assigning}
                                    >
                                        <span className="nf-icon nf-icon--xs">pause_circle</span>
                                        Inativo
                                    </button>
                                </div>
                            </div>

                            {newClientStatus === 'ACTIVE' && (
                                <div className="nf-triage-create-field">
                                    <span className="nf-triage-create-label">Quadro (núcleo)</span>
                                    {activeBoards.length === 0 ? (
                                        <p className="nf-triage-create-hint">
                                            Nenhum quadro ativo cadastrado na organização.
                                        </p>
                                    ) : activeBoards.length <= 8 ? (
                                        <div className="nf-triage-choice-row" role="radiogroup" aria-label="Quadro do cliente">
                                            {activeBoards.map((board) => {
                                                const isSelected = newClientBoardId === board.id;
                                                return (
                                                    <button
                                                        key={board.id}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={isSelected}
                                                        onClick={() => setNewClientBoardId(board.id)}
                                                        className={`nf-triage-choice-pill ${
                                                            isSelected ? 'nf-triage-choice-pill--selected' : ''
                                                        }`}
                                                        disabled={creatingClient || assigning}
                                                    >
                                                        {board.color && (
                                                            <span
                                                                className="nf-triage-board-dot"
                                                                style={{ backgroundColor: board.color }}
                                                            />
                                                        )}
                                                        <span>{board.name}</span>
                                                        {isSelected && <span className="nf-icon nf-icon--xs">check</span>}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <SelectDropdown
                                            options={activeBoardOptions}
                                            value={newClientBoardId}
                                            onChange={setNewClientBoardId}
                                            placeholder="Selecione o quadro (núcleo)..."
                                            icon="view_kanban"
                                            className="nf-triage-client-select"
                                        />
                                    )}
                                </div>
                            )}

                            {newClientStatus === 'INACTIVE' && (
                                <p className="nf-triage-create-hint">
                                    {inactiveBoard
                                        ? `Será cadastrado como Inativo e associado ao quadro "${inactiveBoard.name}".`
                                        : 'Será cadastrado como Inativo.'}
                                </p>
                            )}

                            <div className="nf-triage-create-actions">
                                <button
                                    type="button"
                                    onClick={() => void handleQuickCreateAndAssign()}
                                    className="nf-btn nf-btn--primary nf-btn--sm"
                                    disabled={creatingClient || assigning || !canSubmitNewClient}
                                >
                                    <span className="nf-icon nf-icon--sm">check</span>
                                    {creatingClient || assigning ? 'Salvando...' : 'Criar e Vincular'}
                                </button>
                                <button
                                    type="button"
                                    onClick={resetCreateClientForm}
                                    className="nf-btn nf-btn--ghost nf-btn--sm"
                                    disabled={creatingClient || assigning}
                                >
                                    Cancelar
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Alphabetical Vault Groups */}
            {groups.length === 0 ? (
                <div className="nf-empty-state">
                    <div className="nf-empty-state__icon">
                        <span className="nf-icon nf-icon--xl">inventory_2</span>
                    </div>
                    <h3 className="nf-empty-state__title">
                        {credentials.length === 0 ? 'Triagem vazia' : 'Nenhuma credencial encontrada'}
                    </h3>
                    <p className="nf-empty-state__desc">
                        {credentials.length === 0
                            ? 'Importe um arquivo JSON do Passwork para organizar e vincular os acessos aos clientes.'
                            : 'Tente ajustar o termo de busca.'}
                    </p>
                    {credentials.length === 0 && (
                        <button type="button" onClick={onOpenImport} className="nf-btn nf-btn--primary nf-btn--sm">
                            <span className="nf-icon nf-icon--sm">upload_file</span>
                            Importar do Passwork (.json)
                        </button>
                    )}
                </div>
            ) : (
                <div className="nf-triage-groups">
                    {groups.map((group) => {
                        const selectedInGroup = group.items.filter((i) => validSelectedIds.has(i.id)).length;
                        const allSelected = selectedInGroup === group.items.length && group.items.length > 0;
                        const someSelected = selectedInGroup > 0 && !allSelected;

                        return (
                            <div key={group.vaultName} className="nf-triage-group">
                                <div className="nf-triage-group__header">
                                    <label
                                        className="nf-triage-group__title-wrap"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <span className="nf-checkbox-wrap">
                                            <input
                                                type="checkbox"
                                                className="nf-checkbox-input"
                                                checked={allSelected}
                                                ref={(el) => {
                                                    if (el) el.indeterminate = someSelected;
                                                }}
                                                onChange={() => toggleGroup(group.items)}
                                            />
                                            <span className="material-symbols-outlined nf-checkbox-check">check</span>
                                        </span>
                                        <span className="nf-icon nf-icon--sm nf-triage-group__folder">folder</span>
                                        <span className="nf-triage-group__name">{group.vaultName}</span>
                                        <span className="nf-badge nf-badge--neutral">{group.items.length}</span>
                                    </label>

                                    <button
                                        type="button"
                                        onClick={() => toggleGroup(group.items)}
                                        className="nf-btn nf-btn--ghost nf-btn--sm"
                                    >
                                        {allSelected ? 'Desmarcar grupo' : 'Selecionar grupo'}
                                    </button>
                                </div>

                                <div className="nf-triage-group__items">
                                    {group.items.map((cred) => {
                                        const isChecked = validSelectedIds.has(cred.id);
                                        const isActive = selectedCredentialId === cred.id;

                                        return (
                                            <div
                                                key={cred.id}
                                                onClick={() => onSelectCredential(cred)}
                                                className={`nf-triage-item ${isActive ? 'nf-triage-item--active' : ''} ${
                                                    isChecked ? 'nf-triage-item--checked' : ''
                                                }`}
                                            >
                                                <label
                                                    className="nf-checkbox-wrap"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        className="nf-checkbox-input"
                                                        checked={isChecked}
                                                        onChange={() => toggleOne(cred.id)}
                                                    />
                                                    <span className="material-symbols-outlined nf-checkbox-check">check</span>
                                                </label>

                                                <div className="nf-triage-item__info">
                                                    <span className="nf-triage-item__name">{cred.service_name}</span>
                                                    {cred.username && (
                                                        <span className="nf-triage-item__user">{cred.username}</span>
                                                    )}
                                                </div>

                                                <div className="nf-triage-item__meta">
                                                    {cred.has_password && (
                                                        <span
                                                            className="nf-icon nf-icon--xs nf-triage-item__lock"
                                                            title="Senha criptografada (AES-256)"
                                                        >
                                                            lock
                                                        </span>
                                                    )}
                                                    <span className="nf-icon nf-icon--sm nf-triage-item__chevron">
                                                        chevron_right
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
