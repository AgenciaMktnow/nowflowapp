import { useEffect, useRef } from 'react'
import ModernDropdown from './ModernDropdown'
import DateRangePicker from './DateRangePicker'
import { toast } from 'sonner'
import { useUsers } from '../hooks/useUsers'

interface Option {
    id: string
    name: string
}

interface User {
    id: string
    full_name: string
    team_ids?: string[]
}

interface Props {

    teams: Option[]
    clients: Option[]
    users: User[]

    selectedTeamId: string
    selectedClientId: string
    selectedUserId: string

    setSelectedTeamId: (v: string) => void
    setSelectedClientId: (v: string) => void
    setSelectedUserId: (v: string) => void

    startDate: Date
    endDate: Date
    setStartDate: (d: Date) => void
    setEndDate: (d: Date) => void

    canAdvancedReports?: boolean

    showExportMenu?: boolean
    setShowExportMenu?: (v: boolean) => void

    handleExportPDF?: () => void
    handleExportCSV?: () => void

    onInsightsClick?: () => void
}

export default function TimeFilters({

    teams,
    clients,
    users,

    selectedTeamId,
    selectedClientId,
    selectedUserId,

    setSelectedTeamId,
    setSelectedClientId,
    setSelectedUserId,

    startDate,
    endDate,
    setStartDate,
    setEndDate,

    canAdvancedReports = false,

    showExportMenu = false,
    setShowExportMenu,

    handleExportPDF,
    handleExportCSV,

    onInsightsClick

}: Props) {

    const menuRef = useRef<HTMLDivElement | null>(null)

    // const allUsers = useUsers() as User[]
    const usersFromHook = useUsers() as User[]
    const allUsers = users && users.length ? users : usersFromHook

    // const [clients, setClients] = useState<Option[]>([])

    // useEffect(() => {

    //     const fetchClients = async () => {

    //         const { data } = await supabase
    //             .from('clients')
    //             .select('id,name, team')
    //             .order('name')

    //         if (data) setClients(data)

    //     }

    //     fetchClients()

    // }, [])

    const teamOptions = [
        { id: '', name: 'Todas as Equipes' },
        ...teams
    ]

    const clientOptions = [
        { id: '', name: 'Todos os Clientes' },
        ...clients
    ]

    // const clientOptions = [
    //     { id: '', name: 'Todos os Clientes' },
    //     ...clients
    // ]

    const filteredUsers = selectedTeamId
        ? allUsers.filter(u => u.team_ids?.includes(selectedTeamId))
        : allUsers

    const userOptions = [
        { id: '', name: 'Todos os usuários' },
        ...filteredUsers.map(u => ({
            id: u.id,
            name: u.full_name || 'Usuário'
        }))
    ]

    useEffect(() => {

        const handleClickOutside = (event: MouseEvent) => {

            if (!menuRef.current) return

            if (!menuRef.current.contains(event.target as Node)) {
                setShowExportMenu?.(false)
            }

        }

        document.addEventListener('mousedown', handleClickOutside)

        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
        }

    }, [setShowExportMenu])

    return (

        <div className="nf-time-filters">

            {/* FILTERS */}

            <div className="nf-time-filter-grid">

                <ModernDropdown
                    options={teamOptions}
                    value={selectedTeamId}
                    onChange={setSelectedTeamId}
                    placeholder="Equipe"
                    icon="group"
                />

                <ModernDropdown
                    options={clientOptions}
                    value={selectedClientId}
                    onChange={setSelectedClientId}
                    placeholder="Cliente"
                    icon="domain"
                />

                <ModernDropdown
                    options={userOptions}
                    value={selectedUserId}
                    onChange={setSelectedUserId}
                    placeholder="Selecionar usuário"
                    icon="person"
                />

                <DateRangePicker
                    startDate={startDate}
                    endDate={endDate}
                    onChange={(s, e) => {
                        setStartDate(s)
                        setEndDate(e)
                    }}
                />

            </div>

            {/* ACTIONS */}

            {(setShowExportMenu || onInsightsClick) && (

                <div className="nf-time-filter-actions">

                    {/* EXPORT */}

                    {setShowExportMenu && (

                        <div className="nf-time-export-wrap" ref={menuRef}>

                            <button
                                onClick={() => {

                                    if (!canAdvancedReports) {

                                        toast.error('Recurso exclusivo PRO: Exportação de Relatórios.')
                                        return
                                    }

                                    setShowExportMenu?.(!showExportMenu)

                                }}
                                className={`nf-time-action ${canAdvancedReports ? 'nf-time-action--enabled' : 'nf-time-action--disabled'}`}
                            >

                                <span className="material-symbols-outlined">
                                    {canAdvancedReports ? 'download' : 'lock'}
                                </span>

                                Exportar

                            </button>

                            {showExportMenu && (

                                <div className="nf-time-export-menu">

                                    <button
                                        onClick={() => {
                                            handleExportPDF?.()
                                            setShowExportMenu?.(false)
                                        }}
                                        className="nf-time-export-option nf-time-export-option--last"
                                    >

                                        <span className="material-symbols-outlined nf-time-export-icon nf-time-export-icon--pdf">
                                            picture_as_pdf
                                        </span>

                                        Exportar PDF

                                    </button>

                                    <button
                                        onClick={() => {
                                            handleExportCSV?.()
                                            setShowExportMenu?.(false)
                                        }}
                                        className="nf-time-export-option"
                                    >

                                        <span className="material-symbols-outlined nf-time-export-icon nf-time-export-icon--csv">
                                            csv
                                        </span>

                                        Exportar Excel/CSV

                                    </button>

                                </div>

                            )}

                        </div>

                    )}

                    {/* INSIGHTS */}

                    {onInsightsClick && (

                        <button
                            onClick={() => {

                                if (!canAdvancedReports) {

                                    toast.error('Recurso exclusivo PRO: Insights e Tendências.')
                                    return
                                }

                                onInsightsClick()

                            }}
                            className={`nf-time-action nf-time-action--insights ${canAdvancedReports ? 'nf-time-action--enabled' : 'nf-time-action--disabled'}`}
                        >

                            <span className="material-symbols-outlined">
                                {canAdvancedReports ? 'insights' : 'lock'}
                            </span>

                            Ver Insights

                        </button>

                    )}

                </div>

            )}

        </div>

    )

}
