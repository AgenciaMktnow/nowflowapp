import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import LiveTimerWidget from '../components/time-tracking/LiveTimerWidget';
import WeeklyTimesheet from '../components/time-tracking/WeeklyTimesheet';
import DailyTimeline from '../components/time-tracking/DailyTimeline';
import PerformancePanel from '../components/time-tracking/PerformancePanel';
// import ModernDropdown from '../components/ModernDropdown';
import TeamReport from '../components/time-tracking/TeamReport';
import TimeFilters from '../components/TimeFilters';

interface UserOption {
    id: string;
    full_name: string;
    avatar_url?: string;
    email?: string;
    team_ids: string[];
}

interface ClientOption {
    id: string;
    name: string;
}

interface TeamOption {
    id: string;
    name: string;
}

export default function TimeTracking() {
    const { user, userProfile } = useAuth();

    const [selectedTeamId, setSelectedTeamId] = useState<string>('');
    const [selectedClientId, setSelectedClientId] = useState<string>('');
    const [selectedUserId, setSelectedUserId] = useState<string>('');

    const [teamMembers, setTeamMembers] = useState<UserOption[]>([]);

    const [clients, setClients] = useState<ClientOption[]>([]);
    const [teams, setTeams] = useState<TeamOption[]>([]);
    const [viewMode, setViewMode] = useState<'dashboard' | 'report'>('dashboard');
    const [exportType, setExportType] = useState<'pdf' | 'csv' | null>(null)
    const [openInsights, setOpenInsights] = useState(false)

    const today = new Date();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(today.getDate() - 7);
    const [startDate, setStartDate] = useState<Date>(sevenDaysAgo);
    const [endDate, setEndDate] = useState<Date>(today);

    // Initialize selected user default
    useEffect(() => {
        // If not admin/manager, lock to self
        // if (user && userProfile && userProfile.role !== 'ADMIN' && userProfile.role !== 'MANAGER') {
        if (user) {
            setSelectedUserId(user.id);
        }
    }, [user, userProfile]);

    useEffect(() => {
        if (selectedTeamId) {
            setSelectedUserId('');
        }
    }, [selectedTeamId]);

    // Fetch data if Admin/Manager
    // useEffect(() => {
    //     if (userProfile && (userProfile.role === 'ADMIN' || userProfile.role === 'MANAGER')) {
    //         fetchData();
    //     }
    // }, [userProfile]);
    useEffect(() => {
        if (userProfile) {
            fetchData();
        }
    }, [userProfile]);

    const fetchData = async () => {
        try {
            // Fetch Users
            const { data: userData, error: userError } = await supabase
                .from('users')
                .select('id, full_name, avatar_url, email')
                .eq('status', 'ACTIVE')
                .order('full_name');

            // Fetch User Teams
            const { data: userTeamsData } = await supabase
                .from('user_teams')
                .select('user_id, team_id');

            console.log("USER_TEAMS:", userTeamsData);

            if (!userError && userData) {
                const mapUsers = userData.map(u => {
                    const teams = userTeamsData
                        ?.filter(ut => ut.user_id === u.id)
                        .map(ut => ut.team_id) || [];

                    console.log("USUÁRIO E EQUIPES:", u.full_name, teams);

                    return { ...u, team_ids: teams };
                });
                setTeamMembers(mapUsers);
            }

            // Fetch Clients
            const { data: clientData, error: clientError } = await supabase
                .from('clients')
                .select('id, name')
                .eq('status', 'ACTIVE')
                .order('name');

            if (!clientError && clientData) {
                setClients(clientData);
            }

            // Fetch Teams
            const { data: teamsData, error: teamsError } = await supabase
                .from('teams')
                .select('id, name')
                .order('name');

            if (!teamsError && teamsData) {
                setTeams(teamsData);
            }

        } catch (error) {
            console.error('Error fetching data:', error);
        }
    };



    // const isAdminOrManager = userProfile?.role === 'ADMIN' || userProfile?.role === 'MANAGER';
    const isAdminOrManager = true;

    // Determine Effective User IDs for Filtering
    const effectiveUserIds = selectedUserId
        ? [selectedUserId]
        : selectedTeamId
            ? teamMembers
                .filter(u => (u.team_ids || []).includes(selectedTeamId))
                .map(u => u.id)
            : teamMembers.map(u => u.id);

    const canAdvancedReports = true;
    const [showExportMenu, setShowExportMenu] = useState(false);

    // const handleExportPDF = () => {};
    // const handleExportCSV = () => {};




    // const [showInsights, setShowInsights] = useState(false);

    console.log("FILTROS ATUAIS:", {
        selectedTeamId,
        selectedUserId,
        selectedClientId
    });
    return (
        <div className="nf-time-shell">

            {/* Header Area */}
            <div className="nf-time-header">
                <div className="nf-time-heading">
                    <h1>Rastreamento de Tempo</h1>
                    <p>Gerencie suas horas e impulsione sua produtividade.</p>
                </div>

                {isAdminOrManager && (
                    <div className="nf-time-header-actions">
                        {/* View Toggle */}
                        <div className="nf-time-view-switch">
                            <button
                                onClick={() => setViewMode('dashboard')}
                                className={`nf-time-view-button ${viewMode === 'dashboard' ? 'nf-time-view-button--active' : ''}`}
                            >
                                Dashboard
                            </button>
                            <button
                                onClick={() => setViewMode('report')}
                                className={`nf-time-view-button ${viewMode === 'report' ? 'nf-time-view-button--active' : ''}`}
                            >
                                Relatório
                            </button>
                        </div>

                    </div>
                )}
            </div>

            <TimeFilters
                teams={teams}
                clients={clients}
                users={teamMembers}

                selectedTeamId={selectedTeamId}
                selectedClientId={selectedClientId}
                selectedUserId={selectedUserId}

                setSelectedTeamId={setSelectedTeamId}
                setSelectedClientId={setSelectedClientId}
                setSelectedUserId={setSelectedUserId}

                startDate={startDate}
                endDate={endDate}
                setStartDate={setStartDate}
                setEndDate={setEndDate}

                canAdvancedReports={canAdvancedReports}

                showExportMenu={showExportMenu}
                setShowExportMenu={setShowExportMenu}

                handleExportPDF={() => {
                    setExportType('pdf')
                    setViewMode('report')
                }}

                handleExportCSV={() => {
                    setExportType('csv')
                    setViewMode('report')
                }}

                onInsightsClick={() => {
                    setOpenInsights(true)
                    setViewMode('report')
                }}
            />

            {viewMode === 'report' ? (
                <TeamReport
                    users={teamMembers}
                    teams={teams}
                    filterTeam={selectedTeamId}
                    filterClient={selectedClientId}
                    filterUser={selectedUserId}
                    exportType={exportType}
                    setExportType={setExportType}
                    openInsights={openInsights}
                    setOpenInsights={setOpenInsights}
                />
            ) : (
                /* Dashboard View */
                <div className="nf-time-dashboard-grid">
                    {/* Left Column (2/3 width) */}
                    <div className="nf-time-main-column">
                        {/* Widgets receiving array of IDs and Client ID */}
                        <LiveTimerWidget
                            userIds={effectiveUserIds}
                            clientId={selectedClientId || undefined}
                        />
                        <WeeklyTimesheet
                            userIds={effectiveUserIds}
                            clientId={selectedClientId || undefined}
                            startDate={startDate}
                            endDate={endDate}
                            setStartDate={setStartDate}
                            setEndDate={setEndDate}
                        />
                        <DailyTimeline
                            userIds={effectiveUserIds}
                            clientId={selectedClientId || undefined}
                        />
                    </div>

                    {/* Right Column (1/3 width) */}
                    <div className="nf-time-side-column">
                        <PerformancePanel
                            userIds={effectiveUserIds}
                            clientId={selectedClientId || undefined}
                            startDate={startDate}
                            endDate={endDate}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
