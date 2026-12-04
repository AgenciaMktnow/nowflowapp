import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../components/layout/Header/Header';
import GeneralSettings from './settings/GeneralSettings';
import ClientManagement from './ClientManagement';
import TeamManagement from './TeamManagement';
import IntegrationsSettings from './settings/IntegrationsSettings';
import WorkflowsSettings from './settings/WorkflowsSettings';
import ProjectSettings from './settings/ProjectSettings';
import NotificationsSettings from './settings/NotificationsSettings';
import BoardsSettings from './settings/BoardsSettings';
import TeamsSettings from './settings/TeamsSettings';

type Tab = 'general' | 'clients' | 'projects' | 'boards' | 'workflows' | 'team' | 'users' | 'integrations' | 'notifications';

export default function Settings() {
    const navigate = useNavigate();
    const location = useLocation();
    const [activeTab, setActiveTab] = useState<Tab>('general');
    const query = new URLSearchParams(location.search);
    const requestedClientId = query.get('clientId');
    const requestedReturnTo = query.get('returnTo');
    const clientReturnTo = requestedReturnTo?.startsWith('/clients')
        ? requestedReturnTo
        : '/settings/clients';


    useEffect(() => {
        const path = location.pathname;
        if (path.includes('/settings/clients')) setActiveTab('clients');
        else if (path.includes('/settings/projects')) setActiveTab('projects');
        else if (path.includes('/settings/boards')) setActiveTab('boards');
        else if (path.includes('/settings/workflows')) setActiveTab('workflows');
        else if (path.includes('/settings/team')) setActiveTab('team');
        else if (path.includes('/settings/users')) setActiveTab('users');
        else if (path.includes('/settings/integrations')) setActiveTab('integrations');
        else if (path.includes('/settings/notifications')) setActiveTab('notifications');
        else setActiveTab('general');
    }, [location.pathname]);

    const handleTabChange = (tab: Tab) => {
        setActiveTab(tab);
        let route = '/settings';
        if (tab === 'clients') route = '/settings/clients';
        else if (tab === 'projects') route = '/settings/projects';
        else if (tab === 'boards') route = '/settings/boards';
        else if (tab === 'workflows') route = '/settings/workflows';
        else if (tab === 'team') route = '/settings/team';
        else if (tab === 'users') route = '/settings/users';
        else if (tab === 'integrations') route = '/settings/integrations';
        else if (tab === 'notifications') route = '/settings/notifications';

        navigate(route);
    };



    return (
        <div className="nf-settings-shell">
            <Header
                title="Configurações"
            />

            <div className="nf-settings-scroll">
                {/* Tabs Navigation */}
                <div className="nf-settings-navigation-wrap">
                    <div className="nf-settings-navigation">
                        <button
                            onClick={() => handleTabChange('general')}
                            className={`nf-settings-tab ${activeTab === 'general' ? 'nf-settings-tab--active' : ''}`}
                        >
                            Geral
                            {activeTab === 'general' && <span className="nf-settings-tab-indicator"></span>}
                        </button>
                        <button
                            onClick={() => handleTabChange('clients')}
                            className={`nf-settings-tab ${activeTab === 'clients' ? 'nf-settings-tab--active' : ''}`}
                        >
                            Clientes
                            {activeTab === 'clients' && <span className="nf-settings-tab-indicator"></span>}
                        </button>
                        <button
                            onClick={() => handleTabChange('projects')}
                            className={`nf-settings-tab ${activeTab === 'projects' ? 'nf-settings-tab--active' : ''}`}
                        >
                            Projetos
                            {activeTab === 'projects' && <span className="nf-settings-tab-indicator"></span>}
                        </button>
                        <button
                            onClick={() => handleTabChange('boards')}
                            className={`nf-settings-tab ${activeTab === 'boards' ? 'nf-settings-tab--active' : ''}`}
                        >
                            Quadros
                            {activeTab === 'boards' && <span className="nf-settings-tab-indicator"></span>}
                        </button>

                        <button
                            onClick={() => handleTabChange('workflows')}
                            className={`nf-settings-tab ${activeTab === 'workflows' ? 'nf-settings-tab--active' : ''}`}
                        >
                            Fluxos
                            {activeTab === 'workflows' && <span className="nf-settings-tab-indicator"></span>}
                        </button>

                        <button
                            onClick={() => handleTabChange('team')}
                            className={`nf-settings-tab ${activeTab === 'team' ? 'nf-settings-tab--active' : ''}`}
                        >
                            Equipes
                            {activeTab === 'team' && <span className="nf-settings-tab-indicator"></span>}
                        </button>

                        <button
                            onClick={() => handleTabChange('users')}
                            className={`nf-settings-tab ${activeTab === 'users' ? 'nf-settings-tab--active' : ''}`}
                        >
                            Usuários
                            {activeTab === 'users' && <span className="nf-settings-tab-indicator"></span>}
                        </button>
                        <button
                            onClick={() => handleTabChange('notifications')}
                            className={`nf-settings-tab ${activeTab === 'notifications' ? 'nf-settings-tab--active' : ''}`}
                        >
                            Notificações
                            {activeTab === 'notifications' && <span className="nf-settings-tab-indicator"></span>}
                        </button>
                    </div>
                </div>

                {/* Content Area */}
                <div className="nf-settings-content">
                    {activeTab === 'general' && <GeneralSettings />}
                    {activeTab === 'clients' && (
                        <ClientManagement
                            initialClientId={requestedClientId}
                            onExit={requestedClientId ? () => navigate(clientReturnTo) : undefined}
                        />
                    )}
                    {activeTab === 'projects' && <ProjectSettings />}
                    {activeTab === 'boards' && <BoardsSettings />}
                    {activeTab === 'workflows' && <WorkflowsSettings />}
                    {activeTab === 'team' && <TeamsSettings />}
                    {activeTab === 'users' && <TeamManagement />}
                    {activeTab === 'integrations' && <IntegrationsSettings />}
                    {activeTab === 'notifications' && <NotificationsSettings />}
                </div>
            </div>
        </div>
    );
}
