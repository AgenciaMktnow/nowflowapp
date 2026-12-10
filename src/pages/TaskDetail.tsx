import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { normalizeRichTextForTheme } from '../utils/richText';
import SimpleEditor from '../components/SimpleEditor';
import { Editor } from '@tiptap/react';
import TaskActivityLog from '../components/TaskActivityLog';
import { logActivity } from '../services/activityLogger';
import { taskService } from '../services/task.service';


import { compressImage } from '../utils/imageCompression';
import { boardService, type Column } from '../services/board.service';
import { toast } from 'sonner';
import AttachmentList, { type Attachment } from '../components/AttachmentList';
import Header from '../components/layout/Header/Header';
import EmojiPicker, { Theme } from 'emoji-picker-react';
import { usePermissions } from '../hooks/usePermissions';
import { useCredentialAccess } from '../hooks/useCredentialAccess';
import UserAvatar from '../components/common/UserAvatar';
import ClientCredentialsDrawer from '../components/credentials/ClientCredentialsDrawer';


import type { Board } from '../types/database.types';

const Portal = ({ children }: { children: React.ReactNode }) => {
    return createPortal(children, document.body);
};


type Task = {
    id: string;
    task_number: number;
    title: string;
    description: string;
    status: string;
    column_id?: string; // Added column_id
    priority: string;
    due_date: string;
    created_at: string;
    created_by?: string;
    assignee?: {
        id: string;
        full_name: string;
        email: string;
    };
    creator?: {
        id: string;
        full_name: string;
        email: string;
    };
    tags?: string[];
    attachments?: Attachment[];
    client?: {
        id: string;
        name: string;
    };
    project?: {
        id: string;
        name: string;
        board_id: string;
    };
    workflow?: {
        id: string;
        name: string;
        steps: any[];
    };
    // Consolidated list of assignees
    task_assignees?: {
        completed_at?: string | null;
        user: {
            id: string;
            full_name: string;
            email: string;
            avatar_url?: string;
        }
    }[];
    board_ids?: string[];
    is_continuous?: boolean;
    time_logs?: { duration_seconds: number | null }[];
    total_duration?: number; // <--- NEW FIELD
};

type Comment = {
    id: string;
    content: string;
    created_at: string;
    user: {
        full_name: string;
        email: string;
    };
};

type ChecklistItem = {
    id: string;
    text: string;
    completed: boolean;
};

// ... unused imports like EmojiPicker might be needed later, keeping specific ones if referenced




export default function TaskDetail() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { user, userProfile } = useAuth();
    const { theme } = useTheme();
    const { canAccessClientCredentials } = useCredentialAccess();
    const timerInterval = useRef<number | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const stageMenuRef = useRef<HTMLDivElement>(null);
    const [dropdownPosition, setDropdownPosition] = useState<{ top?: number; bottom?: number; left: number; width: number; maxHeight: number }>({ top: 0, left: 0, width: 0, maxHeight: 300 });
    const [showStageDropdown, setShowStageDropdown] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [credentialsDrawerClient, setCredentialsDrawerClient] = useState<{ id: string; name: string } | null>(null);

    useEffect(() => {
        if (showStageDropdown && triggerRef.current) {
            const rect = triggerRef.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom - 16;
            const spaceAbove = rect.top - 16;
            const openUpwards = spaceBelow < 220 && spaceAbove > spaceBelow;

            setDropdownPosition(
                openUpwards
                    ? {
                        bottom: window.innerHeight - rect.top + 8,
                        left: rect.left,
                        width: rect.width,
                        maxHeight: Math.min(300, Math.max(160, spaceAbove - 8))
                    }
                    : {
                        top: rect.bottom + 8,
                        left: rect.left,
                        width: rect.width,
                        maxHeight: Math.min(300, Math.max(160, spaceBelow - 8))
                    }
            );

            // Close on scroll/resize logic
            const handleScroll = (e: Event) => {
                // Ignore scroll events originating from within the dropdown itself
                const target = e.target as Node | null;
                if (target && stageMenuRef.current?.contains(target)) return;

                setShowStageDropdown(false);
            };

            // Close on click outside
            const handleClickOutside = (e: MouseEvent) => {
                const target = e.target as Node | null;
                if (target && triggerRef.current?.contains(target)) return;
                if (target && stageMenuRef.current?.contains(target)) return;
                setShowStageDropdown(false);
            };

            window.addEventListener('scroll', handleScroll, true);
            window.addEventListener('resize', handleScroll);
            window.addEventListener('mousedown', handleClickOutside);
            return () => {
                window.removeEventListener('scroll', handleScroll, true);
                window.removeEventListener('resize', handleScroll);
                window.removeEventListener('mousedown', handleClickOutside);
            };
        }
    }, [showStageDropdown]);

    const [task, setTask] = useState<Task | null>(null);
    const [editor, setEditor] = useState<Editor | null>(null);


    const [comments, setComments] = useState<Comment[]>([]);
    const [newComment, setNewComment] = useState('');
    const [activeTab, setActiveTab] = useState<'overview' | 'execution' | 'comments' | 'files' | 'history'>('overview');

    const [returnReason, setReturnReason] = useState('');
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const [isDragging, setIsDragging] = useState(false);
    const dragCounter = useRef(0); // Wrapper to prevent flicker on child elements

    // Clone Task State
    const [showCloneModal, setShowCloneModal] = useState(false);
    const [cloneOptions, setCloneOptions] = useState({
        description: true,
        assignees: false,
        attachments: false,
        comments: false,
        client: true,
        project: true,
        flow: true,
        date: true
    });
    const [cloning, setCloning] = useState(false);

    // Time tracking
    const [isTracking, setIsTracking] = useState(false);
    const [elapsedTime, setElapsedTime] = useState(0); // in seconds
    const [historicTime, setHistoricTime] = useState(0); // Total from previous sessions
    const [currentEntryId, setCurrentEntryId] = useState<string | null>(null);

    // Checklist
    const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);

    // Multi-Board State
    const [boards, setBoards] = useState<Board[]>([]);
    const [selectedBoardIds, setSelectedBoardIds] = useState<string[]>([]);

    useEffect(() => {
        if (id) {
            fetchTask();
        }
    }, [id]);

    useEffect(() => {
        if (task) {
            fetchComments();
            // checkActiveTimeEntry is called inside checkHelper which also fetches history
            // checkActiveTimeEntry is called inside checkHelper which also fetches history
            checkTimeData();
            // Extract checklist from description
            if (task.description) {
                const items = extractChecklistFromHtml(task.description);
                setChecklistItems(items);
            }

            // Set selected boards
            if (task.id) { // Ensure we have the UUID
                fetchTaskBoards(task.id);
                fetchAttachments(task.id);
            }
        }
    }, [task]);

    useEffect(() => {
        if (!task?.id) return;

        const refreshTask = () => fetchTask();
        const refreshComments = () => fetchComments();
        const refreshAttachments = () => fetchAttachments(task.id);
        const channel = supabase
            .channel(`task-detail:${task.id}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `id=eq.${task.id}` }, refreshTask)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'task_assignees', filter: `task_id=eq.${task.id}` }, refreshTask)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'task_boards', filter: `task_id=eq.${task.id}` }, refreshTask)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'task_comments', filter: `task_id=eq.${task.id}` }, refreshComments)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'task_attachments', filter: `task_id=eq.${task.id}` }, refreshAttachments)
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [task?.id]);

    // Handle Deep Link Scrolling
    useEffect(() => {
        if (task && searchParams.get('tab') === 'comments') {
            // Short delay to ensure rendering
            setTimeout(() => {
                const element = document.getElementById('comments-section');
                if (element) {
                    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }, 500);
        }
    }, [task, searchParams]);

    // Fetch boards list once
    useEffect(() => {
        const fetchBoards = async () => {
            const { data } = await supabase.from('boards').select('*').order('name');
            if (data) setBoards(data);
        };
        fetchBoards();
    }, []);

    // Fix: Trigger fetchBoardColumns when boards are identified
    useEffect(() => {
        if (selectedBoardIds.length > 0) {
            // Fetch columns for the first linked board to populate the dropdown
            fetchBoardColumns(selectedBoardIds[0]);
        }
    }, [selectedBoardIds]);

    useEffect(() => {
        if (isTracking) {
            timerInterval.current = setInterval(() => {
                setElapsedTime(prev => prev + 1);
            }, 1000);
        } else {
            if (timerInterval.current) {
                clearInterval(timerInterval.current);
            }
        }

        return () => {
            if (timerInterval.current) {
                clearInterval(timerInterval.current);
            }
        };
    }, [isTracking]);

    // Visiblity Change Handler to Re-Sync Timer on Tab Focus
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible' && isTracking) {
                console.log('Tab visible - Resyncing timer...');
                checkActiveTimeEntry();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [isTracking]);

    const fetchComments = async () => {
        if (!task) return;

        const { data, error } = await supabase
            .from('task_comments')
            .select(`
                *,
                user:users(full_name, email, avatar_url)
            `)
            .eq('task_id', task.id)
            .order('created_at', { ascending: true });

        if (!error && data) {
            setComments(data as any);
        }
    };
    const checkActiveTimeEntry = async () => {
        if (!task) return;

        try {
            const { data, error } = await supabase
                .from('time_logs')
                .select('*')
                .eq('task_id', task.id)
                .is('end_time', null)
                .maybeSingle();

            if (!error && data) {
                setCurrentEntryId(data.id);
                setIsTracking(true);
                // Calculate elapsed time
                const startTime = new Date(data.start_time).getTime();
                const now = new Date().getTime();
                setElapsedTime(Math.floor((now - startTime) / 1000));
            }
        } catch (error) {
            // Silently handle - 400 errors are expected when no active timer
            setCurrentEntryId(null);
            setIsTracking(false);
        }
    };


    const checkTimeData = async () => {
        if (!task) return;

        // 1. Fetch Historic Total (sum of all completed logs)
        try {
            const { data: historyData, error: historyError } = await supabase
                .from('time_logs')
                .select('duration_seconds')
                .eq('task_id', task.id)
                .not('end_time', 'is', null);

            if (!historyError && historyData) {
                const total = historyData.reduce((acc, curr) => acc + (curr.duration_seconds || 0), 0);
                setHistoricTime(Math.max(0, total)); // Ensure no negative total in UI state
            }
        } catch (e) {
            console.error('Error fetching time history:', e);
        }

        // 2. Check for Active Entry
        await checkActiveTimeEntry();
    };

    // Dynamic Columns
    const [boardColumns, setBoardColumns] = useState<Column[]>([]);



    const fetchBoardColumns = async (boardId: string) => {
        try {
            const { data } = await boardService.getBoardColumns(boardId);
            if (data) {
                setBoardColumns(data);
            }
        } catch (error) {
            console.error('Error fetching board columns:', error);
        }
    };

    const fetchTaskBoards = async (taskId: string) => {
        const { data } = await supabase.from('task_boards').select('board_id').eq('task_id', taskId);
        if (data) {
            const ids = data.map(d => d.board_id);
            // If no boards (legacy), maybe fallback to project's board? 
            // Logic: If task.project.board_id exists and not in list, maybe should add?
            // For now, raw truth from task_boards.
            if (ids.length === 0 && task?.project?.board_id) {
                setSelectedBoardIds([task.project.board_id]);
            } else {
                setSelectedBoardIds(ids);
            }
        }
    };



    const fetchAttachments = async (taskId: string) => {
        const { data } = await supabase
            .from('task_attachments')
            .select('*')
            .eq('task_id', taskId)
            .order('created_at', { ascending: false });

        if (data) setAttachments(data as any);
    };

    const fetchTask = async () => {

        try {
            const { data, error } = await supabase
                .from('tasks')
                .select(`
                    *,
                    assignee:users!tasks_assignee_id_fkey(id, full_name, email),
                    creator:users!tasks_created_by_fkey(id, full_name, email),
                    client:clients(id, name),
                    project:projects(id, name, board_id),
                    workflow:workflows(id, name, steps),
                    task_assignees(
                        completed_at,
                        user:users(id, full_name, email, avatar_url)
                    ),
                    task_boards(board_id)
                `)
                .eq('task_number', id) // Query by task_number using the URL param
                .single();

            if (error) throw error;

            // Map task_boards to board_ids for compatibility
            const taskWithBoards = {
                ...data,
                board_ids: data.task_boards?.map((tb: any) => tb.board_id) || []
            };

            setTask(taskWithBoards);
        } catch (error) {
            console.error('Error fetching task:', error);
            alert('Erro ao carregar tarefa');
        } finally {
            setLoading(false);
        }
    };

    const handleStartTimer = async () => {
        if (!user || !task) return;
        try {
            const { data, error } = await taskService.startTimer(task.id, user.id);

            if (error) throw error;

            if (data) {
                setCurrentEntryId(data.id);
                setIsTracking(true);
                setElapsedTime(0);
                if (user && task) await logActivity(task.id, user.id, 'TIMER_START', 'iniciou o timer');
            }

            // Auto-update local state since service handles DB
            if (task.status !== 'IN_PROGRESS') {
                setTask(prev => prev ? { ...prev, status: 'IN_PROGRESS' } : null);
            }

        } catch (error: any) {
            console.error('Error starting timer:', error);
            alert(`Erro ao iniciar timer: ${error?.message}`);
        }
    };

    const handlePauseTimer = async () => {
        if (!currentEntryId) return;

        try {
            const { error } = await supabase
                .from('time_logs')
                .update({
                    end_time: new Date().toISOString(),
                    duration_seconds: elapsedTime
                })
                .eq('id', currentEntryId);

            if (error) throw error;

            // Update status to WAITING_CLIENT (Paused)
            if (task) {
                const { error: statusError } = await supabase
                    .from('tasks')
                    .update({ status: 'WAITING_CLIENT' })
                    .eq('id', task.id);

                if (!statusError) {
                    setTask(prev => prev ? { ...prev, status: 'WAITING_CLIENT' } : null);
                }
            }

            setIsTracking(false);
            setCurrentEntryId(null);

            // Update local state to reflect new history without refetching
            setHistoricTime(prev => prev + elapsedTime);
            setElapsedTime(0);
            if (user && task) await logActivity(task.id, user.id, 'TIMER_STOP', 'pausou o timer');
        } catch (error: any) {
            console.error('Error pausing timer:', error);
            alert(`Erro ao pausar timer: ${error?.message}`);
        }
    };

    const [showManualTimeModal, setShowManualTimeModal] = useState(false);
    const [manualOperation, setManualOperation] = useState<'ADD' | 'SUBTRACT'>('ADD');
    const [manualHours, setManualHours] = useState('');
    const [manualMinutes, setManualMinutes] = useState('');
    const [manualDescription, setManualDescription] = useState('');

    const handleStopTimer = async () => {
        if (!currentEntryId) return;

        try {
            const { error } = await supabase
                .from('time_logs')
                .update({
                    end_time: new Date().toISOString(),
                    duration_seconds: elapsedTime
                })
                .eq('id', currentEntryId);

            if (error) throw error;

            setIsTracking(false);
            setCurrentEntryId(null);
            setHistoricTime(prev => prev + elapsedTime);
            setElapsedTime(0);
            if (user && task) await logActivity(task.id, user.id, 'TIMER_STOP', 'parou o timer');
        } catch (error: any) {
            console.error('Error stopping timer:', error);
            alert(`Erro ao parar timer: ${error?.message}`);
        }
    };

    const handleSubmitManualTime = async () => {
        if (!manualHours && !manualMinutes) return;
        const h = parseInt(manualHours || '0');
        const m = parseInt(manualMinutes || '0');
        let totalSeconds = (h * 3600) + (m * 60);

        if (totalSeconds <= 0) {
            alert('Por favor, informe um tempo válido.');
            return;
        }

        let finalDescription = manualDescription;


        // Validation for Subtraction
        if (manualOperation === 'SUBTRACT') {
            const currentTotal = task?.total_duration ?? (historicTime + elapsedTime); // Use total_duration source of truth
            if (totalSeconds > currentTotal) {
                alert(`Saldo insuficiente (${formatTime(currentTotal).hours}h ${formatTime(currentTotal).minutes}m). Não é possível remover este valor.`);
                return;
            }
            totalSeconds = -totalSeconds; // Negative value
            finalDescription = `[AJUSTE NEGATIVO]: ${manualDescription}`;
        }

        try {
            const { error } = await supabase
                .from('time_logs')
                .insert([{
                    task_id: task?.id,
                    user_id: user?.id,
                    start_time: new Date().toISOString(),
                    end_time: new Date().toISOString(),
                    duration_seconds: totalSeconds,
                    is_manual: true,
                    entry_category: 'MANUAL_ADJUSTMENT',
                    description: finalDescription
                }]);

            if (error) throw error;

            // Safe update for historic time, preventing UI negative drift if something weird happens, 
            // though validation above should catch it.
            setHistoricTime(prev => Math.max(0, prev + totalSeconds));

            setShowManualTimeModal(false);
            setManualHours('');
            setManualMinutes('');
            setManualDescription('');
            setManualOperation('ADD'); // Reset default

            const actionText = manualOperation === 'ADD' ? `lançou manualmente` : `pagou/removeu manualmente`;
            if (user && task) await logActivity(task.id, user.id, 'MANUAL_TIME', `${actionText} ${h}h ${m}m`);
            alert('Horas ajustadas com sucesso!');

            // --- AUDIT LOG COMMENT ---
            if (user && task) {
                const actionVerb = manualOperation === 'ADD' ? 'adicionou' : 'removeu';
                const actorName = userProfile?.full_name || user?.email || 'Usuário';
                const auditContent = `[SISTEMA]: **${actorName}** ${actionVerb} manualmente **${h}h ${m}m**. Motivo: *${manualDescription}*`;

                const { data: newAuditComment, error: auditError } = await supabase
                    .from('task_comments')
                    .insert([{
                        task_id: task.id,
                        user_id: user.id,
                        content: auditContent
                    }])
                    .select('*, user:users(full_name, email, avatar_url)')
                    .single();

                if (!auditError && newAuditComment) {
                    setComments(prev => [...prev, newAuditComment]);
                }
            }
            // -------------------------

        } catch (error: any) {
            console.error('Error adding manual time:', error);
            alert(`Erro ao lançar horas: ${error.message}`);
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && editor) {
            try {
                toast.loading('Otimizando e enviando imagem...');
                const url = await handleCommentImageUpload(file);
                editor.chain().focus().setImage({ src: url }).run();
                toast.dismiss();
                toast.success('Imagem otimizada e anexada!');
            } catch (error: any) {
                toast.dismiss();
                console.error('Erro no handleFileChange:', error);
                toast.error(`Erro ao enviar imagem: ${error.message || 'Erro desconhecido'}`);
            }
        }
        // Reset input
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleCommentImageUpload = async (file: File): Promise<string> => {
        try {
            console.log('Original File:', file.name, file.size);

            // Compress Image
            const compressedFile = await compressImage(file);
            console.log('Compressed File:', compressedFile.name, compressedFile.size);

            const fileExt = compressedFile.name.split('.').pop();
            const fileName = `${Math.random().toString(36).substring(2)}_${Date.now()}.${fileExt}`;
            const filePath = `comment_images/${fileName}`;

            console.log('Destino do upload:', filePath);

            const { error: uploadError } = await supabase.storage
                .from('task-attachments')
                .upload(filePath, compressedFile);

            if (uploadError) {
                console.error('Supabase Upload Error:', uploadError);
                throw uploadError;
            }

            console.log('Upload concluído, buscando URL pública...');

            const { data: { publicUrl } } = supabase.storage
                .from('task-attachments')
                .getPublicUrl(filePath);

            return publicUrl;

        } catch (error: any) {
            console.error('Erro detalhado no handleCommentImageUpload:', error);
            throw error;
        }
    };


    // --- DRAG AND DROP LOGIC ---
    const handleDragEnter = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter.current++;
        if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
            setIsDragging(true);
        }
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter.current--;
        if (dragCounter.current === 0) {
            setIsDragging(false);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
    };

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        dragCounter.current = 0;

        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) {
            await handleFileUpload(files);
        }
    };

    const { getLimit } = usePermissions();
    // ...

    const handleFileUpload = async (files: File[]) => {
        if (!task || !user) return;

        // 0. Check Storage Limit
        if (userProfile?.organization?.id) {
            const limitMb = getLimit('storage_limit_mb');
            if (typeof limitMb === 'number') {
                const currentUsageMb = await taskService.getOrganizationStorageUsage(userProfile.organization.id);
                const newFilesSizeMb = files.reduce((acc, f) => acc + f.size, 0) / (1024 * 1024);

                if (currentUsageMb + newFilesSizeMb > limitMb) {
                    toast.error(`Limite de armazenamento excedido (${limitMb}MB). Atualize seu plano.`);
                    return;
                }
            }
        }

        setUploading(true);
        const toastId = toast.loading(`Enviando ${files.length} arquivo(s)...`);

        try {
            for (const file of files) {
                // 1. Validate size (max 50MB)
                if (file.size > 50 * 1024 * 1024) {
                    toast.error(`Arquivo ${file.name} muito grande (max 50MB)`);
                    continue;
                }

                const fileExt = file.name.split('.').pop();
                const fileName = `${task.id}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

                // 2. Upload to Storage
                const { error: uploadError } = await supabase.storage
                    .from('task-attachments')
                    .upload(fileName, file);

                if (uploadError) throw uploadError;

                // 3. Insert into Database
                const { error: dbError } = await supabase
                    .from('task_attachments') // Fixed table name
                    .insert([{
                        task_id: task.id,
                        user_id: user.id,
                        name: file.name,
                        size: file.size,
                        type: file.type,
                        path: fileName
                    }]);

                if (dbError) throw dbError;

                // Add Activity Log
                await logActivity(task.id, user.id, 'ATTACHMENT_ADD', `anexou o arquivo: ${file.name}`);
            }

            toast.success('Arquivos enviados com sucesso!', { id: toastId });
            fetchAttachments(task.id);

        } catch (error: any) {
            console.error('Upload error:', error);
            toast.error(`Erro ao enviar: ${error.message}`, { id: toastId });
        } finally {
            setUploading(false);
        }
    };

    const handleDeleteAttachment = async (attachmentId: string) => {
        if (!task || !confirm('Tem certeza que deseja excluir este anexo?')) return;

        try {
            const attachment = attachments.find(a => a.id === attachmentId);
            if (!attachment) return;

            // 1. Delete from Storage
            const { error: storageError } = await supabase.storage
                .from('task-attachments')
                .remove([attachment.path]);

            if (storageError) console.error('Storage delete error (might be okay if db only):', storageError);

            // 2. Delete from DB
            const { error: dbError } = await supabase
                .from('task_attachments')
                .delete()
                .eq('id', attachmentId);

            if (dbError) throw dbError;

            setAttachments(prev => prev.filter(a => a.id !== attachmentId));
            toast.success('Anexo removido.');

        } catch (error) {
            console.error('Delete attachment error:', error);
            toast.error('Erro ao excluir anexo.');
        }
    };



    const handleAddComment = async () => {
        if (!newComment.trim() || !task) return;

        setSubmitting(true);

        try {
            const { data, error } = await supabase
                .from('task_comments')
                .insert([{
                    task_id: task.id,
                    user_id: user?.id,
                    content: newComment,
                    mentions: extractMentionsFromContent(editor?.getJSON())
                }])
                .select(`
                    *,
                    user:users(full_name, email)
                `)
                .single();

            if (error) throw error;

            setComments([...comments, data]);
            setNewComment('');

            // Notification is now handled by database triggers automatically
        } catch (error: any) {
            console.error('Error adding comment:', error);
            alert(`Erro ao adicionar comentário: ${error?.message}`);
        } finally {
            setSubmitting(false);
        }
    };

    const extractMentionsFromContent = (json: any): string[] => {
        const mentions: string[] = [];

        const traverse = (node: any) => {
            if (node.type === 'mention' && node.attrs?.id) {
                mentions.push(node.attrs.id);
            }
            if (node.content && Array.isArray(node.content)) {
                node.content.forEach((child: any) => traverse(child));
            }
        };

        if (json) traverse(json);
        // Deduplicate
        return Array.from(new Set(mentions));
    };

    const extractChecklistFromHtml = (htmlContent: string): ChecklistItem[] => {
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlContent, 'text/html');
        const tasks = doc.querySelectorAll('ul[data-type="taskList"] li');

        return Array.from(tasks).map((li, index) => {
            // Tiptap stores checked state in data-checked or sometimes just checks the input inside.
            // Standard Tiptap task item structure: <li data-type="taskItem" data-checked="true|false">...</li>
            const isChecked = li.getAttribute('data-checked') === 'true';
            const text = li.textContent?.trim() || '';
            // Use index as ID for now since Tiptap doesn't enforce IDs on list items by default
            return { id: `item-${index}`, text, completed: isChecked };
        });
    };

    const handleToggleChecklistItem = async (itemId: string) => {
        if (!task) return;

        // 1. Optimistic Update
        const updatedItems = checklistItems.map(item =>
            item.id === itemId ? { ...item, completed: !item.completed } : item
        );
        setChecklistItems(updatedItems);

        // 2. Parse HTML and Update Source of Truth
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(task.description, 'text/html');
            const tasks = doc.querySelectorAll('ul[data-type="taskList"] li');

            const indexStr = itemId.replace('item-', '');
            const index = parseInt(indexStr);

            if (tasks[index]) {
                const currentChecked = tasks[index].getAttribute('data-checked') === 'true';
                tasks[index].setAttribute('data-checked', String(!currentChecked));

                // Also update the input checkbox if it exists inside (Tiptap structure)
                const checkbox = tasks[index].querySelector('input[type="checkbox"]');
                if (checkbox) {
                    if (!currentChecked) {
                        checkbox.setAttribute('checked', 'checked');
                    } else {
                        checkbox.removeAttribute('checked');
                    }
                }

                // Serialize back to HTML
                const newDescription = doc.body.innerHTML;

                // 3. Save to Database
                const { error } = await supabase
                    .from('tasks')
                    .update({ description: newDescription })
                    .eq('id', task.id);

                if (error) throw error;

                // Update local task state silently to ignore re-extraction or prevent conflict
                setTask(prev => prev ? { ...prev, description: newDescription } : null);
            }

        } catch (error) {
            console.error('Error syncing checklist:', error);
            // Revert on error
            setChecklistItems(checklistItems);
            alert('Erro ao sincronizar checklist.');
        }
    };





    const handleCompleteTask = async () => {
        if (!task) return;

        try {
            const updates: any = { 
                status: 'DONE',
                completed_at: new Date().toISOString()
            };

            // Find corresponding column for 'DONE'
            const doneColumn = boardColumns.find(c => c.statuses.includes('DONE'));
            if (doneColumn) {
                updates.column_id = doneColumn.id;
            }

            // "Handover Logic": If creator exists and is different from current assignee, return to creator
            if (task.creator && task.creator.id !== user?.id) {
                updates.assignee_id = task.creator.id;
            }

            const { error } = await supabase
                .from('tasks')
                .update(updates)
                .eq('id', task.id);

            if (error) throw error;

            // Stop timer if running
            if (isTracking) {
                await handleStopTimer();
            }

            // Optional: Add comment about completion handover
            if (task.creator && task.creator.id !== user?.id) {
                await supabase.from('task_comments').insert([{
                    task_id: task.id,
                    user_id: user?.id,
                    content: `✅ **Tarefa Concluída** devolvida para ${task.creator.full_name} para conferência.`
                }]);
            }

            if (user?.id) {
                if (task.creator && task.creator.id !== user.id) {
                    await logActivity(id!, user.id, 'HANDOVER', 'concluiu e devolveu a tarefa para o criador');
                } else {
                    await logActivity(id!, user.id, 'STATUS_CHANGE', 'marcou a tarefa como concluída');
                }
            }

            alert('✅ Tarefa concluída com sucesso!');
            navigate('/dashboard');
        } catch (error: any) {
            console.error('Error completing task:', error);
            alert(`Erro ao concluir tarefa: ${error?.message}`);
        }
    };

    const handleReopenTask = async () => {
        if (!task || !confirm('Deseja realmente reabrir esta tarefa? As entregas individuais serão resetadas.')) return;

        try {
            const { error } = await supabase.rpc('reopen_task', { p_task_id: task.id });
            if (error) throw error;

            toast.success('Tarefa reaberta com sucesso!');
            fetchTask(); // Refresh to see status change
        } catch (error: any) {
            console.error('Error reopening task:', error);
            toast.error(`Erro ao reabrir: ${error.message}`);
        }
    };

    const handleToggleMyPart = async () => {
        if (!task || !user) return;

        try {
            const { data, error } = await supabase.rpc('toggle_task_assignee_completion', { p_task_id: task.id });
            if (error) throw error;

            const result = data as any;
            if (result.status === 'DONE') {
                toast.success('🎉 Tarefa concluída! Todos entregaram suas partes.');
            } else {
                // Check local toggle status
                // Note: We need to refetch to get accurate state, but for instant feedback:
                const isCompleted = task.task_assignees?.find(ta => ta.user.id === user.id)?.completed_at;
                if (isCompleted) {
                    toast.info('Entrega cancelada.'); // Logic seems inverted? No, if it WAS completed, RPC toggled to NULL (cancel). 
                    // Wait, if LOCAL is completed, RPC just toggled it OFF.
                    // But RPC returns stats, not new boolean. 
                    // Safe beat: "Status atualizado". Or FetchTask.
                } else {
                    toast.success('Sua parte foi entregue! 👍');
                }
            }
            fetchTask();
        } catch (error: any) {
            console.error('Error toggling part:', error);
            toast.error(`Erro ao entregar parte: ${error.message}`);
        }
    };

    const handleUpdateStatus = async (newStatus: string, newColumnId: string) => {
        if (!task) return;

        // Ensure we never send 'TODO' unless it's the actual status
        if (!newStatus) {
            toast.error('Status inválido para update');
            return;
        }

        try {
            const updates: any = { status: newStatus };

            if (newColumnId) updates.column_id = newColumnId;

            // salvar completed_at se for DONE
            if (newStatus === 'DONE') {
                updates.completed_at = new Date().toISOString();
            } else {
                updates.completed_at = null;
            }
            
            const { data, error } = await supabase
                .from('tasks')
                .update(updates)
                .eq('id', task.id)
                .select(); // Added .select() to verify RLS

            if (error) throw error;



            // Update local state IMMEDIATELY with database response
            if (data && data.length > 0) {
                console.log('UI Refresh - Nova Coluna:', newColumnId);
                setTask(prev => {
                    if (!prev) return null;
                    return {
                        ...prev,
                        ...data[0], // Merge actual database response
                        status: newStatus,
                        column_id: newColumnId
                    };
                });
            } else {
                // Fallback if select() didn't return data
                setTask(prev => {
                    if (!prev) return null;
                    return { ...prev, status: newStatus, column_id: newColumnId };
                });
            }

            setShowStageDropdown(false);

            // Log activity
            // Trigger handles STATUS_CHANGE log automatically

            // Dispatch event to refresh Kanban board
            // Dispatch event to refresh Kanban board
            window.dispatchEvent(new Event('taskUpdated'));

            toast.success('Status atualizado com sucesso!');

        } catch (error: any) {
            console.error('❌ Error updating status:', error);
            toast.error(`Erro ao atualizar status: ${error.message}`);
        }
    };



    const handleReturnTask = async () => {
        if (!task || !task.creator) {
            alert('Não foi possível identificar o criador da tarefa.');
            return;
        }

        if (!returnReason.trim()) {
            alert('Por favor, informe o motivo da devolução.');
            return;
        }

        if (!confirm(`Deseja devolver esta tarefa para ${task.creator.full_name || 'o criador'}?`)) return;

        try {
            // 1. Add comment with reason
            const { error: commentError } = await supabase
                .from('task_comments')
                .insert([{
                    task_id: task.id,
                    user_id: user?.id,
                    content: `🔄 **Tarefa Devolvida**\n\nMotivo: ${returnReason}`
                }]);

            if (commentError) throw commentError;

            // 2. Update task assignee to creator and status to WAITING_CLIENT (Devolution)
            const { error: taskError } = await supabase
                .from('tasks')
                .update({
                    assignee_id: task.creator.id,
                    status: 'WAITING_CLIENT'
                })
                .eq('id', task.id);

            if (taskError) throw taskError;

            if (user && task) await logActivity(task.id, user.id, 'RETURN_TASK', 'devolveu a tarefa', { reason: returnReason });
            alert(`Tarefa devolvida para ${task.creator.full_name} com sucesso!`);
            navigate('/dashboard');

        } catch (error: any) {
            console.error('Error returning task:', error);
            alert(`Erro ao devolver tarefa: ${error?.message}`);
        }
    };




    const handleCloneTask = async () => {
        if (!task) return;
        setShowCloneModal(true);
    };

    const handleCloneConfirm = async () => {
        if (!task) return;
        setCloning(true);

        try {
            // 1. Prepare Base Data
            const cloneData: any = {
                title: `${task.title} (Cópia)`,
                priority: task.priority,
                created_by: user?.id,
                organization_id: userProfile?.organization_id // FIX: Inject Organization ID
                // tags: task.tags // REMOVED: Column does not exist
                // updated_at removed to let DB handle defaults and avoid schema cache errors
            };

            // Handle Granular Options
            if (cloneOptions.description) {
                cloneData.description = task.description;
            }

            if (cloneOptions.client) {
                cloneData.client_id = task.client?.id;
            }

            if (cloneOptions.project) {
                cloneData.project_id = task.project?.id;
            }

            if (cloneOptions.flow) {
                cloneData.workflow_id = task.workflow?.id;
                cloneData.status = task.status;
            } else {
                cloneData.status = 'BACKLOG';
            }

            if (cloneOptions.date && task.due_date) {
                cloneData.due_date = task.due_date;
            } else {
                cloneData.due_date = null;
            }

            // Assignees
            if (cloneOptions.assignees && task.assignee?.id) {
                cloneData.assignee_id = task.assignee.id;
            }

            // Attachments (Logic moved to post-insert for correct table handling)
            // if (cloneOptions.attachments...) { ... } // REMOVED: Cannot insert into tasks table

            // 2. Insert New Task
            const { data: newTask, error } = await supabase
                .from('tasks')
                .insert([cloneData])
                .select()
                .single();

            if (error) throw error;
            if (!newTask) throw new Error('Falha ao criar tarefa.');

            // 3. Insert Relations

            // 3a. Boards
            const boardsToLink = task.board_ids || (task.project?.board_id ? [task.project.board_id] : []);
            if (boardsToLink.length > 0) {
                const boardRows = boardsToLink.map((bid: string) => ({
                    task_id: newTask.id,
                    board_id: bid
                }));
                await supabase.from('task_boards').insert(boardRows);
            }

            // 3x. Attachments (Correct Table)
            if (cloneOptions.attachments && task.attachments && task.attachments.length > 0) {
                // We need to fetch full attachment details if they aren't fully in task object, 
                // but assuming task.attachments from fetchTask contains path/name/size/type.
                // If not, we should query task_attachments. 
                // Based on fetchTask, attachments are from task_attachments select *.
                const attachmentRows = task.attachments.map((att: any) => ({
                    task_id: newTask.id,
                    user_id: user?.id,
                    name: att.name,
                    size: att.size,
                    type: att.type,
                    path: att.path // Share file path
                }));

                if (attachmentRows.length > 0) {
                    await supabase.from('task_attachments').insert(attachmentRows);
                }
            }

            // 3b. Assignees (Many-to-Many)
            if (cloneOptions.assignees && task.task_assignees && task.task_assignees.length > 0) {
                // Map based on inspected structure: usually ta.user_id if nested from select(..., task_assignees(user_id))
                // or ta.user.id if nested select(..., task_assignees(user:users(id)))
                // TaskDetail uses assignees.map(a => a.user.full_name) so structure is likely { user: { id, ... } }.
                // We need just user_id for insert.
                const realAssigneeRows = task.task_assignees.map((ta: any) => ({
                    task_id: newTask.id,
                    user_id: ta.user?.id || ta.user_id // safe fallback
                })).filter((row: any) => row.user_id);

                if (realAssigneeRows.length > 0) {
                    await supabase.from('task_assignees').insert(realAssigneeRows);
                }
            }

            // 3c. Comments (If selected)
            if (cloneOptions.comments) {
                const { data: originalComments } = await supabase
                    .from('task_comments')
                    .select('*')
                    .eq('task_id', task.id)
                    .order('created_at', { ascending: true });

                if (originalComments && originalComments.length > 0) {
                    const commentRows = originalComments.map(c => ({
                        task_id: newTask.id,
                        user_id: c.user_id,
                        content: c.content,
                        created_at: c.created_at, // Preserve history
                    }));
                    await supabase.from('task_comments').insert(commentRows);
                }
            }

            // 4. System Comment
            await supabase.from('task_comments').insert([{
                task_id: newTask.id,
                user_id: user?.id,
                content: `🔄 **Tarefa Clonada**\n\nEsta tarefa foi originada a partir da tarefa #${task.task_number}.`
            }]);

            toast.success('Tarefa clonada com sucesso!');
            setShowCloneModal(false);

            // 5. Navigate to EDIT (Edit route is /tasks/:task_number/edit based on handleEditTask)
            navigate(`/tasks/${newTask.task_number}/edit`);

        } catch (error: any) {
            console.error('Error cloning task:', error);
            toast.error(`Erro ao clonar: ${error.message}`);
        } finally {
            setCloning(false);
        }
    };





    const handleEditTask = () => {
        if (task) {
            navigate(`/tasks/${task.task_number}/edit`);
        }
    };

    const handleDeleteTask = async () => {
        if (!task || !confirm('Tem certeza que deseja excluir esta tarefa permanentemente? Esta ação não pode ser desfeita.')) return;

        try {
            const { error } = await supabase
                .from('tasks')
                .delete()
                .eq('id', task.id);

            if (error) throw error;

            toast.success('Tarefa excluída com sucesso.');
            navigate('/queue');
        } catch (error: any) {
            console.error('Error deleting task:', error);
            toast.error(`Erro ao excluir tarefa: ${error.message}`);
        }
    };



    // Helper for formatting time (re-use existing or ensure it matches design requirements)
    const formatTime = (seconds: number) => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;
        return {
            hours: hours.toString().padStart(2, '0'),
            minutes: minutes.toString().padStart(2, '0'),
            seconds: secs.toString().padStart(2, '0')
        };
    };

    const formatDate = (taskData: any) => {
        if (!taskData.due_date) {
            return taskData.is_continuous ? 'Tarefa Contínua' : 'Sem Prazo';
        }
        // Fix Timezone Off-by-One Error:
        // Parse date parts manually to avoid browser timezone shift (UTC midnight -> Local previous day)
        const datePart = taskData.due_date.split('T')[0];
        const [year, month, day] = datePart.split('-').map(Number);
        const date = new Date(year, month - 1, day);

        return date.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: 'long',
            year: 'numeric'
        });
    };

    const formatDateTime = (date: string) => {
        const d = new Date(date);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        const dateStr = d.toLocaleDateString('pt-BR');
        const todayStr = today.toLocaleDateString('pt-BR');
        const yesterdayStr = yesterday.toLocaleDateString('pt-BR');

        let prefix = '';
        if (dateStr === todayStr) prefix = 'Hoje';
        else if (dateStr === yesterdayStr) prefix = 'Ontem';
        else prefix = dateStr;

        const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        return `${prefix}, ${time}`;
    };

    const completedCount = checklistItems.filter(item => item.completed).length;
    const completionPercentage = checklistItems.length > 0 ? Math.round((completedCount / checklistItems.length) * 100) : 0;

    // Display total time = Historic + Current Elapsed
    const time = formatTime(historicTime + elapsedTime);

    // Workflow Logic
    // Workflow Logic
    const workflowConfigured = !!task?.workflow?.steps && task.workflow.steps.length > 0;

    // Calculate next column based on Workflow Steps if configured, otherwise fallback to Kanban order (or null if strictly workflow based)
    // User requested strict adherence to workflow settings if available.
    let nextColumn = null;

    if (workflowConfigured && task?.workflow?.steps) {
        // Find current step index in the workflow
        // We match based on column ID if possible, or fallback to Title/Status match
        // task.column_id is the source of truth for location.
        // We assume workflow steps map to columns by NAME.
        const currentColumnTitle = boardColumns.find(c => c.id === task.column_id)?.title;

        if (currentColumnTitle) {
            const currentStepIndex = task.workflow.steps.findIndex((s: any) => s.name.toLowerCase() === currentColumnTitle.toLowerCase());

            if (currentStepIndex !== -1 && currentStepIndex < task.workflow.steps.length - 1) {
                const nextStepName = task.workflow.steps[currentStepIndex + 1].name;
                nextColumn = boardColumns.find(c => c.title.toLowerCase() === nextStepName.toLowerCase());
            }
        }
    } else {
        // Fallback: Logic based simply on visual order of columns in the Board
        const currentColumnIndex = boardColumns.findIndex(c => c.id === task?.column_id);
        nextColumn = currentColumnIndex >= 0 && currentColumnIndex < boardColumns.length - 1 ? boardColumns[currentColumnIndex + 1] : null;
    }

    // Mock attachments for UI demo removed - using real data now


    if (loading) {
        return (
            <div className="nf-td-state">
                <div className="nf-td-state-message nf-td-state-message--loading">Carregando detalhes da tarefa...</div>
            </div>
        );
    }

    if (!task) {
        return (
            <div className="nf-td-state nf-td-state--missing">
                <div className="nf-td-state-message">Tarefa não encontrada</div>
                <button onClick={() => navigate('/dashboard')} className="nf-td-state-link">Voltar ao Dashboard</button>
            </div>
        );
    }

    return (
        <div
            className="nf-td-page"
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
        >
            {isDragging && (
                <div className="nf-td-drop-overlay">
                    <div className="nf-td-drop-panel">
                        <span className="material-symbols-outlined nf-td-drop-icon">cloud_upload</span>
                        <h3 className="nf-td-drop-title">Solte os arquivos para anexar</h3>
                    </div>
                </div>
            )}
            {/* Header */}
            <Header
                title="Detalhes da Tarefa"
            />

            <main className="nf-td-container">
                <div className="nf-td-breadcrumb">
                    {task.client && (
                        <div className="nf-td-breadcrumb-client">
                            <span className="material-symbols-outlined">domain</span>
                            <span>{task.client.name}</span>
                        </div>
                    )}
                    {(() => {
                        const resolvedClientId = task.client?.id || (task as { client_id?: string }).client_id || (task.project as { client_id?: string } | undefined)?.client_id;
                        if (!resolvedClientId || !canAccessClientCredentials(resolvedClientId)) return null;
                        return (
                            <button
                                type="button"
                                onClick={() => setCredentialsDrawerClient({ id: resolvedClientId, name: task.client?.name || 'Cliente' })}
                                className="nf-td-credentials-link"
                                title={`Abrir credenciais de ${task.client?.name || 'cliente'}`}
                            >
                                <span className="material-symbols-outlined">vpn_key</span>
                                <span>Credenciais</span>
                            </button>
                        );
                    })()}
                    {task.project && (
                        <>
                            <span className="nf-td-breadcrumb-separator">/</span>
                            <a className="nf-td-breadcrumb-link" onClick={() => navigate(`/kanban`)}>
                                <span className="material-symbols-outlined nf-td-icon--md">folder</span>
                                {task.project.name}
                            </a>
                        </>
                    )}
                    <span className="nf-td-breadcrumb-separator">/</span>
                    <span className="nf-td-breadcrumb-current">{task.title}</span>
                </div>

                <div className="nf-td-layout">
                    <div className="nf-td-main">
                        {/* Task Header Info - Compact */}
                        <div className="nf-td-task-header">
                            <div className="nf-td-task-meta">
                                <div className="nf-td-task-meta-line">
                                    <span className="nf-td-task-number">#{task.task_number}</span>
                                    <span>•</span>
                                    <span>{task.creator?.full_name || 'Sistema'}</span>
                                </div>
                            </div>
                            <div className="nf-td-header-row">
                                <div className="nf-td-heading-content">
                                    <h1 className="nf-td-title">{task.title}</h1>
                                    <div className="nf-td-tags">
                                        <span className={`nf-td-priority nf-td-priority--${task.priority === 'HIGH' ? 'high' : task.priority === 'MEDIUM' ? 'medium' : 'low'}`}>
                                            <span className="material-symbols-outlined nf-td-icon--sm">priority_high</span>
                                            {task.priority === 'HIGH' ? 'Alta' : task.priority === 'MEDIUM' ? 'Média' : 'Baixa'}
                                        </span>
                                        <span className="nf-td-meta-chip">
                                            <span className="material-symbols-outlined">{task.due_date ? 'calendar_today' : (task.is_continuous ? 'all_inclusive' : 'warning')}</span>
                                            {formatDate(task)}
                                        </span>
                                        {task.workflow && (
                                            <span className="nf-td-meta-chip nf-td-meta-chip--workflow">
                                                <span className="material-symbols-outlined">view_kanban</span>
                                                {task.workflow.name}
                                            </span>
                                        )}
                                        {task.tags?.map(tag => (
                                            <span key={tag} className="nf-td-meta-chip">
                                                <span className="material-symbols-outlined">tag</span> {tag}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div className="nf-td-header-actions">
                                    <button
                                        onClick={handleEditTask}
                                        className="nf-td-header-action"
                                    >
                                        <span className="material-symbols-outlined">edit</span>
                                        Editar
                                    </button>
                                    <button
                                        onClick={handleCloneTask}
                                        className="nf-td-header-action"
                                    >
                                        <span className="material-symbols-outlined">content_copy</span>
                                        Clonar
                                    </button>

                                    {user && (
                                        (userProfile?.role === 'ADMIN') ||
                                        (userProfile?.role === 'MANAGER' && task?.created_by === user.id)
                                    ) && (
                                            <button
                                                onClick={handleDeleteTask}
                                                className="nf-td-header-action nf-td-header-action--danger"
                                            >
                                                <span className="material-symbols-outlined">delete</span>
                                                Excluir
                                            </button>
                                        )}
                                </div>
                            </div>
                        </div>

                        <div className="nf-td-tabs">
                            {[
                                { id: 'overview', label: 'Visão Geral', icon: 'description' },
                                { id: 'execution', label: 'Checklist', icon: 'checklist', badge: checklistItems.filter(i => !i.completed).length || null },
                                { id: 'comments', label: 'Comentários', icon: 'chat', badge: comments.length },
                                { id: 'files', label: 'Arquivos', icon: 'attach_file', badge: attachments.length },
                                { id: 'history', label: 'Histórico', icon: 'history' },
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id as any)}
                                    className={`nf-td-tab ${activeTab === tab.id ? 'nf-td-tab--active' : ''}`}
                                >
                                    <span className="material-symbols-outlined">
                                        {tab.icon}
                                    </span>
                                    {tab.label}
                                    {tab.badge ? (
                                        <span className="nf-td-tab-badge">
                                            {tab.badge}
                                        </span>
                                    ) : null}
                                </button>
                            ))}
                        </div>

                        {/* UNIFIED CONTENT CONTAINER */}
                        <div className="nf-td-tab-panel">

                            {/* TAB CONTENT - OVERVIEW */}
                            {activeTab === 'overview' && (
                                <div className="nf-td-content-section">
                                    <h3 className="nf-td-section-title">
                                        <span className="material-symbols-outlined">description</span>
                                        Descrição
                                    </h3>
                                    <div
                                        className="nf-rich-text nf-rich-text--description"
                                        dangerouslySetInnerHTML={{
                                            __html: (() => {
                                                const html = task.description || '';
                                                if (!html) return '<p class="nf-rich-text-empty">Sem descrição.</p>';
                                                return normalizeRichTextForTheme(html, theme, { stripTaskLists: true });
                                            })()
                                        }}
                                    />
                                </div>
                            )}

                            {/* TAB CONTENT - FILES */}
                            {activeTab === 'files' && (
                                <div className="nf-td-content-section">
                                    <div className="nf-td-section-header">
                                        <h3 className="nf-td-section-title">
                                            <span className="material-symbols-outlined">attach_file</span>
                                            Arquivos & Anexos
                                        </h3>
                                        <label className={`nf-td-upload-button ${uploading ? 'nf-td-upload-button--disabled' : ''}`}>
                                            <span className="material-symbols-outlined">add_circle</span>
                                            {uploading ? 'Enviando...' : 'Adicionar'}
                                            <input
                                                type="file"
                                                multiple
                                                className="nf-td-visually-hidden"
                                                disabled={uploading}
                                                onChange={(e) => {
                                                    if (e.target.files) handleFileUpload(Array.from(e.target.files));
                                                }}
                                            />
                                        </label>
                                    </div>

                                    <AttachmentList
                                        attachments={attachments}
                                        onDelete={handleDeleteAttachment}
                                        currentUser={user ? { id: user.id, role: userProfile?.role || 'MEMBER' } : null}
                                    />

                                    {attachments.length === 0 && (
                                        <div className="nf-td-empty-attachments">
                                            <span className="material-symbols-outlined nf-td-empty-icon">cloud_upload</span>
                                            <p className="nf-td-empty-title">Nenhum arquivo anexado</p>
                                            <p className="nf-td-empty-copy">Clique em "Adicionar" para enviar documentos.</p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB CONTENT - EXECUTION */}
                            {activeTab === 'execution' && (
                                <div className="nf-td-content-section">
                                    <div className="nf-td-section-header">
                                        <h3 className="nf-td-section-title">
                                            <span className="material-symbols-outlined">checklist</span>
                                            Checklist
                                        </h3>
                                        <div className="nf-td-checklist-summary">
                                            <span>{completionPercentage}%</span>
                                            <span className="nf-td-checklist-badge">{completedCount}/{checklistItems.length} Concluído</span>
                                        </div>
                                    </div>
                                    <div className="nf-checklist-progress-track">
                                        <div className="nf-checklist-progress-fill" style={{ width: `${completionPercentage}%` }}></div>
                                    </div>
                                    <div className="nf-td-checklist-items">
                                        {checklistItems.map(item => (
                                            <label key={item.id} className={`nf-td-checklist-item ${item.completed ? 'nf-td-checklist-item--complete' : ''}`}>
                                                <div className="nf-td-checklist-control">
                                                    <input
                                                        type="checkbox"
                                                        checked={item.completed}
                                                        onChange={() => handleToggleChecklistItem(item.id)}
                                                        className="nf-checkbox-input"
                                                    />
                                                    <span className="material-symbols-outlined nf-checkbox-check">check</span>
                                                </div>
                                                <span className={`nf-td-checklist-label ${item.completed ? 'nf-td-checklist-label--complete' : ''}`}>
                                                    {item.text}
                                                </span>
                                            </label>
                                        ))}
                                        {checklistItems.length === 0 && (
                                            <p className="nf-td-checklist-empty">Nenhum item no checklist.</p>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* TAB CONTENT - COMMENTS */}
                            {activeTab === 'comments' && (
                                <div className="nf-td-comments">
                                    <div className="nf-td-section-header">
                                        <h3 className="nf-td-section-title">
                                            <span className="material-symbols-outlined">chat</span>
                                            Comentários da Tarefa
                                        </h3>
                                        <span className="nf-td-count-badge">{comments.length} notas</span>
                                    </div>

                                    <div className="nf-td-center-action">
                                        <button className="nf-td-load-comments">
                                            <span className="material-symbols-outlined">history</span>
                                            Carregar comentários anteriores
                                        </button>
                                    </div>

                                    <div className="nf-td-comment-list">
                                        {comments.map(comment => {
                                            const isSystemLog = comment.content.startsWith('[SISTEMA]:');

                                            if (isSystemLog) {
                                                return (
                                                    <div key={comment.id} className="nf-td-system-comment">
                                                        <div className="nf-td-system-icon">
                                                            <span className="material-symbols-outlined">smart_toy</span>
                                                        </div>
                                                        <div className="nf-td-system-body">
                                                            <p className="nf-td-system-copy">
                                                                {comment.content.replace('[SISTEMA]:', '').trim().replace(/\*\*/g, '')}
                                                            </p>
                                                            <div className="nf-td-system-meta">
                                                                <span>{formatDateTime(comment.created_at)}</span>
                                                                <span></span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            const commentUser = comment.user || { full_name: 'Usuário Desconhecido', email: '', avatar_url: null };
                                            const isMe = user?.email && commentUser.email === user.email;

                                            return (
                                                <div key={comment.id} className={`nf-td-comment-row ${isMe ? 'nf-td-comment-row--mine' : ''}`}>
                                                    <UserAvatar
                                                        user={comment.user}
                                                        size="lg" // 40px
                                                        className="nf-td-comment-avatar"
                                                    />
                                                    <div className={`nf-td-comment-content ${isMe ? 'nf-td-comment-content--mine' : ''}`}>
                                                        <div className={`nf-td-comment-meta ${isMe ? 'nf-td-comment-meta--mine' : ''}`}>
                                                            <span className="nf-td-comment-author">{isMe ? 'Você' : (comment.user?.full_name || comment.user?.email || 'Usuário Removido')}</span>
                                                            <span className="nf-td-comment-date">{formatDateTime(comment.created_at)}</span>
                                                        </div>
                                                        <div className={`nf-td-comment-bubble ${isMe ? 'nf-td-comment-bubble--mine' : 'nf-td-comment-bubble--other'}`}>
                                                            <div
                                                                className="nf-rich-text nf-rich-text--comment"
                                                                dangerouslySetInnerHTML={{ __html: normalizeRichTextForTheme(comment.content || '', theme) }}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <hr className="nf-td-divider" />

                                    <div className="nf-td-comment-form">
                                        <div className="nf-td-comment-form-avatar" aria-hidden="true" style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuD0j0lEspGG79bejLev2TcmdFsrfIeiQ9Pv18Ow0OfMD3Rn47uH6P84XFEZ6VCDqOF__vKddpeFF-j2mVGMvwieIwbIY3N68MPSOfr_X5-jLcpynlKbrhJAIHUZ9CqPbwhMPixK1Y_iKyYiHniwZ-3wgg_WLQIZ9f5VnWa7oa590FgR3CFcVWFoXC5N_l9iV16Pl4HYmT3A2cccTgonqY8ccOXMRfNy5r9M5urxD1kXxu6BtWSeAxBYmQmzIkBByKVwV0YtPSzWeZQ")' }}></div>
                                        <div className="nf-td-comment-form-body">
                                            <div className="nf-td-comment-composer-wrap">

                                                <div className="nf-td-comment-editor">
                                                    <SimpleEditor
                                                        value={newComment}
                                                        onChange={setNewComment}
                                                        placeholder="Escreva um comentário, dúvida ou atualização..."
                                                        onImageUpload={handleCommentImageUpload}
                                                        hideToolbar={true}
                                                        onEditorReady={setEditor}
                                                    />
                                                    {/* Hidden File Input for Attachment Button */}
                                                    <input
                                                        type="file"
                                                        ref={fileInputRef}
                                                        className="nf-td-visually-hidden"
                                                        accept="image/*"
                                                        onChange={handleFileChange}
                                                    />
                                                </div>
                                                <div className="nf-td-comment-editor-actions">
                                                    <div className="nf-td-comment-tools">
                                                        <button
                                                            onClick={() => fileInputRef.current?.click()}
                                                            className="nf-td-comment-tool"
                                                            title="Adicionar anexo"
                                                        >
                                                            <span className="material-symbols-outlined">attach_file</span>
                                                        </button>
                                                        <button
                                                            onClick={() => editor?.chain().focus().insertContent('@').run()}
                                                            className="nf-td-comment-tool"
                                                            title="Mencionar alguém"
                                                        >
                                                            <span className="material-symbols-outlined">alternate_email</span>
                                                        </button>

                                                        <div className="nf-td-emoji-trigger-wrap">
                                                            <button
                                                                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                                                                className="nf-td-comment-tool"
                                                                title="Adicionar emoji"
                                                            >
                                                                <span className="material-symbols-outlined">add_reaction</span>
                                                            </button>

                                                            {showEmojiPicker && (
                                                                <div className="nf-td-emoji-menu">
                                                                    <div className="nf-td-emoji-backdrop" onClick={() => setShowEmojiPicker(false)}></div>
                                                    <div className="nf-td-emoji-picker">
                                                                        <EmojiPicker
                                                                            onEmojiClick={(emojiData) => {
                                                                                if (editor) {
                                                                                    editor.chain().focus().insertContent(emojiData.emoji).run();
                                                                                }
                                                                                setShowEmojiPicker(false);
                                                                            }}
                                                                            theme={Theme.DARK}
                                                                            lazyLoadEmojis={true}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        onClick={handleAddComment}
                                                        disabled={submitting}
                                                        className="nf-btn nf-btn--primary nf-td-comment-submit"
                                                    >
                                                        {submitting ? 'Enviando...' : 'Enviar'}
                                                    </button>
                                                </div>
                                            </div>
                                            <p className="nf-td-comment-hint">
                                                <span className="material-symbols-outlined">info</span>
                                                Pressione <span className="nf-task-shortcut-key">CTRL + ENTER</span> para enviar
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* TAB CONTENT - HISTORY */}
                            {activeTab === 'history' && (
                                <div className="nf-td-content-section">
                                    <h3 className="nf-td-section-title">
                                        <span className="material-symbols-outlined">history</span>
                                        Histórico de Atividades
                                    </h3>
                                    <TaskActivityLog taskId={task.id} />
                                </div>
                            )}

                        </div>




                    </div>

                    <div className="nf-td-sidebar">
                        {/* Boards (Read-Only) */}
                        <div className="nf-td-card nf-td-sidebar-card">
                            <div className="nf-td-sidebar-heading">
                                <span className="material-symbols-outlined">dashboard</span>
                                <span>Quadros</span>
                            </div>
                            <div className="nf-td-chip-list">
                                {selectedBoardIds.length > 0 ? (
                                    selectedBoardIds.map(boardId => {
                                        const board = boards.find(b => b.id === boardId);
                                        if (!board) return null;
                                        return (
                                            <div key={boardId} className="nf-td-board-chip">
                                                <span className="material-symbols-outlined">view_kanban</span>
                                                <span className="nf-td-board-chip-name">
                                                    {board.name}
                                                </span>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="nf-td-empty-inline">
                                        <span className="material-symbols-outlined">visibility_off</span>
                                        Nenhum
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Assignees */}
                        <div className="nf-td-card nf-td-sidebar-card">
                            <div className="nf-td-sidebar-heading">
                                <span className="material-symbols-outlined">group</span>
                                <span>Responsáveis</span>
                            </div>
                            <div className="nf-td-chip-list">
                                {task.task_assignees && task.task_assignees.length > 0 ? (
                                    task.task_assignees.filter(a => a.user).map((assignee) => (
                                        <div key={assignee.user!.id}
                                            className={`nf-td-assignee-chip ${assignee.completed_at ? 'nf-td-assignee-chip--complete' : ''}`}
                                        >
                                            <div className="nf-td-assignee-avatar-wrap">
                                                <UserAvatar
                                                    user={assignee.user}
                                                    size="xs"
                                                    className={`nf-td-assignee-avatar ${assignee.completed_at ? 'nf-td-assignee-avatar--complete' : ''}`}
                                                />
                                                {assignee.completed_at && (
                                                    <div className="nf-td-assignee-checkmark">
                                                        <span className="material-symbols-outlined">check</span>
                                                    </div>
                                                )}
                                            </div>
                                            <span className={`nf-td-assignee-name ${assignee.completed_at ? 'nf-td-assignee-name--complete' : ''}`}>
                                                {assignee.user?.full_name || assignee.user?.email || 'Usuário Removido'}
                                            </span>
                                        </div>
                                    ))
                                ) : (
                                    <div className="nf-td-empty-inline">
                                        <span className="material-symbols-outlined">person_off</span>
                                        Nenhum
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Timer Card */}
                        <div className="nf-td-card nf-td-timer-card">
                            {isTracking && <div className="nf-td-timer-progress"></div>}
                            <div className="nf-td-timer-header">
                                <div className="nf-td-timer-heading">
                                    <span>Tempo Decorrido</span>
                                    {(historicTime + elapsedTime) > 43200 && (
                                        <div className="nf-td-timer-warning">
                                            <span className="material-symbols-outlined">warning</span>
                                            12h+
                                        </div>
                                    )}
                                </div>
                                {isTracking && (
                                    <div className="nf-td-timer-recording">
                                        <div></div>
                                        <span>Gravando</span>
                                    </div>
                                )}
                            </div>
                            <div className="nf-td-timer-display">
                                <div className="nf-td-timer-unit">
                                        <span className="nf-td-timer-value">{time.hours}</span>

                                    <span className="nf-td-timer-label">h</span>
                                </div>
                                <span className="nf-td-timer-separator">:</span>
                                <div className="nf-td-timer-unit">
                                    <span className="nf-td-timer-value">{time.minutes}</span>
                                    <span className="nf-td-timer-label">m</span>
                                </div>
                                <span className="nf-td-timer-separator">:</span>
                                <div className="nf-td-timer-unit">
                                    <span className="nf-td-timer-value nf-td-timer-value--active">{time.seconds}</span>
                                    <span className="nf-td-timer-label">s</span>
                                </div>
                            </div>
                            <div className="nf-td-timer-actions">
                                {!isTracking ? (
                                    <button onClick={handleStartTimer} className="nf-btn nf-btn--primary nf-task-timer-action">
                                        <span className="material-symbols-outlined fill-current">play_arrow</span>
                                        Iniciar
                                    </button>
                                ) : (
                                    <button onClick={handlePauseTimer} className="nf-btn nf-btn--primary nf-task-timer-action">
                                        <span className="material-symbols-outlined fill-current">pause</span>
                                        Pausar
                                    </button>
                                )}
                                {isTracking && (
                                    <button onClick={handleStopTimer} className="nf-btn nf-btn--danger nf-td-timer-stop">
                                        <span className="material-symbols-outlined">stop</span>
                                    </button>
                                )}
                            </div>

                            {/* Manual Time Entry Button */}
                            <button
                                onClick={() => setShowManualTimeModal(true)}
                                className="nf-manual-time-trigger"
                            >
                                <span className="material-symbols-outlined nf-td-icon--sm">edit</span>
                                Lançar Horas Manualmente
                            </button>

                            {/* Manual Time Modal */}
                            {showManualTimeModal && (
                                <div className="nf-manual-time-overlay">
                                    <div className="nf-manual-time-dialog">
                                        <h4 className="nf-manual-time-title">Lançar Horas Manualmente</h4>

                                        {/* Operation Selector */}
                                        <div className="nf-manual-time-choices">
                                            <button
                                                onClick={() => setManualOperation('ADD')}
                                                className={`nf-manual-time-choice ${manualOperation === 'ADD' ? 'nf-manual-time-choice--add' : ''}`}
                                            >
                                                Adicionar (+)
                                            </button>
                                            <button
                                                onClick={() => setManualOperation('SUBTRACT')}
                                                className={`nf-manual-time-choice ${manualOperation === 'SUBTRACT' ? 'nf-manual-time-choice--subtract' : ''}`}
                                            >
                                                Remover (-)
                                            </button>
                                        </div>

                                        <div className="nf-manual-time-fields">
                                            <div className="nf-manual-time-field">
                                                <label>Horas</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={manualHours}
                                                    onChange={(e) => setManualHours(e.target.value)}
                                                    className="nf-manual-time-input nf-manual-time-input--number"
                                                    placeholder="00"
                                                />
                                            </div>
                                            <span className="nf-manual-time-separator">:</span>
                                            <div className="nf-manual-time-field">
                                                <label>Minutos</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="59"
                                                    value={manualMinutes}
                                                    onChange={(e) => setManualMinutes(e.target.value)}
                                                    className="nf-manual-time-input nf-manual-time-input--number"
                                                    placeholder="00"
                                                />
                                            </div>
                                        </div>

                                        <div className="nf-manual-time-description-field">
                                            <label>Motivo / Descrição</label>
                                            <textarea
                                                value={manualDescription}
                                                onChange={(e) => setManualDescription(e.target.value)}
                                                className="nf-manual-time-input nf-manual-time-input--description"
                                                placeholder="Ex: Esqueci de iniciar o timer..."
                                                rows={2}
                                            />
                                        </div>

                                        <div className="nf-manual-time-actions">
                                            <button
                                                onClick={() => setShowManualTimeModal(false)}
                                                className="nf-manual-time-cancel"
                                            >
                                                Cancelar
                                            </button>
                                            <button
                                                onClick={handleSubmitManualTime}
                                                disabled={!manualDescription.trim()}
                                                className={`nf-btn nf-manual-time-action ${!manualDescription.trim() ? 'nf-manual-time-action--disabled' : manualOperation === 'ADD' ? 'nf-btn--primary' : 'nf-btn--danger-solid'}`}
                                            >
                                                {manualOperation === 'ADD' ? 'Adicionar Tempo' : 'Remover Tempo'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Workflow Actions */}
                        <div className="nf-td-card nf-td-flow-actions">
                            {task && task.status === 'DONE' ? (
                                <button
                                    onClick={handleReopenTask}
                                    className="nf-btn nf-td-reopen-action"
                                >
                                    <span className="material-symbols-outlined">replay</span>
                                    Reabrir Tarefa
                                </button>
                            ) : task && (task.task_assignees?.length || 0) > 1 ? (
                                <button
                                    onClick={handleToggleMyPart}
                                    className={`nf-btn nf-task-part-button ${task.task_assignees?.find(ta => ta.user.id === user?.id)?.completed_at
                                        ? 'nf-task-part-button--done'
                                        : 'nf-btn--primary'
                                        }`}
                                >
                                    {task.task_assignees?.find(ta => ta.user.id === user?.id)?.completed_at ? (
                                        <>
                                            <span className="material-symbols-outlined">check_circle</span>
                                            Minha Parte Entregue
                                        </>
                                    ) : (
                                        <>
                                            <span className="material-symbols-outlined">back_hand</span>
                                            Entregar Minha Parte
                                        </>
                                    )}
                                </button>
                            ) : (
                                <button onClick={handleCompleteTask} className="nf-btn nf-btn--primary nf-task-complete-action">
                                    <span className="material-symbols-outlined">check_circle</span>
                                    Concluir Tarefa
                                </button>
                            )}

                            <div className="nf-td-separator-wrap">
                                <div className="nf-td-action-separator">
                                    <span>ou mover etapa</span>
                                </div>
                            </div>

                            <div className="nf-td-flow-field">
                                <div className="nf-td-flow-field-heading">
                                    <label>Definir Próxima Etapa</label>
                                    <span title="Configuração do Kanban">Fluxo Ágil</span>
                                </div>
                                {/* Simplified Dropdown Trigger Structure */}
                                <div>
                                    <button
                                        ref={triggerRef}
                                        onClick={() => setShowStageDropdown(!showStageDropdown)}
                                        className="nf-td-stage-select"
                                    >
                                        <div className="nf-td-stage-select-label">
                                            <span className="material-symbols-outlined">view_week</span>
                                            <span>
                                                {boardColumns.find(col => String(col.id) === String(task.column_id))?.title || 'Selecione...'}
                                            </span>
                                        </div>
                                        <span className={`material-symbols-outlined nf-td-stage-chevron ${showStageDropdown ? 'nf-td-stage-chevron--open' : ''}`}>expand_more</span>
                                    </button>
                                </div>
                            </div>

                            <div className="nf-td-flow-field">
                                <button
                                    className={`nf-btn nf-task-flow-action ${workflowConfigured && nextColumn ? 'nf-btn--primary' : 'nf-task-flow-action--disabled'}`}
                                    title={!workflowConfigured ? "Nenhum fluxo automático configurado pelo criador" : "Mover para próxima etapa"}
                                    disabled={!workflowConfigured || !nextColumn}
                                    onClick={() => {
                                        if (nextColumn) {
                                            const statusToUse = nextColumn.statuses?.[0] || nextColumn.title.toUpperCase().replace(/\s+/g, '_');
                                            handleUpdateStatus(statusToUse, nextColumn.id);
                                        }
                                    }}
                                >
                                    <span className="material-symbols-outlined nf-td-flow-arrow">double_arrow</span>
                                    Continuar no Fluxo
                                </button>
                                <div className="nf-td-flow-hint">
                                    <span className="material-symbols-outlined">auto_mode</span>
                                    <span className="nf-td-flow-hint-label">Próxima etapa sugerida:</span>
                                    <span className="nf-td-flow-next-value">
                                        {nextColumn ? nextColumn.title : 'Conclusão'}
                                    </span>
                                </div>
                            </div>



                            <div className="nf-td-action-separator">
                                <span>ou</span>
                            </div>

                            <div className="nf-td-return-section">
                                <div className="nf-td-return-heading">
                                    <label>
                                        <span className="material-symbols-outlined nf-task-return-icon">undo</span>
                                        Devolver Tarefa
                                    </label>
                                </div>
                                <textarea
                                    value={returnReason}
                                    onChange={(e) => setReturnReason(e.target.value)}
                                    className="nf-task-return-reason"
                                    placeholder="Motivo da devolução (obrigatório)..."
                                />
                                <button
                                    onClick={handleReturnTask}
                                    className="nf-btn nf-btn--danger nf-task-delete-action"
                                >
                                    <span className="material-symbols-outlined nf-td-icon--md">reply</span>
                                    Devolver ao Criador
                                </button>
                            </div>
                        </div>


                    </div>
                </div>
            </main>

            {/* Global Portals */}
            {showStageDropdown && (
                <Portal>
                    {/* Container with pointer-events-none to let scroll pass through */}
                    <div className="nf-td-stage-portal">
                        <div
                            ref={stageMenuRef}
                            className="nf-td-stage-menu"
                            style={{
                                top: dropdownPosition.top,
                                bottom: dropdownPosition.bottom,
                                left: dropdownPosition.left,
                                width: dropdownPosition.width,
                                maxHeight: dropdownPosition.maxHeight
                            }}
                        >
                            <div className="nf-td-stage-menu-list">
                                {boardColumns.map((column) => (
                                    <button
                                        key={column.id}
                                        onClick={() => {
                                            // Use defined status or fallback to normalized title, but NEVER hardcode 'TODO'
                                            const statusToUse = column.statuses?.[0] || column.title.toUpperCase().replace(/\s+/g, '_');
                                            handleUpdateStatus(statusToUse, column.id);
                                        }}
                                        className={`nf-td-stage-option nf-td-stage-option--${column.variant || 'default'}`}
                                    >
                                        <span>{column.title}</span>
                                        {String(task.column_id) === String(column.id) && <span className="material-symbols-outlined">check</span>}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </Portal>
            )}

            {/* Clone Modal */}
            {showCloneModal && (
                <Portal>
                    <div className="nf-td-clone-overlay">
                        {/* Overlay */}
                        <div
                            className="nf-td-clone-backdrop"
                            onClick={() => setShowCloneModal(false)}
                        ></div>

                        {/* Modal Content */}
                        <div className="nf-td-clone-dialog">
                            <div className="nf-td-clone-content">
                                <h3 className="nf-td-clone-title">
                                    <span className="material-symbols-outlined">content_copy</span>
                                    Clonar Tarefa
                                </h3>
                                <p className="nf-td-clone-copy">Selecione o que deseja copiar para a nova tarefa:</p>

                                <div className="nf-td-clone-options">
                                    {[
                                        { id: 'description', label: 'Descrição' },
                                        { id: 'client', label: 'Cliente' },
                                        { id: 'project', label: 'Projeto' },
                                        { id: 'flow', label: 'Fluxo/Etapa' },
                                        { id: 'date', label: 'Prazo' },
                                        { id: 'assignees', label: 'Responsáveis' },
                                        { id: 'attachments', label: 'Anexos (Arquivos)' },
                                        { id: 'comments', label: 'Comentários (Histórico)' }
                                    ].map((opt: any) => (
                                        <label key={opt.id} className="nf-td-clone-option">
                                            <div className="nf-td-checklist-control">
                                                <input
                                                    type="checkbox"
                                                    checked={(cloneOptions as any)[opt.id]}
                                                    disabled={opt.disabled}
                                                    onChange={(e) => setCloneOptions(prev => ({ ...prev, [opt.id]: e.target.checked }))}
                                                    className="nf-checkbox-input"
                                                />
                                                <span className="material-symbols-outlined nf-checkbox-check">check</span>
                                            </div>
                                            <span className={`nf-clone-option-label ${opt.disabled ? 'nf-clone-option-label--disabled' : ''}`}>
                                                {opt.label}
                                            </span>
                                        </label>
                                    ))
                                    }
                                </div>
                            </div>

                            <div className="nf-td-clone-footer">
                                <button
                                    onClick={() => setShowCloneModal(false)}
                                    className="nf-clone-cancel"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleCloneConfirm}
                                    disabled={cloning}
                                    className="nf-btn nf-btn--primary nf-td-clone-confirm"
                                >
                                    {cloning ? (
                                        <>
                                            <span className="nf-spinner"></span>
                                            Clonando...
                                        </>
                                    ) : (
                                        <>
                                            <span className="material-symbols-outlined">content_copy</span>
                                            Confirmar Clonagem
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </Portal>
            )}
            <ClientCredentialsDrawer
                isOpen={Boolean(credentialsDrawerClient)}
                clientId={credentialsDrawerClient?.id || null}
                clientName={credentialsDrawerClient?.name || null}
                onClose={() => setCredentialsDrawerClient(null)}
            />
        </div>
    );
};
