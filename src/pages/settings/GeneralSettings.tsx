import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { settingsService, type SystemSettings } from '../../services/settings.service';
import ModernDropdown from '../../components/ModernDropdown';
import { useSettings } from '../../contexts/SettingsContext';
import { useAuth } from '../../contexts/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';

export default function GeneralSettings() {
    const { refreshSettings } = useSettings();
    const { userProfile, isSuperAdmin } = useAuth();
    const { can } = usePermissions();
    const [loading, setLoading] = useState(true);
    const [settings, setSettings] = useState<Partial<SystemSettings>>({
        company_name: '',
        business_hours_start: '09:00',
        business_hours_end: '18:00',
        focus_goal_hours: 6.0,
        daily_journey_hours: 8.0,
        first_day_of_week: 'MONDAY',
        work_days: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
        weekly_workload_hours: 44,
        timezone: 'America/Sao_Paulo',
        theme_preference: 'DARK',
        favicon_url: '',
        timer_auto_pause_enabled: false,
        timer_max_hours: 8,
        timer_action: 'PAUSE_AND_NOTIFY'
    });

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        try {
            const data = await settingsService.getSettings();
            if (data) {
                setSettings(data);
            }
        } catch (error) {
            console.error('Error loading settings:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (field: keyof SystemSettings, value: any) => {
        setSettings(prev => ({ ...prev, [field]: value }));
    };

    const handleSave = async () => {
        try {
            await settingsService.updateSettings(settings);
            await refreshSettings(); // Update global context immediately
            toast.success('Configurações salvas com sucesso!');
        } catch (error: any) {
            toast.error('Erro ao salvar: ' + error.message);
        }
    };

    const isAdmin = userProfile?.role === 'ADMIN';

    // Permission Checks
    const canAutoPause = can('auto_pause');
    const canWorkload = can('workload_management');

    const handleUpgrade = () => {
        window.open('https://api.whatsapp.com/send?phone=5511999999999&text=Quero%20fazer%20upgrade%20para%20o%20Plano%20PRO%20do%20NowFlow', '_blank');
    };

    if (loading) return <div className="nf-settings-loading">Carregando configurações...</div>;



    return (
        <div className="nf-general-settings">
            {!isAdmin && (
                <div className="nf-general-readonly-notice">
                    <span className="material-symbols-outlined">lock</span>
                    <p>Apenas administradores podem alterar as configurações do sistema. Você está em modo de visualização.</p>
                </div>
            )}

            {/* Section: Produtividade & Metas */}

            {/* Section: Produtividade & Metas */}
            <section className="nf-general-section nf-general-section--metrics">
                <div className="nf-general-section-accent"></div>

                <h3 className="nf-general-section-title">
                    <div className="nf-general-section-icon">
                        <span className="material-symbols-outlined">monitoring</span>
                    </div>
                    Métricas de Produtividade
                </h3>
                <div className="nf-general-form-grid">
                    <div className="nf-general-field">
                        <label className="nf-general-label">Jornada Diária</label>
                        <div className="nf-general-input-wrap">
                            <input
                                type="number"
                                value={settings.daily_journey_hours}
                                onChange={e => handleChange('daily_journey_hours', parseFloat(e.target.value))}
                                disabled={!isAdmin}
                                className={`nf-general-input nf-general-input--with-suffix ${!isAdmin ? 'nf-general-input--disabled' : ''}`}
                            />
                            <span className="nf-general-input-suffix">HORAS</span>
                        </div>
                        <p className="nf-general-helper">Capacidade total da equipe.</p>
                    </div>

                    <div className="nf-general-field">
                        <label className="nf-general-label">Meta de Foco</label>
                        <div className="nf-general-input-wrap">
                            <input
                                type="number"
                                value={settings.focus_goal_hours}
                                onChange={e => handleChange('focus_goal_hours', parseFloat(e.target.value))}
                                disabled={!isAdmin}
                                className={`nf-general-input nf-general-input--with-suffix ${!isAdmin ? 'nf-general-input--disabled' : ''}`}
                            />
                            <span className="nf-general-input-suffix">HORAS</span>
                        </div>
                        <p className="nf-general-helper">Meta de "Deep Work" diário.</p>
                    </div>
                </div>
            </section >

            {/* Section: Regras de Negócio do Timer */}
            <section className={`nf-general-section nf-general-section--restricted ${!canAutoPause ? 'nf-general-section--locked' : ''}`}>
                {!canAutoPause && (
                    <div className="nf-general-upgrade-overlay">
                        <button onClick={handleUpgrade} className="nf-general-upgrade-button">
                            <div className="nf-general-upgrade-icon">
                                <span className="material-symbols-outlined">lock</span>
                            </div>
                            <span className="nf-general-upgrade-badge">Recurso PRO</span>
                            <span className="nf-general-upgrade-label">Fazer Upgrade</span>
                        </button>
                    </div>
                )}
                <div className={`nf-general-section-accent ${!canAutoPause ? 'nf-general-section-accent--muted' : ''}`}></div>

                <div className="nf-general-section-heading-row">
                    <h3 className="nf-general-section-title">
                        <div className={`nf-general-section-icon ${!canAutoPause ? 'nf-general-section-icon--muted' : ''}`}>
                            <span className="material-symbols-outlined">timer_off</span>
                        </div>
                        Regras de Negócio do Timer
                    </h3>
                    {!canAutoPause && <span className="nf-general-plan-badge">STARTER/FREE</span>}
                </div>

                <div className="nf-general-two-column-grid">
                    <div className="nf-general-settings-stack">
                        {/* Toggle Principal */}
                        <div className="nf-general-toggle-row">
                            <div className="nf-general-toggle-copy">
                                <span>Ativar Pausa Automática</span>
                                <span>Monitorar timers excessivamente longos</span>
                            </div>
                            <label className={`nf-general-switch ${!isAdmin || !canAutoPause ? 'nf-general-switch--disabled' : ''}`}>
                                <input
                                    type="checkbox"
                                    className="nf-general-switch-input"
                                    checked={settings.timer_auto_pause_enabled}
                                    onChange={e => isAdmin && canAutoPause && handleChange('timer_auto_pause_enabled', e.target.checked)}
                                    disabled={!isAdmin || !canAutoPause}
                                />
                                <span className={`nf-general-switch-track ${settings.timer_auto_pause_enabled ? 'nf-general-switch-track--on' : ''}`}></span>
                            </label>
                        </div>

                        {/* Configurações Condicionais */}
                        <div className={`nf-general-auto-settings ${settings.timer_auto_pause_enabled ? 'nf-general-auto-settings--enabled' : 'nf-general-auto-settings--disabled'}`}>
                            <div className="nf-general-field">
                                <label className="nf-general-label">Limite Contínuo (Horas)</label>
                                <div className="nf-general-input-wrap">
                                    <input
                                        type="number"
                                        className={`nf-general-input nf-general-input--with-suffix nf-general-input--mono ${!isAdmin || !canAutoPause ? 'nf-general-input--disabled' : ''}`}
                                        value={settings.timer_max_hours}
                                        onChange={e => handleChange('timer_max_hours', parseInt(e.target.value))}
                                        disabled={!isAdmin || !canAutoPause}
                                    />
                                    <span className="nf-general-input-suffix">HRS</span>
                                </div>
                            </div>

                            <label className="nf-general-label">Ação ao Atingir Limite</label>
                            <div className={!isAdmin || !canAutoPause ? 'nf-general-control-disabled' : ''}>
                                <ModernDropdown
                                    options={[
                                        { id: 'PAUSE_AND_NOTIFY', name: 'Pausar e Notificar Usuário' },
                                        { id: 'NOTIFY_ADMIN', name: 'Apenas Notificar Admin' }
                                    ]}
                                    value={settings.timer_action || 'PAUSE_AND_NOTIFY'}
                                    onChange={(val) => isAdmin && canAutoPause && handleChange('timer_action', val)}
                                    icon="bolt"
                                    placeholder="Selecione a ação"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="nf-general-preview">
                        <div className="nf-general-preview-label">Modal Preview</div>

                        <div className="nf-general-preview-dialog">
                            <div className="nf-general-preview-icon">
                                <span className="material-symbols-outlined">timer_pause</span>
                            </div>
                            <h5>Timer Pausado</h5>
                            <p>Seu timer excedeu {settings.timer_max_hours || 8}h e foi pausado automaticamente pelo sistema.</p>
                            <button>Ajustar Tempo</button>
                        </div>

                        <p className="nf-general-preview-help">O usuário receberá este alerta ao abrir o app caso seu timer tenha sido interrompido.</p>
                    </div>
                </div>
            </section>

            {/* Section: Calendário */}
            <section className={`nf-general-section nf-general-section--restricted ${!canWorkload ? 'nf-general-section--locked' : ''}`}>
                {!canWorkload && (
                    <div className="nf-general-upgrade-overlay">
                        <button onClick={handleUpgrade} className="nf-general-upgrade-button">
                            <div className="nf-general-upgrade-icon">
                                <span className="material-symbols-outlined">lock</span>
                            </div>
                            <span className="nf-general-upgrade-badge">Recurso PRO</span>
                            <span className="nf-general-upgrade-label">Fazer Upgrade</span>
                        </button>
                    </div>
                )}
                <div className={`nf-general-section-accent ${!canWorkload ? 'nf-general-section-accent--muted' : ''}`}></div>

                <h3 className="nf-general-section-title">
                    <div className={`nf-general-section-icon ${!canWorkload ? 'nf-general-section-icon--muted' : ''}`}>
                        <span className="material-symbols-outlined">calendar_clock</span>
                    </div>
                    Calendário & Horários
                </h3>
                <div className="nf-general-form-grid">
                    <div className="nf-general-hours-grid">
                        <div className="nf-general-field">
                            <label className="nf-general-label">Início</label>
                            <input
                                type="time"
                                value={settings.business_hours_start}
                                onChange={e => handleChange('business_hours_start', e.target.value)}
                                disabled={!isAdmin || !canWorkload}
                                className={`nf-general-input nf-general-input--large ${!isAdmin || !canWorkload ? 'nf-general-input--disabled' : ''}`}
                            />
                        </div>
                        <div className="nf-general-field">
                            <label className="nf-general-label">Fim</label>
                            <input
                                type="time"
                                value={settings.business_hours_end}
                                onChange={e => handleChange('business_hours_end', e.target.value)}
                                disabled={!isAdmin || !canWorkload}
                                className={`nf-general-input nf-general-input--large ${!isAdmin || !canWorkload ? 'nf-general-input--disabled' : ''}`}
                            />
                        </div>
                    </div>

                    <div className="nf-general-settings-stack">
                        {/* Days of Week Checklist */}
                        <div className="nf-general-field">
                            <label className="nf-general-label">Dias de Trabalho</label>
                            <div className="nf-general-weekdays">
                                {['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'].map((day, index) => {
                                    const dbDays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
                                    const dbValue = dbDays[index];
                                    const isSelected = settings.work_days?.includes(dbValue);

                                    return (
                                        <button
                                            key={dbValue}
                                            onClick={() => {
                                                if (!isAdmin || !canWorkload) return;
                                                const current = settings.work_days || [];
                                                const newDays = isSelected
                                                    ? current.filter(d => d !== dbValue)
                                                    : [...current, dbValue];
                                                handleChange('work_days', newDays);
                                            }}
                                            disabled={!isAdmin || !canWorkload}
                                            className={`nf-general-weekday ${isSelected ? 'nf-general-weekday--selected' : ''} ${!isAdmin || !canWorkload ? 'nf-general-input--disabled' : ''}`}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Fuso e Carga Horária */}
                        <div className="nf-general-secondary-grid">
                            <div className="nf-general-field">
                                <label className="nf-general-label">Fuso Horário</label>
                                <div className="nf-general-input-wrap">
                                    <select
                                        value={settings.timezone}
                                        onChange={e => handleChange('timezone', e.target.value)}
                                        disabled={!isAdmin}
                                        className={`nf-general-input nf-general-input--select ${!isAdmin ? 'nf-general-input--disabled' : ''}`}
                                    >
                                        <option value="America/Sao_Paulo">Brasília (GMT-3)</option>
                                        <option value="UTC">UTC</option>
                                    </select>
                                    <span className="nf-general-select-chevron">
                                        <span className="material-symbols-outlined">expand_more</span>
                                    </span>
                                </div>
                            </div>

                            <div className="nf-general-field">
                                <label className="nf-general-label">Carga Semanal</label>
                                <div className="nf-general-input-wrap">
                                    <input
                                        type="number"
                                        step="0.5"
                                        value={settings.weekly_workload_hours || 44}
                                        onChange={e => handleChange('weekly_workload_hours', parseFloat(e.target.value))}
                                        disabled={!isAdmin || !canWorkload}
                                        className={`nf-general-input nf-general-input--large nf-general-input--with-suffix ${!isAdmin || !canWorkload ? 'nf-general-input--disabled' : ''}`}
                                    />
                                    <span className="nf-general-input-suffix">HRS</span>
                                </div>
                                {/* Average Calc */}
                                <p className="nf-general-average">
                                    <span className="material-symbols-outlined">info</span>
                                    Média: <span>
                                        {settings.work_days && settings.work_days.length > 0
                                            ? ((settings.weekly_workload_hours || 44) / settings.work_days.length).toFixed(1)
                                            : '0'}h
                                    </span> por dia útil.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Section: Assinatura & Plano (SUPER-ADMIN ONLY) */}
            {isSuperAdmin && (
                <section className="nf-general-section nf-general-section--plan">
                    <div className="nf-general-plan-access">
                        Acesso Super-Admin
                    </div>

                    <h3 className="nf-general-section-title">
                        <div className="nf-general-section-icon">
                            <span className="material-symbols-outlined">workspace_premium</span>
                        </div>
                        Assinatura & Plano da Organização
                    </h3>

                    <div className="nf-general-plan-card">
                        <div className="nf-general-plan-status">
                            <div className="nf-general-plan-status-icon">
                                <span className="material-symbols-outlined">verified</span>
                            </div>
                            <div>
                                <p className="nf-general-plan-status-label">Status Atual</p>
                                <h4>
                                    Plano {userProfile?.organization?.plan_type || 'FREE'}
                                    <span className="nf-general-plan-active">ATIVO</span>
                                </h4>
                            </div>
                        </div>

                        <button
                            onClick={() => window.location.href = '/admin/saas'}
                            className="nf-general-plan-button"
                        >
                            <span className="material-symbols-outlined">settings_suggest</span>
                            Gerenciar Planos e Quotas
                        </button>
                    </div>
                    <p className="nf-general-plan-help">
                        <span className="material-symbols-outlined">info</span>
                        Como Super-Admin, você pode alterar o plano desta e de qualquer outra organização através do Console SaaS.
                    </p>
                </section>
            )}

            {/* Fixed Save Button - Elegant & Refined */}
            {isAdmin && (
                <div className="nf-general-save-wrap">
                    <button
                        onClick={handleSave}
                        className="nf-general-save-button"
                    >
                        <span className="material-symbols-outlined nf-general-save-icon">save</span>
                        Salvar Configurações
                    </button>
                </div>
            )}
        </div >
    );
}
