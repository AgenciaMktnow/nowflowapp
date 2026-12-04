import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import SimpleEditor from '../components/SimpleEditor';
import ModernDropdown from '../components/ModernDropdown';
import { useAuth } from '../contexts/AuthContext';
import { taskService, type Task } from '../services/task.service';
import { toast } from 'sonner';
import { useTaskActions } from '../hooks/useTaskActions';
import { useUsers } from '../hooks/useUsers'

import { MultiBoardSelector } from '../components/MultiBoardSelector';
import type { Board } from '../types/database.types';

type SelectOption = {
    id: string;
    name: string;
    default_team_id?: string;
};



interface NewTaskProps {
    isDrawer?: boolean;
    taskNumber?: string;
    onClose?: () => void;
    onSuccess?: () => void;
}

export default function NewTask({ isDrawer = false, taskNumber: propTaskNumber, onClose, onSuccess }: NewTaskProps = {}) {
    const navigate = useNavigate();
    const { user, userProfile } = useAuth();
    const users = useUsers()
    const { id: paramId } = useParams();
    const id = propTaskNumber || paramId;
    const [searchParams] = useSearchParams();
    const cloneFrom = searchParams.get('clone_from');

    const [taskId, setTaskId] = useState<string | null>(null); // Real UUID
    const [originalData, setOriginalData] = useState<Task | null>(null); // Audit Log Base
    const location = useLocation();

    // Clone State
    const [clonedAttachments, setClonedAttachments] = useState<any[]>([]);
    const [cloneSourceId, setCloneSourceId] = useState<string | null>(null);

    // Form state
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [isOngoing, setIsOngoing] = useState(false);
    const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
    // Initialize status from query param or default to 'TODO'
    const [status, setStatus] = useState<string>(searchParams.get('status') || 'TODO');

    // Relationships
    const [clientId, setClientId] = useState('');
    const [projectId, setProjectId] = useState('');
    const [workflowId, setWorkflowId] = useState('');

    // Assignees State (Multiple)
    const [assigneeIds, setAssigneeIds] = useState<string[]>([]);

    // UI States
    const [assigneeSearch, setAssigneeSearch] = useState('');
    const [files, setFiles] = useState<File[]>([]);

    // Actions Hook
    const { deleteTask, loading: deleting } = useTaskActions();


    // Multi-Board State
    const [boards, setBoards] = useState<Board[]>([]);
    const [selectedBoardIds, setSelectedBoardIds] = useState<string[]>([]);
    const [showAssigneeDropdown, setShowAssigneeDropdown] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Close dropdown on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setShowAssigneeDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Data lists
    const [clients, setClients] = useState<SelectOption[]>([]);
    const [projects, setProjects] = useState<SelectOption[]>([]);
    const [workflows, setWorkflows] = useState<SelectOption[]>([]);
    const [teamMemberIds, setTeamMemberIds] = useState<Set<string>>(new Set());

    const [loading, setLoading] = useState(false);

    // Client Filtering Context
    const [clientBoardMap, setClientBoardMap] = useState<Map<string, Set<string>>>(new Map());

    useEffect(() => {
        fetchBoards();
        fetchClientsAndMap();
        fetchWorkflows();
    }, []);

    useEffect(() => {
        const paramStatus = searchParams.get('status');
        if (paramStatus) {
            setStatus(paramStatus);
        }
    }, [searchParams]);

    useEffect(() => {
        if (id) {
            fetchTaskDetails(id);
        } else if (location.state?.cloneData) {
            // Priority: Handle Clone Data passed via State (Granular)
            const data = location.state.cloneData;
            setTitle(data.title);
            setDescription(data.description || '');
            setPriority(data.priority || 'MEDIUM');

            if (data.status) setStatus(data.status);
            if (data.client_id) setClientId(data.client_id);
            if (data.project_id) setProjectId(data.project_id);
            if (data.workflow_id) setWorkflowId(data.workflow_id);

            if (data.due_date) {
                setDueDate(data.due_date.split('T')[0]);
                setIsOngoing(false);
            } else {
                setIsOngoing(true);
            }

            if (data.assignee_ids) setAssigneeIds(data.assignee_ids);
            if (data.board_ids) setSelectedBoardIds(data.board_ids);
            if (data.tags) {
                // Handle tags if we have a state for it (not in NewTask currently?)
                // NewTask doesn't seem to have tags input yet based on file view. Ignoring or adding later.
            }

            if (data.existing_attachments) {
                // Transform to ensure new IDs or keep logic
                // If we want to duplicate references:
                setClonedAttachments(data.existing_attachments.map((att: any) => ({
                    ...att,
                    id: crypto.randomUUID(), // New ID to avoid conflicts
                    uploaded_at: new Date().toISOString()
                })));
            }

            if (data.clone_comments_from_task_id) {
                setCloneSourceId(data.clone_comments_from_task_id);
            }

        } else if (cloneFrom) {
            fetchTaskDetails(cloneFrom, true);
        }
    }, [id, cloneFrom, location.state]);

    useEffect(() => {
        if (clientId) {
            fetchProjectsByClient(clientId);
        } else {
            setProjects([]);
            setProjectId('');
            setTeamMemberIds(new Set());
        }
    }, [clientId]);

    useEffect(() => {
        if (projectId) {
            fetchTeamByProject(projectId);
        } else if (clientId) {
            fetchTeamFromClient(clientId);
        } else {
            setTeamMemberIds(new Set());
        }
    }, [projectId, clientId]);



    // Fetch Clients & Build Board Map for Filtering
    const fetchClientsAndMap = async () => {
        // 1. Fetch Clients, Legacy Project Links, and Modern Client-Project-Board Links
        const [clientsRes, projectsRes, clientProjectsRes] = await Promise.all([
            supabase.from('clients').select('id, name, default_team_id, default_board_id').eq('status', 'ACTIVE').order('name'),
            supabase.from('projects').select('client_id, board_id'),
            supabase.from('client_projects').select('client_id, board_id'),
        ]);

        const clientsData = clientsRes.data;
        if (clientsData) setClients(clientsData);

        const map = new Map<string, Set<string>>();

        // Add default boards
        clientsData?.forEach(c => {
            if (!map.has(c.id)) map.set(c.id, new Set());
            if (c.default_board_id) map.get(c.id)?.add(c.default_board_id);
        });

        // Add legacy project boards
        projectsRes.data?.forEach(p => {
            if (p.client_id && p.board_id) {
                if (!map.has(p.client_id)) map.set(p.client_id, new Set());
                map.get(p.client_id)?.add(p.board_id);
            }
        });

        // Add client_projects board links (source of truth from ClientManagement)
        clientProjectsRes.data?.forEach((link: { client_id: string | null; board_id: string | null }) => {
            if (link.client_id && link.board_id) {
                if (!map.has(link.client_id)) map.set(link.client_id, new Set());
                map.get(link.client_id)?.add(link.board_id);
            }
        });

        setClientBoardMap(map);
    };

    const fetchWorkflows = async () => {
        if (!selectedBoardIds.length) return;

        const { data } = await supabase
            .from('workflows')
            .select('id, name')
            .in('board_id', selectedBoardIds)
            .order('name');

        if (data) setWorkflows(data);
    };


    const fetchTeamFromClient = async (cliId: string) => {
        const client = clients.find(c => c.id === cliId);
        if (client?.default_team_id) {
            const { data: members } = await supabase
                .from('user_teams')
                .select('user_id')
                .eq('team_id', client.default_team_id);

            if (members) {
                setTeamMemberIds(new Set(members.map((m: any) => m.user_id)));
            } else {
                setTeamMemberIds(new Set());
            }
        } else {
            setTeamMemberIds(new Set());
        }
    };

    const fetchBoards = async () => {
        const { data } = await supabase.from('boards').select('*').order('name');
        if (data) {
            setBoards(data);
            // Pre-select from URL if creating new
            const paramBoardId = searchParams.get('boardId');
            if (paramBoardId && !id && !cloneFrom) {
                setSelectedBoardIds([paramBoardId]);
            }
        }
    };

    const fetchTeamByProject = async (projId: string) => {
        const { data: project } = await supabase
            .from('projects')
            .select('team_id')
            .eq('id', projId)
            .single();

        if (project?.team_id) {
            const { data: members } = await supabase
                .from('user_teams')
                .select('user_id')
                .eq('team_id', project.team_id);

            if (members) {
                setTeamMemberIds(new Set(members.map((m: any) => m.user_id)));
            } else {
                setTeamMemberIds(new Set());
            }
        } else if (clientId) {
            // Fallback to client team if project has no team
            fetchTeamFromClient(clientId);
        } else {
            setTeamMemberIds(new Set());
        }
    };

    const fetchProjectsByClient = async (clientId: string) => {
        const clientProjectsPromise = supabase.from('projects').select('id, name, board_id').eq('client_id', clientId).order('name');
        const globalProjectsPromise = supabase.from('projects').select('id, name, board_id').is('client_id', null).order('name');

        const [clientResult, globalResult] = await Promise.all([clientProjectsPromise, globalProjectsPromise]);
        const combinedData = [...(clientResult.data || []), ...(globalResult.data || [])];

        let uniqueProjects = Array.from(new Map(combinedData.map(item => [item.id, item])).values()).sort((a, b) => a.name.localeCompare(b.name));

        // Filter by Selected Boards if any
        if (selectedBoardIds.length > 0) {
            uniqueProjects = uniqueProjects.filter(p => !p.board_id || selectedBoardIds.includes(p.board_id));
            // Note: Global projects might not have board_id? Or they do. If they don't, keep them? 
            // Projects usually MUST have board_id in this system.
            // If p.board_id is null, maybe keep? Or exclude.
            // Assuming strict filtering if board is selected.
        }

        if (uniqueProjects.length > 0) {
            setProjects(uniqueProjects);
            if (uniqueProjects.length === 1) setProjectId(uniqueProjects[0].id);
        } else {
            setProjects([]);
        }
    };

    const fetchTaskDetails = async (taskNumber: string, isClone: boolean = false) => {
        setLoading(true);
        const { data, error } = await taskService.getTaskByNumber(taskNumber);

        if (error) {
            console.error('Error fetching task details:', error);
            toast.error(error.message);
            navigate('/dashboard');
        } else if (data) {
            if (!isClone) {
                setTaskId(data.id);
                setOriginalData(data);
                setTitle(data.title);
                // On edit, update status from fetched data
                if (data.status) setStatus(data.status);
            } else {
                setTitle(`Cópia de ${data.title}`);
                // Cloned tasks default to TODO or kept param status, ignore source status usually? 
                // Let's keep the current behavior (likely TODO via default state unless param overrides)
            }

            setDescription(data.description || '');
            setPriority(data.priority || 'MEDIUM');
            if (data.client_id) setClientId(data.client_id);
            if (data.project_id) setProjectId(data.project_id);
            if (data.workflow_id) setWorkflowId(data.workflow_id); // Type 'string | null' is not assignable to type 'SetStateAction<string>'.

            if (data.due_date) {
                // Ensure YYYY-MM-DD format for input[type="date"] from ISO string
                setDueDate(data.due_date.split('T')[0]);
                setIsOngoing(false);
            } else {
                // If no date, check is_continuous. 
                // Migration set old nulls to true, so this aligns.
                setIsOngoing(!!data.is_continuous);
                // Note: If is_continuous is false AND date is null, it means "Forgotten Date" (Warning state).
                // In Edit Mode, we represent this as: Date field empty, Toggle OFF (so user sees they need to add date OR turn toggle on).
                if (!data.is_continuous) setIsOngoing(false);
            }

            if (data.task_assignees && data.task_assignees.length > 0) {
                setAssigneeIds(data.task_assignees.map((ta: any) => ta.user_id));
            } else if (data.assignee_id) {
                setAssigneeIds([data.assignee_id]);
            }

            // Load Boards
            if (data.board_ids && data.board_ids.length > 0) {
                setSelectedBoardIds(data.board_ids);
            } else if (data.project?.board_id) {
                // Fallback for old tasks
                setSelectedBoardIds([data.project.board_id]);
            }

            if (data.attachments) {
                console.log('Task has attachments:', data.attachments);
            }
        }
        setLoading(false);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Garantir que o usuário está carregado
        if (!user?.id) {
            toast.error("Erro: usuário não identificado");
            return;
        }

        // Garantir que o perfil foi carregado
        if (!userProfile) {
            toast.error("Erro: perfil do usuário não carregado");
            return;
        }

        // Garantir organização
        if (!userProfile.organization_id) {
            toast.error("Erro: organização do usuário não encontrada");
            return;
        }

        // 1. Validate Form (Green Asterisks *)

        // 2. Validate Business Logic (Description/Date are not marked * but logic requires them currently)
        // Due Date is now OPTIONAL.


        // if (missingMandatory || missingLogic) {
        //     toast.warning('Por favor, preencha todos os campos obrigatórios (*)');
        //     return;
        // }
        if (!title.trim()) {
            toast.warning("Digite o título da tarefa");
            return;
        }

        if (selectedBoardIds.length === 0) {
            toast.warning("Selecione ao menos um quadro");
            return;
        }

        if (!clientId) {
            toast.warning("Selecione um cliente");
            return;
        }

        if (!projectId) {
            toast.warning("Selecione um projeto");
            return;
        }

        if (assigneeIds.length === 0) {
            toast.warning("Selecione ao menos um responsável");
            return;
        }

        if (!description) {
            toast.warning("Adicione uma descrição");
            return;
        }

        setLoading(true);

        try {
            // DEBUG: Log complete auth user data
            console.log('=== AUTH USER DATA ===');
            console.log('Full user object:', user);
            console.log('User ID:', user?.id);
            console.log('User Email:', user?.email);
            console.log('Profile Full Name:', userProfile?.full_name);
            console.log('Profile Role:', userProfile?.role);

            // CRITICAL: Force create/update user profile BEFORE task creation
            // This ensures the user exists in public.users table
            if (user?.id && user?.email) {
                console.log('🔧 Calling RPC to ensure user profile exists...');

                // Call RPC function with SECURITY DEFINER to bypass RLS
                const { data: rpcData, error: rpcError } = await supabase
                    .rpc('ensure_user_profile', {
                        user_id: user.id,
                        user_email: user.email,
                        user_full_name: userProfile?.full_name || null,
                        user_role: userProfile?.role || 'MEMBER'
                    });

                if (rpcError) {
                    console.warn('⚠️ RPC ensure_user_profile failed (non-critical):', rpcError);
                    // Don't throw - let task creation proceed anyway
                } else {
                    console.log('✅ User profile ensured via RPC:', rpcData);
                }
            } else {
                console.warn('⚠️ Missing user ID or email, skipping profile upsert');
                // Don't throw - let task creation proceed anyway
            }

            // DEBUG: Log all IDs before submission
            console.log('=== TASK SUBMISSION DEBUG ===');
            console.log('User ID (created_by):', user?.id, 'Type:', typeof user?.id);
            console.log('Organization ID:', userProfile?.organization_id);
            console.log('Client ID:', clientId, 'Type:', typeof clientId);
            console.log('Project ID:', projectId, 'Type:', typeof projectId);
            console.log('Workflow ID:', workflowId, 'Type:', typeof workflowId);
            console.log('Assignee IDs:', assigneeIds, 'Types:', assigneeIds.map(id => typeof id));
            console.log('Board IDs:', selectedBoardIds, 'Types:', selectedBoardIds.map(id => typeof id));

            // Verify IDs exist in database
            console.log('Verifying IDs in database...');

            // Check if user exists (should always pass now after upsert)
            const { data: userData, error: userError } = await supabase
                .from('users')
                .select('id, full_name')
                .eq('id', user?.id)
                .single();
            console.log('User check:', userData ? `✓ Found: ${userData.full_name}` : '✗ NOT FOUND', userError);

            // Check if client exists
            const { data: clientData, error: clientError } = await supabase
                .from('clients')
                .select('id, name')
                .eq('id', clientId)
                .single();
            console.log('Client check:', clientData ? `✓ Found: ${clientData.name}` : '✗ NOT FOUND', clientError);

            // Check if project exists
            const { data: projectData, error: projectError } = await supabase
                .from('projects')
                .select('id, name, client_id')
                .eq('id', projectId)
                .single();
            console.log('Project check:', projectData ? `✓ Found: ${projectData.name} (client: ${projectData.client_id})` : '✗ NOT FOUND', projectError);

            // Check if assignees exist
            for (const assigneeId of assigneeIds) {
                const { data: assigneeData, error: assigneeError } = await supabase
                    .from('users')
                    .select('id, full_name')
                    .eq('id', assigneeId)
                    .single();
                console.log(`Assignee check (${assigneeId}):`, assigneeData ? `✓ Found: ${assigneeData.full_name}` : '✗ NOT FOUND', assigneeError);
            }

            // Check if boards exist
            for (const boardId of selectedBoardIds) {
                const { data: boardData, error: boardError } = await supabase
                    .from('boards')
                    .select('id, name')
                    .eq('id', boardId)
                    .single();
                console.log(`Board check (${boardId}):`, boardData ? `✓ Found: ${boardData.name}` : '✗ NOT FOUND', boardError);
            }

            const payload: any = { // Using any to bypass strict checks for nulls, validated by UI logic
                title,
                description,
                status: status, // Use flexible status state
                priority: priority,
                due_date: isOngoing ? null : (dueDate || null),
                is_continuous: isOngoing, // <--- NEW: Persist distinction
                client_id: clientId,
                project_id: projectId,
                workflow_id: workflowId || null,
                assignee_id: assigneeIds[0], // Legacy/Primary assignee
                created_by: !taskId ? user.id : undefined,
                organization_id: userProfile.organization_id,
                board_ids: selectedBoardIds, // Multi-Board Link
                attachments: clonedAttachments.length > 0 ? clonedAttachments : undefined
            };

            console.log('Final payload:', JSON.stringify(payload, null, 2));

            let savedTask: Task | null = null;
            let error: Error | null = null;

            if (taskId) {
                const res = await taskService.updateTask(taskId, payload);
                savedTask = res.data;
                error = res.error;
            } else {
                const res = await taskService.createTask(payload);
                savedTask = res.data;
                error = res.error;
            }

            if (error) {
                console.error('Task creation/update error:', error);
                throw error;
            }
            if (!savedTask) throw new Error("Task save returned no data");

            // --- AUDIT LOG SYSTEM ---
            if (taskId && originalData && savedTask && user) {
                const auditComments: any[] = [];
                const actorName = userProfile?.full_name || user?.email || 'Usuário';

                // 1. Check Due Date
                const oldDateRaw = originalData.due_date;
                const newDateRaw = isOngoing ? null : dueDate;

                // Helper to format Date to DD/MM/YYYY (UTC)
                const formatDate = (dateStr: string | null | undefined) => {
                    if (!dateStr) return 'Contínua';
                    // Parse string to Date and format as pt-BR with UTC calculation
                    return new Date(dateStr).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
                };

                const oldDate = formatDate(oldDateRaw);
                const newDate = formatDate(newDateRaw);

                if (oldDate !== newDate) {
                    auditComments.push({
                        task_id: savedTask.id,
                        user_id: user.id,
                        content: `[SISTEMA]: **${actorName}** alterou **Prazo** de *${oldDate}* para *${newDate}*`
                    });
                }

                // 2. Check Assignees
                // Extract old IDs carefully from potential formats
                const oldAssigneeIds = new Set(
                    (originalData.task_assignees?.map((ta: any) => ta.user_id)) ||
                    (originalData.assignee_id ? [originalData.assignee_id] : [])
                );
                const newAssigneeIds = new Set(assigneeIds);

                // Simple set equality check
                const areAssigneesDifferent =
                    oldAssigneeIds.size !== newAssigneeIds.size ||
                    [...oldAssigneeIds].some(id => !newAssigneeIds.has(id));

                if (areAssigneesDifferent) {
                    const getNames = (ids: string[]) => {
                        if (ids.length === 0) return 'Ninguém';
                        return ids.map(id => users.find(u => u.id === id)?.full_name || 'Desconhecido').join(', ');
                    };

                    const oldNames = getNames(Array.from(oldAssigneeIds));
                    const newNames = getNames(assigneeIds);

                    auditComments.push({
                        task_id: savedTask.id,
                        user_id: user.id,
                        content: `[SISTEMA]: **${actorName}** alterou **Responsável** de *${oldNames}* para *${newNames}*`
                    });
                }

                // Insert Audit Logs
                if (auditComments.length > 0) {
                    const { error: auditError } = await supabase.from('task_comments').insert(auditComments);

                    if (auditError) {
                        console.error('FAILED to insert audit log:', auditError);
                    }
                }
            }
            // ------------------------

            // Assignees
            if (assigneeIds.length > 0) {
                const { error: assignError } = await taskService.assignUsersToTask(savedTask.id, assigneeIds);
                if (assignError) toast.error(`Erro ao atribuir usuários: ${assignError.message}`);
            }

            // Uploads
            if (files.length > 0) {
                for (const file of files) {
                    const { error: uploadError } = await taskService.uploadAttachment(savedTask.id, file);
                    if (uploadError) toast.error(`Erro ao enviar anexo ${file.name}: ${uploadError.message}`);
                }
            }

            // Clone Comments Logic
            if (!taskId && cloneSourceId && savedTask) {
                const { data: originalComments } = await supabase
                    .from('task_comments')
                    .select('*')
                    .eq('task_id', cloneSourceId)
                    .order('created_at', { ascending: true });

                if (originalComments && originalComments.length > 0) {
                    const commentRows = originalComments.map(c => ({
                        task_id: savedTask!.id, // Non-null assertion safe here
                        user_id: c.user_id,
                        content: c.content,
                        created_at: new Date().toISOString()
                    }));

                    const { error: commentError } = await supabase.from('task_comments').insert(commentRows);
                    if (commentError) toast.error(`Erro ao clonar comentários: ${commentError.message}`);
                }
            }

            toast.success(taskId ? 'Tarefa atualizada com sucesso!' : 'Tarefa criada com sucesso!');

            if (onSuccess) {
                onSuccess();
            } else {
                if (taskId) {
                    navigate(`/tasks/${id}`);
                } else {
                    navigate('/dashboard');
                }
            }

        } catch (error: any) {
            console.error('=== SUBMISSION ERROR ===');
            console.error('message:', error?.message);
            console.error('details:', error?.details);
            console.error('hint:', error?.hint);
            console.error('full error:', error);

            toast.error(error?.message || 'Erro ao salvar tarefa');
        } finally {
            setLoading(false);
        }
    };

    const sortedUsers = [...users].sort((a, b) => {
        const aIsTeam = teamMemberIds.has(a.id);
        const bIsTeam = teamMemberIds.has(b.id);
        if (aIsTeam && !bIsTeam) return -1;
        if (!aIsTeam && bIsTeam) return 1;
        return (a.full_name || '').localeCompare(b.full_name || '');
    });

    const selectedUsers = sortedUsers.filter(u => assigneeIds.includes(u.id));
    // Show ALL users in dropdown, including selected ones (so they can be toggled off)
    const filteredUsers = assigneeSearch
        ? sortedUsers.filter(u =>
            (u.full_name || '').toLowerCase().includes(assigneeSearch.toLowerCase())
        )
        : sortedUsers;

    // Filter Clients based on Selected Boards
    const filteredClients = selectedBoardIds.length > 0
        ? clients.filter(c => {
            const clientBoards = clientBoardMap.get(c.id);
            if (!clientBoards) return false;
            // Check intersection: Does client have ANY of the selected boards?
            return selectedBoardIds.some(bid => clientBoards.has(bid));
        })
        : clients; // If no board selected, show all? Or Show None? User flow implies choosing Board first. 
    // Let's show all for flexibility if they selected nothing yet.


    // Independent editor upload logic (could be service, but simple enough here)
    const handleEditorImageUpload = async (file: File): Promise<string> => {
        const fileExt = file.name.split('.').pop();
        const fileName = `editor-uploads/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from('task-attachments').upload(fileName, file);
        if (uploadError) throw uploadError;
        const { data } = supabase.storage.from('task-attachments').getPublicUrl(fileName);
        return data.publicUrl;
    };

    const handleDeleteTask = async () => {
        if (!taskId) return;
        await deleteTask(taskId, () => {
            setShowDeleteModal(false);
            if (onSuccess) onSuccess();
            else navigate('/dashboard');
        });
    };



    return (
        <div className={`nf-task-form-page ${isDrawer ? 'nf-task-form-page--drawer' : 'nf-task-form-page--standalone'}`}>
            <div className="nf-task-form-header">
                <div className="nf-task-form-heading">
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Digite o título da tarefa..."
                        className="nf-task-form-title-input"
                    />
                </div>
                {!isDrawer && (
                    <div className="nf-task-form-header-actions">
                        <button onClick={() => navigate('/dashboard')} className="nf-task-form-back">
                            <span className="material-symbols-outlined">close</span>
                        </button>
                    </div>
                )}
            </div>

            <form className="nf-task-form" onSubmit={handleSubmit}>
                {/* Scrollable Content Area */}
                <div className="nf-task-form-content">
                    {/* Row 1: Context (3 Columns) */}
                    <div className="nf-task-form-context-grid">
                        {/* Col 1: Boards (Robust Multi-Select) */}
                        <div className="nf-task-form-context-field">
                            <label className="nf-task-form-label">
                                <span className="material-symbols-outlined nf-task-form-label-icon">view_kanban</span>
                                Quadros <span className="nf-task-form-required">*</span>
                            </label>
                            <MultiBoardSelector
                                boards={boards}
                                selectedBoardIds={selectedBoardIds}
                                onChange={setSelectedBoardIds}
                            />
                        </div>

                        {/* Col 2: Client */}
                        <div className="nf-task-form-context-field">
                            <label className="nf-task-form-label">
                                <span className="material-symbols-outlined nf-task-form-label-icon">business</span>
                                Cliente <span className="nf-task-form-required">*</span>
                            </label>
                            <ModernDropdown
                                value={clientId}
                                onChange={setClientId}
                                options={filteredClients}
                                placeholder="Selecione..."
                                disabled={selectedBoardIds.length === 0}
                            />
                        </div>

                        {/* Col 3: Workflow */}
                        <div className="nf-task-form-context-field">
                            <label className="nf-task-form-label">
                                <span className="material-symbols-outlined nf-task-form-label-icon">rule</span>
                                Fluxo
                            </label>
                            <ModernDropdown
                                value={workflowId}
                                onChange={setWorkflowId}
                                options={[
                                    { id: '', name: 'Sem fluxo' },
                                    ...workflows
                                ]}
                                placeholder="Etapa..."
                                icon="view_kanban"
                            />
                        </div>
                    </div>

                    {/* Row 2: Details (3 Columns) */}
                    <div className="nf-task-form-detail-grid">
                        {/* Col 1: Project */}
                        <div className="nf-task-form-detail-field">
                            <label className="nf-task-form-label">
                                <span className="material-symbols-outlined nf-task-form-label-icon">folder</span>
                                Projeto <span className="nf-task-form-required">*</span>
                            </label>
                            <ModernDropdown
                                value={projectId}
                                onChange={setProjectId}
                                options={projects}
                                placeholder="Projeto..."
                            />
                        </div>

                        {/* Col 2: Due Date */}
                        <div className="nf-task-form-detail-field">
                            <div className="nf-task-form-date-heading">
                                <label className="nf-task-form-label">
                                    <span className="material-symbols-outlined nf-task-form-label-icon">calendar_today</span>
                                    Prazo <span className="nf-task-form-optional">(Opcional)</span>
                                </label>
                                {/* Modern Toggle Switch */}
                                <div className="nf-task-form-ongoing-control">
                                    <span className="nf-task-form-ongoing-label">Tarefa Contínua</span>
                                    <button
                                        type="button"
                                        onClick={() => setIsOngoing(!isOngoing)}
                                        className={`nf-task-ongoing-toggle ${isOngoing ? 'nf-task-ongoing-toggle--active' : ''}`}
                                    >
                                        <span
                                            className={`nf-task-ongoing-toggle-knob ${isOngoing ? 'nf-task-ongoing-toggle-knob--active' : ''}`}
                                        />
                                    </button>
                                </div>
                            </div>
                            <input
                                type="date"
                                value={dueDate}
                                disabled={isOngoing}
                                onChange={(e) => setDueDate(e.target.value)}
                                className={`nf-task-form-control nf-task-form-date ${isOngoing ? 'nf-task-form-date--disabled' : ''} ${dueDate ? 'nf-task-form-date--filled' : ''}`}
                            />
                        </div>

                        {/* Col 3: Assignees */}
                        <div className="nf-task-form-detail-field">
                            <label className="nf-task-form-label">
                                <span className="material-symbols-outlined nf-task-form-label-icon">group</span>
                                Responsáveis <span className="nf-task-form-required">*</span>
                            </label>
                            {/* Assignee Dropdown Logic */}

                            <div className="nf-task-assignee-wrap" ref={dropdownRef}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowAssigneeDropdown(!showAssigneeDropdown);
                                        if (!showAssigneeDropdown) {
                                            setTimeout(() => document.getElementById('assignee-search-input')?.focus(), 50);
                                        }
                                    }}
                                    className={`nf-task-assignee-trigger ${selectedUsers.length ? 'nf-task-assignee-trigger--selected' : ''} ${showAssigneeDropdown ? 'nf-task-assignee-trigger--open' : ''}`}
                                >
                                    <div className="nf-task-assignee-trigger-content">
                                        <div className="nf-task-assignee-trigger-icon">
                                            {selectedUsers.length > 0 && selectedUsers[0].avatar_url ? (
                                                <div className="nf-task-assignee-trigger-photo" style={{ backgroundImage: `url('${selectedUsers[0].avatar_url}')` }}></div>
                                            ) : (
                                                <span className="material-symbols-outlined nf-task-assignee-group-icon">group</span>
                                            )}
                                        </div>

                                        <span className={`nf-task-assignee-trigger-text ${selectedUsers.length ? 'nf-task-assignee-trigger-text--selected' : ''}`}>
                                            {selectedUsers.length === 0
                                                ? "Selecionar responsáveis..."
                                                : selectedUsers.length <= 2
                                                    ? selectedUsers.map(u => u.full_name?.split(' ')[0]).join(', ')
                                                    : `${selectedUsers.length} selecionados`
                                            }
                                        </span>
                                    </div>
                                    <span className={`material-symbols-outlined nf-task-assignee-chevron ${showAssigneeDropdown ? 'nf-task-assignee-chevron--open' : ''}`}>expand_more</span>
                                </button>

                                {showAssigneeDropdown && (
                                    <div className="nf-task-assignee-menu">
                                        <div className="nf-task-assignee-search-wrap">
                                            <div className="nf-task-assignee-search">
                                                <span className="material-symbols-outlined nf-task-assignee-search-icon">search</span>
                                                <input
                                                    id="assignee-search-input"
                                                    type="text"
                                                    value={assigneeSearch}
                                                    onChange={(e) => setAssigneeSearch(e.target.value)}
                                                    placeholder="Buscar usuário..."
                                                    className="nf-task-assignee-search-input"
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            </div>
                                        </div>

                                        <div className="nf-task-assignee-options">
                                            {filteredUsers.length > 0 ? filteredUsers.map(u => {
                                                const isSelected = assigneeIds.includes(u.id);
                                                return (
                                                    <div
                                                        key={u.id}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setAssigneeIds(prev => isSelected
                                                                ? prev.filter(id => id !== u.id)
                                                                : [...prev, u.id]
                                                            );
                                                        }}
                                                        className={`nf-task-assignee-option ${isSelected ? 'nf-task-assignee-option--selected' : ''}`}
                                                    >
                                                        <div className="nf-task-assignee-option-content">
                                                            <div className={`nf-option-indicator ${isSelected ? 'nf-option-indicator--selected' : ''}`}></div>
                                                            <span className={`material-symbols-outlined nf-task-assignee-option-icon ${isSelected ? 'nf-task-assignee-option-icon--selected' : ''}`}>
                                                                {isSelected ? 'check_box' : 'check_box_outline_blank'}
                                                            </span>

                                                            <div className={`nf-task-assignee-avatar ${isSelected ? 'nf-task-assignee-avatar--selected' : ''}`} style={{ backgroundImage: u.avatar_url ? `url('${u.avatar_url}')` : undefined }}>
                                                                {!u.avatar_url && <span className="nf-task-assignee-avatar-initial">{u.full_name?.charAt(0)}</span>}
                                                            </div>

                                                            <span className="nf-task-assignee-option-name">{u.full_name}</span>
                                                        </div>
                                                        {isSelected && <span className="nf-task-assignee-check material-symbols-outlined">check</span>}
                                                    </div>
                                                );
                                            }) : <div className="nf-task-assignee-empty">
                                                <span className="material-symbols-outlined">person_off</span>
                                                Nenhum usuário encontrado
                                            </div>}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Description - Fills Remaining Space */}
                    <div className="nf-task-form-description-field">
                        <label className="nf-task-form-label">
                            <span className="material-symbols-outlined nf-task-form-label-icon">description</span>
                            Descrição <span className="nf-task-form-required">*</span>
                        </label>
                        <div className="nf-task-form-editor-wrap">
                            <SimpleEditor
                                value={description}
                                onChange={setDescription}
                                placeholder="Descreva os detalhes da tarefa aqui..."
                                onImageUpload={handleEditorImageUpload}
                            />
                        </div>
                    </div>
                </div>

                {/* Footer: Locked to Bottom (Sticky/Fixed behavior) */}
                <div className={`nf-task-form-footer ${isDrawer ? 'nf-task-form-footer--drawer' : ''}`}>
                    {/* Left: Metadata */}
                    <div className="nf-task-form-footer-meta">
                        <div className="nf-task-form-file-picker">
                            <input type="file" multiple className="nf-task-form-file-input" onChange={(e) => e.target.files && setFiles([...files, ...Array.from(e.target.files)])} />
                            <div className={`nf-task-attachment-control ${files.length > 0 ? 'nf-task-attachment-control--active' : ''}`}>
                                <span className="material-symbols-outlined nf-task-form-footer-icon">attach_file</span>
                                <span className="nf-task-form-attachment-label">{files.length > 0 ? `${files.length} Anexos` : 'Anexar'}</span>
                            </div>
                        </div>

                        <div className="nf-task-priority-group">
                            {['low', 'medium', 'high'].map(p => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => setPriority(p.toUpperCase() as any)}
                                    className={`nf-task-priority-option ${priority === p.toUpperCase() ? `nf-task-priority-option--${p}` : ''}`}
                                >
                                    {p === 'low' ? 'Baixa' : p === 'medium' ? 'Média' : 'Alta'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Right: Actions */}
                    <div className="nf-task-form-footer-actions">
                        {taskId && userProfile?.role === 'ADMIN' && (
                            <button
                                type="button"
                                onClick={() => setShowDeleteModal(true)}
                                className="nf-task-form-delete-button"
                            >
                                Excluir
                            </button>
                        )}
                        <button type="button" onClick={() => onClose ? onClose() : navigate('/dashboard')} className="nf-task-form-cancel">
                            Cancelar
                        </button>
                        <button type="submit" disabled={loading} className="nf-btn nf-btn--primary">
                            <span>{taskId ? 'Salvar Edição' : 'Criar Tarefa'}</span>
                            <span className="material-symbols-outlined nf-task-form-footer-icon">arrow_forward</span>
                        </button>
                    </div>
                </div>
            </form>

            <div className="nf-task-form-shortcut">
                Pressione <kbd className="nf-task-shortcut-key">Ctrl</kbd> + <kbd className="nf-task-shortcut-key">Enter</kbd> para enviar rápido
            </div>


            {/* Delete Confirmation Modal */}
            {
                showDeleteModal && (
                    <div className="nf-task-delete-backdrop">
                        <div className="nf-task-delete-modal">
                            <h3 className="nf-task-delete-title">Excluir Tarefa?</h3>
                            <p className="nf-task-delete-copy">
                                Tem certeza que deseja excluir esta tarefa? Esta ação não poderá ser desfeita e removerá todos os dados associados.
                            </p>

                            <div className="nf-task-delete-actions">
                                <button
                                    type="button"
                                    onClick={() => setShowDeleteModal(false)}
                                    className="nf-project-modal-cancel"
                                    disabled={deleting}
                                >
                                    Não, Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDeleteTask}
                                    className="nf-btn nf-btn--danger-solid nf-task-delete-confirm"
                                    disabled={deleting}
                                >
                                    {deleting && <span className="material-symbols-outlined nf-task-form-delete-spinner">progress_activity</span>}
                                    Sim, Excluir
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
        </div>
    );

}
