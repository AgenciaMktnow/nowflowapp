import { useState, useEffect } from 'react';
import { adminService, type SaasMetric, type SystemStats } from '../../services/admin.service';
import OrgDetailsModal from '../../components/admin/OrgDetailsModal';
import { QuotaProgressBar } from '../../components/admin/QuotaProgressBar';
import CostTooltip from '../../components/admin/CostTooltip';
import Header from '../../components/layout/Header/Header';
import { toast } from 'sonner';
import RevenueGrowthChart from '../../components/admin/RevenueGrowthChart';
import UserGrowthChart from '../../components/admin/UserGrowthChart';
import FeatureUsageChart from '../../components/admin/FeatureUsageChart';
import BroadcastModal from '../../components/admin/BroadcastModal';

export default function SaasDashboard() {
    const [metrics, setMetrics] = useState<SaasMetric[]>([]);
    const [systemStats, setSystemStats] = useState<SystemStats | null>(null);
    const [growthData, setGrowthData] = useState<any[]>([]);
    const [featureUsage, setFeatureUsage] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('');
    const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'infrastructure' | 'financial'>('infrastructure');
    const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);

    useEffect(() => {
        loadMetrics();
    }, []);

    const loadMetrics = async () => {
        setLoading(true);
        const [metricsRes, statsRes, growthRes, featureRes] = await Promise.all([
            adminService.getSaasMetrics(),
            adminService.getSystemStats(),
            adminService.getGrowthTrends(),
            adminService.getFeatureUsage()
        ]);

        if (metricsRes.error) {
            toast.error('Acesso Negado ou Erro ao carregar dados.');
        } else if (metricsRes.data) {
            setMetrics(metricsRes.data);
        }

        if (statsRes.data) {
            setSystemStats(statsRes.data);
        } else {
            // Mock data if fetch fails (fallback/dev mode)
            // or simply keep null
            console.log("Stats fetch unavailable or null");
        }

        if (growthRes && growthRes.data) {
            setGrowthData(growthRes.data);
        }

        if (featureRes && featureRes.data) {
            setFeatureUsage(featureRes.data);
        }

        setLoading(false);
    };

    const handlePlanChange = async (e: React.MouseEvent, orgId: string, newPlan: string, currentStatus: string) => {
        e.stopPropagation();
        const { error } = await adminService.updateOrgPlan(orgId, newPlan, currentStatus);
        if (error) toast.error('Erro ao atualizar plano');
        else {
            toast.success(`Plano atualizado para ${newPlan}`);
            loadMetrics(); // Reload to confirm
        }
    };

    // Derived KPIs
    const totalOrgs = metrics.length;
    const totalUsers = metrics.reduce((acc, curr) => acc + curr.user_count, 0);
    const activeOrgs = metrics.filter(m => m.status === 'active' || m.status === 'trialing').length;

    const filteredMetrics = metrics.filter(m =>
        m.org_name.toLowerCase().includes(filter.toLowerCase()) ||
        m.owner_email.toLowerCase().includes(filter.toLowerCase())
    );

    if (loading) return <div className="nf-saas-loading">Carregando Admin Console...</div>;

    return (
        <div className="nf-saas-page">
            {/* Standard Header */}
            <Header
                title="SaaS Console"
                rightElement={
                    <div className="nf-saas-header-actions">
                        <button
                            onClick={() => setIsBroadcastModalOpen(true)}
                            className="nf-saas-broadcast-button"
                            title="Enviar Broadcast Geral"
                        >
                            <span className="material-symbols-outlined">campaign</span>
                            <span>Broadcast</span>
                        </button>
                        <div className="nf-saas-arr-chip">
                            <span>Total ARR</span>
                            <span>R$ --</span>
                        </div>
                    </div>
                }
            />

            <BroadcastModal
                isOpen={isBroadcastModalOpen}
                onClose={() => setIsBroadcastModalOpen(false)}
            />

            <div className="nf-saas-content">
                {/* Tab Navigation */}
                <div className="nf-saas-tabs">
                    <button
                        onClick={() => setActiveTab('infrastructure')}
                        className={`nf-saas-tab ${activeTab === 'infrastructure' ? 'nf-saas-tab--active' : ''}`}
                    >
                        Infraestrutura
                        {activeTab === 'infrastructure' && (
                            <div className="nf-saas-tab-indicator"></div>
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('financial')}
                        className={`nf-saas-tab ${activeTab === 'financial' ? 'nf-saas-tab--active' : ''}`}
                    >
                        Financeiro
                        {activeTab === 'financial' && (
                            <div className="nf-saas-tab-indicator"></div>
                        )}
                    </button>
                </div>

                {/* Infrastructure Tab Content */}
                {activeTab === 'infrastructure' && (
                    <>
                        {/* Global Infrastructure Status - Energy Board */}
                        <div className="nf-saas-infrastructure-card">
                            <div className="nf-saas-decoration"></div>

                            <h2 className="nf-saas-section-title">
                                <span className="nf-saas-health-dot"></span>
                                Status Global da Infraestrutura
                            </h2>

                            <div className="nf-saas-infrastructure-grid">
                                {/* Database Health */}
                                <div className="nf-saas-resource">
                                    <div className="nf-saas-resource-heading">
                                        <div className="nf-saas-resource-name">
                                            <span className="material-symbols-outlined nf-saas-icon--blue">database</span>
                                            <div>
                                                <div className="nf-saas-resource-label">Database Size</div>
                                                <div className="nf-saas-resource-value">
                                                    {systemStats ? (systemStats.db_size_bytes / 1024 / 1024).toFixed(1) : '--'} <span>MB</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="nf-saas-resource-limit">
                                            <div>Limite Plano Free</div>
                                            <strong>500 MB</strong>
                                        </div>
                                    </div>
                                    <QuotaProgressBar
                                        current={systemStats ? (systemStats.db_size_bytes / 1024 / 1024) : 0}
                                        max={500}
                                        label="MB"
                                        showText={false}
                                    />
                                    <div className="nf-saas-resource-footnote">
                                        <span>
                                            <span className="material-symbols-outlined">info</span>
                                            Custo excedente: $0.125/GB
                                        </span>
                                        {systemStats && (systemStats.db_size_bytes / 1024 / 1024) > 500 ? (
                                            <span className="nf-saas-quota-status nf-saas-quota-status--danger">
                                                <span className="material-symbols-outlined">priority_high</span> Upgrade Requerido
                                            </span>
                                        ) : (
                                            <span className="nf-saas-quota-status nf-saas-quota-status--success">
                                                <span className="material-symbols-outlined">check_circle</span> Dentro da Cota
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Storage Health */}
                                <div className="nf-saas-resource">
                                    <div className="nf-saas-resource-heading">
                                        <div className="nf-saas-resource-name">
                                            <span className="material-symbols-outlined nf-saas-icon--orange">cloud_upload</span>
                                            <div>
                                                <div className="nf-saas-resource-label">Storage Size</div>
                                                <div className="nf-saas-resource-value">
                                                    {systemStats ? (systemStats.storage_size_bytes / 1024 / 1024).toFixed(1) : '--'} <span>MB</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="nf-saas-resource-limit">
                                            <div>Limite Plano Free</div>
                                            <strong>1024 MB</strong>
                                        </div>
                                    </div>
                                    <QuotaProgressBar
                                        current={systemStats ? (systemStats.storage_size_bytes / 1024 / 1024) : 0}
                                        max={1024}
                                        label="MB"
                                        showText={false}
                                    />
                                    <div className="nf-saas-resource-footnote">
                                        <span>
                                            <span className="material-symbols-outlined">info</span>
                                            Custo excedente: $0.021/GB
                                        </span>
                                        {systemStats && (systemStats.storage_size_bytes / 1024 / 1024) > 1024 ? (
                                            <span className="nf-saas-quota-status nf-saas-quota-status--danger">
                                                <span className="material-symbols-outlined">priority_high</span> Upgrade Requerido
                                            </span>
                                        ) : (
                                            <span className="nf-saas-quota-status nf-saas-quota-status--success">
                                                <span className="material-symbols-outlined">check_circle</span> Dentro da Cota
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* KPIs Grid */}
                        <div className="nf-saas-kpi-grid">
                            <div className="nf-saas-kpi-card">
                                <div className="nf-saas-kpi-label">Total Organizações</div>
                                <div className="nf-saas-kpi-value">{totalOrgs}</div>
                            </div>
                            <div className="nf-saas-kpi-card">
                                <div className="nf-saas-kpi-label">Empresas Ativas</div>
                                <div className="nf-saas-kpi-value nf-saas-kpi-value--accent">{activeOrgs}</div>
                            </div>
                            <div className="nf-saas-kpi-card">
                                <div className="nf-saas-kpi-label">Total Usuários</div>
                                <div className="nf-saas-kpi-value nf-saas-kpi-value--blue">{totalUsers}</div>
                            </div>
                            <div className="nf-saas-kpi-card">
                                <div className="nf-saas-kpi-label">Saúde Storage</div>
                                <div className="nf-saas-kpi-value nf-saas-kpi-value--muted">Safe</div>
                            </div>
                        </div>

                        {/* Header Actions & Filter */}
                        <div className="nf-saas-filter-row">
                            <div className="nf-saas-search-wrap">
                                <span className="material-symbols-outlined">search</span>
                                <input
                                    type="text"
                                    placeholder="Buscar empresa ou email..."
                                    className="nf-saas-search-input"
                                    value={filter}
                                    onChange={e => setFilter(e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Data Grid */}
                        <div className="nf-saas-table-card">
                            <div className="nf-saas-table-scroll">
                                <table className="nf-saas-table">
                                    <thead>
                                        <tr className="nf-saas-table-heading">
                                            <th>Empresa</th>
                                            <th>Dono (Admin)</th>
                                            <th className="nf-saas-cell--center">Cadastro</th>
                                            <th className="nf-saas-cell--center">Plano</th>
                                            <th className="nf-saas-cell--center">Status</th>
                                            <th className="nf-saas-cell--center">Uso</th>
                                            <th className="nf-saas-cell--right">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredMetrics.map((org) => (
                                            <tr
                                                key={org.org_id}
                                                onClick={() => setSelectedOrgId(org.org_id)}
                                                className="nf-saas-table-row"
                                            >
                                                <td>
                                                    <div className="nf-saas-org-name">{org.org_name}</div>
                                                    <div className="nf-saas-org-id">{org.org_id.slice(0, 8)}...</div>
                                                </td>
                                                <td className="nf-saas-owner-email">{org.owner_email}</td>
                                                <td className="nf-saas-cell--center">
                                                    {new Date(org.created_at).toLocaleDateString()}
                                                </td>
                                                <td className="nf-saas-cell--center">
                                                    <span className={`nf-saas-plan-badge ${org.plan_type === 'ENTERPRISE' ? 'nf-saas-plan-badge--enterprise' : org.plan_type === 'PRO' ? 'nf-saas-plan-badge--pro' : 'nf-saas-plan-badge--free'}`}>
                                                        {org.plan_type}
                                                    </span>
                                                </td>
                                                <td className="nf-saas-cell--center">
                                                    <span className={`nf-saas-status-badge ${org.status === 'active' ? 'nf-saas-status-badge--active' : org.status === 'trialing' ? 'nf-saas-status-badge--trial' : 'nf-saas-status-badge--inactive'}`}>
                                                        <span className={`nf-saas-status-dot ${org.status === 'active' ? 'nf-saas-status-dot--success' : org.status === 'trialing' ? 'nf-saas-status-dot--info' : 'nf-saas-status-dot--danger'}`}></span>
                                                        {org.status}
                                                    </span>
                                                </td>
                                                <td className="nf-saas-cell--center nf-saas-cell--muted">
                                                    <div className="nf-saas-usage-cell">
                                                        <div className="nf-saas-quota-wrap">
                                                            <QuotaProgressBar current={org.user_count} max={org.max_users} label="users" compact showText={false} />
                                                        </div>
                                                        <span>{org.user_count} users</span>
                                                    </div>
                                                </td>
                                                <td className="nf-saas-cell--right">
                                                    <div className="nf-saas-row-actions" onClick={e => e.stopPropagation()}>
                                                        <button
                                                            onClick={() => {
                                                                if (confirm(`Acessar a conta de ${org.org_name}?`)) {
                                                                    localStorage.setItem('impersonate_org_id', org.org_id);
                                                                    window.location.href = '/dashboard';
                                                                }
                                                            }}
                                                            className="nf-saas-action-button nf-saas-action-button--primary"
                                                            title="Acessar Conta (Impersonate)"
                                                        >
                                                            <span className="material-symbols-outlined">visibility</span>
                                                        </button>

                                                        <button
                                                            onClick={(e) => handlePlanChange(e, org.org_id, 'ENTERPRISE', org.status)}
                                                            className="nf-saas-action-button nf-saas-action-button--promote"
                                                            title="Promover para Enterprise"
                                                        >
                                                            <span className="material-symbols-outlined">workspace_premium</span>
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>


                        <OrgDetailsModal
                            orgId={selectedOrgId}
                            onClose={() => setSelectedOrgId(null)}
                        />
                    </>
                )}

                {/* Financial Tab Content */}
                {activeTab === 'financial' && (
                    <>
                        {/* Summary Cards */}
                        <div className="nf-saas-financial-summary">
                            {/* MRR Total */}
                            <div className="nf-saas-financial-card">
                                <div className="nf-saas-financial-card-content">
                                    <div className="nf-saas-financial-icon nf-saas-financial-icon--green">
                                        <span className="material-symbols-outlined">payments</span>
                                    </div>
                                    <div>
                                        <div className="nf-saas-financial-label">MRR Total</div>
                                        <div className="nf-saas-financial-value">
                                            R$ {metrics.reduce((acc, org) => {
                                                if (org.status !== 'active') return acc;
                                                const price = org.plan_type === 'ENTERPRISE' ? 299 : org.plan_type === 'PRO' ? 99 : 0;
                                                return acc + price;
                                            }, 0).toFixed(2)}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Custo Operacional */}
                            <div className="nf-saas-financial-card">
                                <div className="nf-saas-financial-card-content">
                                    <div className="nf-saas-financial-icon nf-saas-financial-icon--orange">
                                        <span className="material-symbols-outlined">trending_down</span>
                                    </div>
                                    <div>
                                        <div className="nf-saas-financial-label">Custo Operacional</div>
                                        <div className="nf-saas-financial-value">
                                            R$ {metrics.reduce((acc, org) => {
                                                const storageCost = (org.storage_size_mb / 1024) * 0.50;
                                                const userCost = org.user_count * 0.50;
                                                return acc + storageCost + userCost;
                                            }, 0).toFixed(2)}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Margem Bruta */}
                            <div className="nf-saas-financial-card">
                                <div className="nf-saas-financial-card-content">
                                    <div className="nf-saas-financial-icon nf-saas-financial-icon--blue">
                                        <span className="material-symbols-outlined">analytics</span>
                                    </div>
                                    <div>
                                        <div className="nf-saas-financial-label">Margem Bruta</div>
                                        <div className="nf-saas-financial-value">
                                            {(() => {
                                                const revenue = metrics.reduce((acc, org) => {
                                                    if (org.status !== 'active') return acc;
                                                    const price = org.plan_type === 'ENTERPRISE' ? 299 : org.plan_type === 'PRO' ? 99 : 0;
                                                    return acc + price;
                                                }, 0);
                                                const cost = metrics.reduce((acc, org) => {
                                                    const storageCost = (org.storage_size_mb / 1024) * 0.50;
                                                    const userCost = org.user_count * 0.50;
                                                    return acc + storageCost + userCost;
                                                }, 0);
                                                const margin = revenue > 0 ? ((revenue - cost) / revenue * 100) : 0;
                                                return `${margin.toFixed(1)}%`;
                                            })()}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Churn Risk */}
                            <div className="nf-saas-financial-card nf-saas-financial-card--risk">
                                <div className="nf-saas-risk-decoration"></div>
                                <div className="nf-saas-financial-card-content">
                                    <div className="nf-saas-financial-icon nf-saas-financial-icon--danger">
                                        <span className="material-symbols-outlined">warning</span>
                                    </div>
                                    <div>
                                        <div className="nf-saas-financial-label">Risco de Churn</div>
                                        <div className="nf-saas-financial-value">
                                            {metrics.filter(m => {
                                                const health = Math.min(100, Math.max(0, (m.tasks_last_7d * 5) + (m.user_count > 0 ? 50 : 0)));
                                                return health < 30 && m.status === 'active';
                                            }).length} <span>Empresas</span>
                                        </div>
                                    </div>
                                </div>
                                <p className="nf-saas-risk-label">
                                    Atenção Necessária
                                </p>
                            </div>
                        </div>

                        {/* Charts Section */}
                        <div className="nf-saas-charts-grid">
                            <RevenueGrowthChart data={growthData} isLoading={loading} />
                            <UserGrowthChart data={growthData} isLoading={loading} />
                        </div>

                        {/* Feature Heatmap */}
                        <div className="nf-saas-feature-chart">
                            <FeatureUsageChart data={featureUsage} isLoading={loading} />
                        </div>

                        {/* Profitability Table */}
                        <div className="nf-saas-table-card">
                            <div className="nf-saas-table-scroll">
                                <table className="nf-saas-table">
                                    <thead>
                                        <tr className="nf-saas-table-heading">
                                            <th>Empresa</th>
                                            <th className="nf-saas-cell--center">Plano</th>
                                            <th className="nf-saas-cell--right">Receita</th>
                                            <th className="nf-saas-cell--center">Status Pgto</th>
                                            <th className="nf-saas-cell--right">Custo Infra</th>
                                            <th className="nf-saas-cell--right">Margem Líquida</th>
                                            <th className="nf-saas-cell--center">Saúde (Churn Risk)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredMetrics.map((org) => {
                                            const revenue = org.status === 'active' ? (org.plan_type === 'ENTERPRISE' ? 299 : org.plan_type === 'PRO' ? 99 : 0) : 0;
                                            const storageCost = (org.storage_size_mb / 1024) * 0.50;
                                            const userCost = org.user_count * 0.50;
                                            const totalCost = storageCost + userCost;

                                            // Margin Calc
                                            const margin = revenue > 0 ? ((revenue - totalCost) / revenue * 100) : 0;

                                            // Health Score Calculation
                                            // Mock active_users (random for demo if missing) or use a logic
                                            // Ideally backend should provide `active_users_30d` in metrics list. 
                                            // Since it's missing in `SaasMetric` type currently, we'll mock it or use tasks_last_7d as proxy
                                            const healthScore = Math.min(100, Math.max(0, (org.tasks_last_7d * 5) + (org.user_count > 0 ? 50 : 0)));

                                            // Logic: 5 pts per task last 7d, +50 base if has users. Cap at 100.
                                            // Simple proxy since we don't have detailed activity in the list view yet.

                                            return (
                                                <tr
                                                    key={org.org_id}
                                                    className="nf-saas-table-row"
                                                    onClick={() => setSelectedOrgId(org.org_id)}
                                                >
                                                    <td>
                                                        <div className="nf-saas-org-name">{org.org_name}</div>
                                                        <div className="nf-saas-org-meta">{org.user_count} users • {(org.storage_size_mb / 1024).toFixed(2)} GB</div>
                                                    </td>
                                                    <td className="nf-saas-cell--center">
                                                        <span className={`nf-saas-plan-badge ${org.plan_type === 'ENTERPRISE' ? 'nf-saas-plan-badge--enterprise' : org.plan_type === 'PRO' ? 'nf-saas-plan-badge--pro' : 'nf-saas-plan-badge--free'}`}>
                                                            {org.plan_type}
                                                        </span>
                                                    </td>
                                                    <td className="nf-saas-cell--right nf-saas-cell--value">R$ {revenue.toFixed(2)}</td>
                                                    <td className="nf-saas-cell--center">
                                                        <div className="nf-saas-payment-cell">
                                                            {/* Payment Status Badge */}
                                                            {(() => {
                                                                // Mock payment status logic (can be replaced with real data)
                                                                const isPaid = org.status === 'active' && Math.random() > 0.3;
                                                                const isPending = !isPaid && Math.random() > 0.5;

                                                                return (
                                                                    <>
                                                                        <span className={`nf-saas-payment-badge ${isPaid ? 'nf-saas-payment-badge--paid' : isPending ? 'nf-saas-payment-badge--pending' : 'nf-saas-payment-badge--overdue'}`}>
                                                                            <span className={`nf-saas-status-dot ${isPaid ? 'nf-saas-status-dot--success' : isPending ? 'nf-saas-status-dot--warning' : 'nf-saas-status-dot--danger'}`}></span>
                                                                            {isPaid ? 'Pago' : isPending ? 'Pendente' : 'Atrasado'}
                                                                        </span>
                                                                        {/* Payment Reminder Button */}
                                                                        {!isPaid && (
                                                                            <button
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    toast.info(`Lembrete de pagamento enviado para ${org.org_name}`);
                                                                                }}
                                                                                className="nf-saas-action-button nf-saas-action-button--primary"
                                                                                title="Enviar Lembrete de Pagamento"
                                                                            >
                                                                                <span className="material-symbols-outlined">send</span>
                                                                            </button>
                                                                        )}
                                                                    </>
                                                                );
                                                            })()}
                                                        </div>
                                                    </td>
                                                    <td className="nf-saas-cell--right nf-saas-cell--muted">
                                                        <CostTooltip
                                                            totalCost={totalCost}
                                                            userCount={org.user_count}
                                                            userCost={userCost}
                                                            storageMB={org.storage_size_mb}
                                                            storageCost={storageCost}
                                                        />
                                                    </td>
                                                    <td className="nf-saas-cell--right">
                                                        <span className={`nf-saas-margin-badge ${margin > 70 ? 'nf-saas-margin-badge--good' : margin < 30 ? 'nf-saas-margin-badge--low' : ''}`}>
                                                            {margin.toFixed(1)}%
                                                        </span>
                                                    </td>
                                                    <td className="nf-saas-cell--center">
                                                        <div className="nf-saas-health-cell">
                                                            {/* Health Bar */}
                                                            <div className="nf-saas-health-track">
                                                                <div
                                                                    className={`nf-saas-health-fill ${healthScore > 70 ? 'nf-saas-health-fill--good' : healthScore > 30 ? 'nf-saas-health-fill--warning' : 'nf-saas-health-fill--danger'}`}
                                                                    style={{ width: `${healthScore}%` }}
                                                                ></div>
                                                            </div>
                                                            <span className={`nf-saas-health-value ${healthScore < 30 ? 'nf-saas-health-value--danger' : ''}`}>
                                                                {healthScore}%
                                                            </span>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
