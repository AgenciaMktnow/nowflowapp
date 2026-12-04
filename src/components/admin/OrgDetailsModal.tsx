import { useEffect, useState } from 'react';
import { adminService } from '../../services/admin.service';
import { toast } from 'sonner';
import ModernDropdown from '../ModernDropdown';
import { QuotaProgressBar } from './QuotaProgressBar';

interface OrgDetailsModalProps {
    orgId: string | null;
    onClose: () => void;
}

export default function OrgDetailsModal({ orgId, onClose }: OrgDetailsModalProps) {
    const [details, setDetails] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'overview' | 'logs'>('overview');
    const [isSaving, setIsSaving] = useState(false);

    // Edit States
    const [editPlan, setEditPlan] = useState('');
    const [editStatus, setEditStatus] = useState('');
    const [editMaxUsers, setEditMaxUsers] = useState(0);
    const [editMaxBoards, setEditMaxBoards] = useState(0);

    // Danger Zone States
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [deleteConfirmStage, setDeleteConfirmStage] = useState(1);
    const [deleteInput, setDeleteInput] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        if (orgId) {
            loadDetails();
        }
    }, [orgId]);

    const loadDetails = async () => {
        if (!orgId) return;
        setLoading(true);
        const { data, error } = await adminService.getOrgDetails(orgId);
        if (error) toast.error('Erro ao carregar raio-x');
        else if (data) {
            setDetails(data);
            setEditPlan(data.plan_type);
            setEditStatus(data.status);
            setEditMaxUsers(data.max_users || 0);
            setEditMaxBoards(data.max_boards || 0);
        }
        setLoading(false);
    };

    const handleUpdatePlan = async () => {
        if (!orgId) return;
        setIsSaving(true);
        const { error } = await adminService.updateOrgPlan(
            orgId,
            editPlan,
            editStatus,
            editMaxUsers,
            editMaxBoards
        );

        if (error) {
            toast.error('Erro ao atualizar plano: ' + error.message);
        } else {
            toast.success('Plano e quotas atualizados com sucesso!');
            loadDetails();
        }
        setIsSaving(false);
    };

    const handleDeleteOrganization = async () => {
        if (!orgId || !details) return;

        setIsDeleting(true);
        const toastId = toast.loading('Iniciando limpeza profunda (Storage + DB)...');

        try {
            const { data, error, fileCount } = await adminService.deleteOrganizationWithStorageCleanup(orgId);

            if (error) {
                toast.error(`Falha na exclusão: ${error.message}`, { id: toastId });
            } else {
                toast.success(
                    `Organização excluída! ${fileCount} arquivos removidos e ${data.total_records} registros deletados.`,
                    { id: toastId, duration: 8000 }
                );
                setIsDeleteDialogOpen(false);
                onClose(); // Close the details modal
            }
        } catch (err: any) {
            toast.error('Erro inesperado: ' + err.message, { id: toastId });
        } finally {
            setIsDeleting(false);
        }
    };

    if (!orgId) return null;

    return (
        <>
            <div className="nf-org-modal-overlay">
                <div className="nf-org-modal">

                    {/* Header Section */}
                    <div className="nf-org-modal-shell-header">
                        <div className="nf-org-modal-title-row">
                            <div>
                                <h2 className="nf-org-modal-title">
                                    <span className="material-symbols-outlined">monitoring</span>
                                    Raio-X da Organização
                                </h2>
                                <div className="nf-org-modal-id-row">
                                    <span>ID: {orgId}</span>
                                </div>
                            </div>
                            <button
                                onClick={onClose}
                                className="nf-org-modal-close"
                            >
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>

                        {/* Styled Tabs (Underline Style) */}
                        <div className="nf-org-modal-tabs">
                            <button
                                onClick={() => setActiveTab('overview')}
                                className={`nf-org-modal-tab ${activeTab === 'overview' ? 'nf-org-modal-tab--active' : ''}`}
                            >
                                Visão Geral
                            </button>
                            <button
                                onClick={() => setActiveTab('logs')}
                                className={`nf-org-modal-tab ${activeTab === 'logs' ? 'nf-org-modal-tab--active' : ''}`}
                            >
                                Log de Auditoria
                            </button>
                        </div>
                    </div>

                    {/* Content Area */}
                    <div className="nf-org-modal-content">
                        {loading ? (
                            <div className="nf-org-modal-loading">
                                <div className="nf-org-spinner"></div>
                                <span>Carregando Dados...</span>
                            </div>
                        ) : details ? (
                            <div className="nf-org-modal-stack">

                                {activeTab === 'overview' && (
                                    <div className="nf-org-modal-stack nf-org-modal-animate">

                                        {/* IDENTITY & METRICS SUMMARY */}
                                        <div className="nf-org-overview-card nf-org-summary-card">
                                            {/* Decorative gradient */}
                                            <div className="nf-org-card-decoration"></div>

                                            <div className="nf-org-summary-grid">

                                                {/* Owner */}
                                                <div className="nf-org-summary-field">
                                                    <span className="nf-org-summary-label">Dono (Admin)</span>
                                                    <div className="nf-org-owner">
                                                        <div className="nf-org-owner-avatar">
                                                            {details.owner_email ? details.owner_email[0].toUpperCase() : '?'}
                                                        </div>
                                                        <span className="nf-org-owner-email" title={details.owner_email}>
                                                            {details.owner_email?.split('@')[0]}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Plan */}
                                                <div className="nf-org-summary-field">
                                                    <span className="nf-org-summary-label">Plano Atual</span>
                                                    <div>
                                                        <span className={`nf-org-plan-badge ${details.plan_type === 'ENTERPRISE' ? 'nf-org-plan-badge--enterprise' : details.plan_type === 'PRO' ? 'nf-org-plan-badge--pro' : 'nf-org-plan-badge--free'}`}>
                                                            {details.plan_type}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Status */}
                                                <div className="nf-org-summary-field">
                                                    <span className="nf-org-summary-label">Status</span>
                                                    <div className="nf-org-status">
                                                        <span className={`nf-org-status-dot ${details.status === 'active' ? 'nf-org-status-dot--active' : details.status === 'trialing' ? 'nf-org-status-dot--trial' : 'nf-org-status-dot--inactive'}`}></span>
                                                        <span>{details.status}</span>
                                                    </div>
                                                </div>

                                                {/* Users */}
                                                <div className="nf-org-summary-field">
                                                    <span className="nf-org-summary-label">Total Usuários</span>
                                                    <div className="nf-org-summary-number-stack">
                                                        <span className="nf-org-summary-number">{details.total_users || 0}</span>
                                                        <QuotaProgressBar current={details.total_users} max={details.max_users} compact showText={false} />
                                                        <span className="nf-org-summary-detail">{details.total_users} de {details.max_users || 'Inf'}</span>
                                                    </div>
                                                </div>

                                                {/* Boards */}
                                                <div className="nf-org-summary-field">
                                                    <span className="nf-org-summary-label">Quadros</span>
                                                    <div className="nf-org-summary-number-stack">
                                                        <span className="nf-org-summary-number">{details.board_count || 0}</span>
                                                        <QuotaProgressBar current={details.board_count} max={details.max_boards} compact showText={false} />
                                                        <span className="nf-org-summary-detail">{details.board_count} de {details.max_boards || 'Inf'}</span>
                                                    </div>
                                                </div>

                                                {/* Tasks */}
                                                <div className="nf-org-summary-field">
                                                    <span className="nf-org-summary-label">Total Tarefas</span>
                                                    <span className="nf-org-summary-number">{details.task_count || 0}</span>
                                                </div>

                                            </div>
                                        </div>

                                        {/* Financial & Health Strip */}
                                        <div className="nf-org-financial-strip">
                                            <div className="nf-org-financial-amount">
                                                <div className="nf-org-financial-icon">
                                                    <span className="material-symbols-outlined">payments</span>
                                                </div>
                                                <div>
                                                    <div className="nf-org-financial-label">Health Financeiro</div>
                                                    <div className="nf-org-financial-value-row">
                                                        <span className="nf-org-financial-value">
                                                            R$ {details.plan_value}
                                                        </span>
                                                        <span className="nf-org-summary-label">/mês</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="nf-org-financial-divider"></div>

                                            {/* Plan Health Summary */}
                                            <div className="nf-org-plan-health">
                                                <div className="nf-org-plan-health-content">
                                                    <span className="nf-org-summary-label">Saúde do Plano</span>
                                                    {(() => {
                                                        const uP = details.max_users ? (details.total_users / details.max_users) : 0;
                                                        const bP = details.max_boards ? (details.board_count / details.max_boards) : 0;
                                                        const maxP = Math.max(uP, bP) * 100;
                                                        let capacityLevel = 'good';
                                                        let msg = 'Uso Saudável';
                                                        if (maxP >= 100) { capacityLevel = 'danger'; msg = 'Plano Esgotado'; }
                                                        else if (maxP >= 80) { capacityLevel = 'warning'; msg = 'Risco de Gargalo'; }

                                                        return (
                                                            <div className="nf-org-plan-health-value">
                                                                <span className={`nf-org-capacity-value nf-org-capacity-value--${capacityLevel}`}>{Math.round(maxP)}% de Capacidade</span>
                                                                <span className="nf-org-capacity-label">{msg}</span>
                                                            </div>
                                                        );
                                                    })()}
                                                    <button
                                                        onClick={() => {
                                                            const p = details.plan_type === 'FREE' ? 'PRO' : 'ENTERPRISE';
                                                            const txt = `Olá! Notamos que sua organização atingiu ${Math.round(Math.max((details.total_users / details.max_users || 0), (details.board_count / details.max_boards || 0)) * 100)}% da capacidade do plano atual. Recomendamos o upgrade para o plano ${p} para evitar interrupções.`;
                                                            navigator.clipboard.writeText(txt);
                                                            toast.success('Proposta copiada para área de transferência!');
                                                        }}
                                                        className="nf-org-upgrade-proposal"
                                                    >
                                                        Gerar Proposta de Upgrade
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="nf-org-financial-divider"></div>

                                            <div className="nf-org-margin-wrap">
                                                <div className="nf-org-margin-copy">
                                                    <div className="nf-org-summary-label">Margem de Lucro</div>
                                                    <div className={`nf-org-margin-value ${details.profit_margin >= 0 ? 'nf-org-margin-value--positive' : 'nf-org-margin-value--negative'}`}>
                                                        {details.profit_margin >= 0 ? '+' : ''} R$ {details.profit_margin}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* ADMIN MANAGEMENT SECTION */}
                                        <div className="nf-org-management-card">
                                            <h3 className="nf-org-management-title">
                                                <span className="material-symbols-outlined">admin_panel_settings</span>
                                                Gestão de Assinatura (Super-Admin)
                                            </h3>

                                            <div className="nf-org-management-grid">
                                                {/* Plan Type */}
                                                <div className="nf-org-management-field">
                                                    <label>Plano</label>
                                                    <ModernDropdown
                                                        options={[
                                                            { id: 'FREE', name: 'FREE' },
                                                            { id: 'STARTER', name: 'STARTER' },
                                                            { id: 'PRO', name: 'PRO' },
                                                            { id: 'ENTERPRISE', name: 'ENTERPRISE' }
                                                        ]}
                                                        value={editPlan}
                                                        onChange={(p: string) => {
                                                            setEditPlan(p);
                                                            // Auto-update quotas based on standard plan defaults
                                                            if (p === 'ENTERPRISE') { setEditMaxUsers(999999); setEditMaxBoards(999999); }
                                                            else if (p === 'PRO') { setEditMaxUsers(100); setEditMaxBoards(50); }
                                                            else if (p === 'STARTER') { setEditMaxUsers(10); setEditMaxBoards(10); }
                                                            else { setEditMaxUsers(5); setEditMaxBoards(3); }
                                                        }}
                                                        className="nf-org-dropdown"
                                                    />
                                                </div>

                                                {/* Status */}
                                                <div className="nf-org-management-field">
                                                    <label>Status</label>
                                                    <ModernDropdown
                                                        options={[
                                                            { id: 'active', name: 'Ativo' },
                                                            { id: 'trialing', name: 'Trial' },
                                                            { id: 'suspended', name: 'Suspenso' }
                                                        ]}
                                                        value={editStatus}
                                                        onChange={(s: string) => setEditStatus(s)}
                                                        className="nf-org-dropdown"
                                                    />
                                                </div>

                                                {/* Max Users */}
                                                <div className="nf-org-management-field">
                                                    <label>Máx. Usuários</label>
                                                    <input
                                                        type="number"
                                                        value={editMaxUsers}
                                                        onChange={(e) => setEditMaxUsers(parseInt(e.target.value))}
                                                        className="nf-org-management-input"
                                                    />
                                                </div>

                                                <div className="nf-org-management-field">
                                                    <label>Máx. Quadros</label>
                                                    <input
                                                        type="number"
                                                        value={editMaxBoards}
                                                        onChange={(e) => setEditMaxBoards(parseInt(e.target.value))}
                                                        className="nf-org-management-input"
                                                    />
                                                </div>

                                                {/* Save Button */}
                                                <div className="nf-org-save-wrap">
                                                    <button
                                                        onClick={handleUpdatePlan}
                                                        disabled={isSaving}
                                                        className={`nf-org-save-button ${isSaving ? 'nf-org-save-button--saving' : ''}`}
                                                    >
                                                        {isSaving ? (
                                                            <div className="nf-org-spinner nf-org-spinner--small"></div>
                                                        ) : (
                                                            <span className="material-symbols-outlined">save</span>
                                                        )}
                                                        Salvar
                                                    </button>
                                                </div>
                                            </div>
                                            <p className="nf-org-management-help">
                                                <span className="material-symbols-outlined">info</span>
                                                Alterar o plano recalcula automaticamente as quotas padrão, a menos que você insira valores específicos acima.
                                            </p>
                                        </div>

                                        {/* High Density Cards */}
                                        <div className="nf-org-metric-grid">

                                            {/* DATABASE CARD (Blue) */}
                                            <div className="nf-org-metric-card nf-org-metric-card--database">
                                                <div className="nf-org-metric-header">
                                                    <div>
                                                        <div className="nf-org-metric-label">Database</div>
                                                        <h3>Consumo de Linhas</h3>
                                                    </div>
                                                    <span className="material-symbols-outlined">database</span>
                                                </div>
                                                <div className="nf-org-metric-value-row">
                                                    <span className="nf-org-metric-value">{details.db_rows?.toLocaleString()}</span>
                                                    <span>linhas</span>
                                                </div>
                                                <div className="nf-org-metric-details">
                                                    <div>
                                                        <span>Tarefas</span>
                                                        <span>{details.task_count?.toLocaleString()}</span>
                                                    </div>
                                                    <div>
                                                        <span>Comentários</span>
                                                        <span>{details.comment_count?.toLocaleString()}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* STORAGE CARD (Orange) */}
                                            <div className="nf-org-metric-card nf-org-metric-card--storage">
                                                <div className="nf-org-metric-header">
                                                    <div>
                                                        <div className="nf-org-metric-label">Storage</div>
                                                        <h3>Armazenamento (S3)</h3>
                                                    </div>
                                                    <span className="material-symbols-outlined">cloud_upload</span>
                                                </div>
                                                <div className="nf-org-metric-value-row">
                                                    <span className="nf-org-metric-value">{details.storage_mb}</span>
                                                    <span>MB utilizados</span>
                                                </div>
                                                <div className="nf-org-metric-details nf-org-storage-details">
                                                    <QuotaProgressBar current={details.storage_mb} max={details.max_storage_mb || 2048} label="MB" showText={false} />
                                                    <div className="nf-org-storage-forecast">
                                                        <span>Custo R$ 0.20/GB</span>
                                                        {(() => {
                                                            const limit = details.max_storage_mb || 2048;
                                                            const daysActive = Math.max(1, (new Date().getTime() - new Date(details.created_at).getTime()) / (1000 * 3600 * 24));
                                                            const dailyGrowth = details.storage_mb / daysActive;
                                                            const daysLeft = (limit - details.storage_mb) / (dailyGrowth || 1);

                                                            if (details.storage_mb > limit) return <span className="nf-org-forecast--danger">Limite Excedido!</span>;
                                                            if (daysLeft < 30) return <span className="nf-org-forecast--warning">Esgota em {Math.ceil(daysLeft)} dias</span>;
                                                            return <span className="nf-org-forecast--success">Crescimento Saudável</span>;
                                                        })()}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* ENGAGEMENT CARD (Purple) */}
                                            <div className="nf-org-metric-card nf-org-metric-card--engagement">
                                                <div className="nf-org-metric-header">
                                                    <div>
                                                        <div className="nf-org-metric-label">Engajamento</div>
                                                        <h3>Usuários Ativos (MAU)</h3>
                                                    </div>
                                                    <span className="material-symbols-outlined">group</span>
                                                </div>
                                                <div className="nf-org-metric-value-row">
                                                    <span className="nf-org-metric-value">{details.active_users_30d}</span>
                                                    <span>usuários (30d)</span>
                                                </div>
                                                <div className="nf-org-metric-details">
                                                    <div className="nf-org-live-status">
                                                        <span></span>
                                                        <span>Monitoramento em tempo real</span>
                                                    </div>
                                                </div>
                                            </div>

                                        </div>

                                        {/* DANGER ZONE */}
                                        <div className="nf-org-danger-zone">
                                            <div className="nf-org-danger-zone-content">
                                                <div>
                                                    <h3>
                                                        <span className="material-symbols-outlined">dangerous</span>
                                                        Zona de Extinção
                                                    </h3>
                                                    <p>
                                                        Esta operação apaga todos os arquivos, membros, projetos, tarefas e a própria organização permanentemente. Não há "desfazer".
                                                    </p>
                                                </div>
                                                <button
                                                    onClick={() => {
                                                        setIsDeleteDialogOpen(true);
                                                        setDeleteConfirmStage(1);
                                                        setDeleteInput('');
                                                    }}
                                                    className="nf-org-delete-button"
                                                >
                                                    <span className="material-symbols-outlined">delete_forever</span>
                                                    Encerrar Organização
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {activeTab === 'logs' && (
                                    <div className="nf-org-modal-animate">
                                        <div className="nf-org-logs-card">
                                            <div className="nf-org-logs-header">
                                                <h3>Últimas 50 Atividades</h3>
                                            </div>
                                            <table className="nf-org-logs-table">
                                                <thead>
                                                    <tr className="nf-org-logs-heading">
                                                        <th>Ação</th><th>Usuário</th><th>Detalhe</th><th className="nf-org-logs-date">Data</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {details.recent_logs?.map((log: any, i: number) => (
                                                        <tr key={i} className="nf-org-logs-row">
                                                            <td>
                                                                <span className="nf-org-log-action">
                                                                    {log.action_type}
                                                                </span>
                                                            </td>
                                                            <td>
                                                                <div className="nf-org-log-user">{log.user_email?.split('@')[0]}</div>
                                                                <div className="nf-org-log-email">{log.user_email}</div>
                                                            </td>
                                                            <td className="nf-org-log-details">
                                                                {log.task_title || log.details || '-'}
                                                            </td>
                                                            <td className="nf-org-logs-date">
                                                                {new Date(log.created_at).toLocaleString('pt-BR')}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                    {(!details.recent_logs || details.recent_logs.length === 0) && (
                                                        <tr>
                                                            <td colSpan={4} className="nf-org-logs-empty">
                                                                <span className="material-symbols-outlined">history_toggle_off</span>
                                                                <p>Nenhuma atividade recente registrada.</p>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                            </div>
                        ) : (
                            <div className="nf-org-modal-error">
                                <span className="material-symbols-outlined">error_outline</span>
                                <span>Não foi possível carregar os dados. Tente novamente.</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* DELETE CONFIRMATION MODAL */}
            {
                isDeleteDialogOpen && (
                    <div className="nf-org-delete-overlay">
                        <div className="nf-org-delete-dialog">

                            {deleteConfirmStage === 1 ? (
                                <div className="nf-org-delete-warning">
                                    <div className="nf-org-delete-warning-icon">
                                        <span className="material-symbols-outlined">warning</span>
                                    </div>
                                    <h3>Atenção Crítica!</h3>
                                    <p>
                                        Você está prestes a apagar **{(details?.org_name || 'Agência').toUpperCase()}**. <br />
                                        Isso removerá **{details?.db_rows || '?'}** registros do banco e todos os arquivos do storage.
                                    </p>
                                    <div className="nf-org-delete-stage-actions">
                                        <button
                                            onClick={() => setDeleteConfirmStage(2)}
                                            className="nf-org-delete-confirm-button"
                                        >
                                            Eu entendo, continuar
                                        </button>
                                        <button
                                            onClick={() => setIsDeleteDialogOpen(false)}
                                            className="nf-org-delete-cancel-button"
                                        >
                                            Cancelar
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    <h3 className="nf-org-delete-final-title">Confirmação Final</h3>
                                    <div className="nf-org-delete-instructions">
                                        <p>
                                            Para confirmar, digite exatamente:
                                        </p>
                                        <div className="nf-org-delete-name-copy">
                                            <code>
                                                {details?.org_name}
                                            </code>
                                            <button
                                                onClick={() => {
                                                    setDeleteInput(details?.org_name || '');
                                                    toast.success('Nome copiado!');
                                                }}
                                                className="nf-org-delete-copy-button"
                                                title="Copiar Nome"
                                            >
                                                <span className="material-symbols-outlined">content_copy</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="nf-org-delete-input-wrap">
                                        <input
                                            type="text"
                                            value={deleteInput}
                                            onChange={(e) => setDeleteInput(e.target.value)}
                                            placeholder="Digite o nome da empresa..."
                                            className={`nf-org-delete-input ${deleteInput.trim().toLowerCase() === (details?.org_name || '').trim().toLowerCase() ? 'nf-org-delete-input--valid' : ''}`}
                                            autoFocus
                                        />
                                        <div className="nf-org-delete-input-status">
                                            {deleteInput.trim().toLowerCase() === (details?.org_name || '').trim().toLowerCase() ? (
                                                <span className="material-symbols-outlined nf-org-delete-input-status--valid">check_circle</span>
                                            ) : (
                                                deleteInput && <span className="material-symbols-outlined nf-org-delete-input-status--invalid">cancel</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="nf-org-delete-final-actions">
                                        <button
                                            onClick={handleDeleteOrganization}
                                            disabled={deleteInput.trim().toLowerCase() !== (details?.org_name || '').trim().toLowerCase() || isDeleting || !deleteInput.trim()}
                                            className={`nf-org-delete-final-confirm ${(deleteInput.trim().toLowerCase() !== (details?.org_name || '').trim().toLowerCase() || isDeleting || !deleteInput.trim()) ? 'nf-org-delete-final-confirm--disabled' : ''}`}
                                        >
                                            {isDeleting ? (
                                                <div className="nf-org-spinner nf-org-spinner--small nf-org-spinner--white"></div>
                                            ) : (
                                                <>
                                                    <span className="material-symbols-outlined">verified_user</span>
                                                    PERMITIR EXCLUSÃO
                                                </>
                                            )}
                                        </button>
                                        <button
                                            disabled={isDeleting}
                                            onClick={() => setIsDeleteDialogOpen(false)}
                                            className="nf-org-delete-final-cancel"
                                        >
                                            Cancelar
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )
            }
        </>
    );
}
