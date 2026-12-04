import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';

interface CloneTaskModalProps {
    isOpen: boolean;
    onClose: () => void;
    task: any; // Using any for flexibility with joined fields, strict type would be Task
    onClone: (newTaskId: string) => void;
}

export default function CloneTaskModal({ isOpen, onClose, task, onClone }: CloneTaskModalProps) {
    const { userProfile } = useAuth();
    const [title, setTitle] = useState('');
    const [loading, setLoading] = useState(false);
    const [options, setOptions] = useState({
        description: true,
        checklist: true,
        attachments: true,
        assignees: true,
        dueDate: true,
        priority: true,
        tags: true,
        comments: true
    });

    useEffect(() => {
        if (task && isOpen) {
            setTitle(`(cópia) ${task.title}`);
            // Reset options to default true on open
            setOptions({
                description: true,
                checklist: true,
                attachments: true,
                assignees: true,
                dueDate: true,
                priority: true,
                tags: true,
                comments: true
            });
        }
    }, [task, isOpen]);

    const handleClone = async () => {
        if (!title.trim()) {
            toast.error('O título é obrigatório.');
            return;
        }

        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Usuário não autenticado');

            if (!userProfile?.organization_id) {
                toast.error('Erro de segurança: Organização não identificada. Recarregue a página.');
                setLoading(false);
                return;
            }

            console.log("Tentando clonar para a org:", userProfile?.organization_id);

            // 1. Prepare Description & Checklist Logic
            let finalDescription = '';
            if (task.description) {
                const parser = new DOMParser();
                const doc = parser.parseFromString(task.description, 'text/html');
                const taskLists = doc.querySelectorAll('ul[data-type="taskList"]');

                if (options.description && options.checklist) {
                    finalDescription = task.description;
                } else if (options.description && !options.checklist) {
                    taskLists.forEach(ul => ul.remove());
                    finalDescription = doc.body.innerHTML;
                } else if (!options.description && options.checklist) {
                    // Only keep task lists
                    const container = document.createElement('div');
                    taskLists.forEach(ul => container.appendChild(ul.cloneNode(true)));
                    finalDescription = container.innerHTML;
                } else {
                    finalDescription = '';
                }
            }

            // 2. Create Task Record
            const { data: newTask, error } = await supabase
                .from('tasks')
                .insert({
                    title: title,
                    description: finalDescription,
                    status: 'TODO', // Reset status
                    priority: options.priority ? task.priority : 'MEDIUM',
                    due_date: options.dueDate ? task.due_date : null,
                    project_id: task.project_id,
                    client_id: task.client_id,
                    workflow_id: task.workflow_id,
                    created_by: user.id, // Set curret user as creator
                    task_number: undefined, // Let DB generate
                    organization_id: userProfile.organization_id,
                })
                .select()
                .single();

            if (error) throw error;

            // 3. Handle Assignees (Many-to-Many)
            if (options.assignees && task.task_assignees && task.task_assignees.length > 0) {
                const assigneeRecords = task.task_assignees.map((ta: any) => ({
                    task_id: newTask.id,
                    user_id: ta.user_id || ta.user.id, // Handle different join structures
                    organization_id: userProfile.organization_id // Strict RLS
                }));

                const { error: assignError } = await supabase
                    .from('task_assignees')
                    .insert(assigneeRecords);

                if (assignError) console.error('Error copying assignees:', assignError);
            }

            // 4. Handle Attachments (Separate Table)
            if (options.attachments) {
                const { data: originalAttachments } = await supabase
                    .from('task_attachments')
                    .select('*')
                    .eq('task_id', task.id);

                if (originalAttachments && originalAttachments.length > 0) {
                    const attachmentRecords = originalAttachments.map((att: any) => ({
                        task_id: newTask.id,
                        user_id: user.id, // Set curret user as owner of the copy
                        name: att.name,
                        size: att.size,
                        type: att.type,
                        path: att.path, // Share the same file path (Link Copy)
                        organization_id: userProfile.organization_id // Strict RLS
                    }));

                    const { error: attachError } = await supabase
                        .from('task_attachments')
                        .insert(attachmentRecords);

                    if (attachError) console.error('Error copying attachments:', attachError);
                }
            }

            // 5. Handle Comments (Optional)
            if (options.comments) {
                // Fetch original comments
                const { data: originalComments } = await supabase
                    .from('task_comments')
                    .select('*')
                    .eq('task_id', task.id);

                if (originalComments && originalComments.length > 0) {
                    const commentRecords = originalComments.map((c: any) => ({
                        task_id: newTask.id,
                        user_id: c.user_id,
                        content: c.content,
                        created_at: c.created_at, // Preserve original timestamp or let new one? Usually preserve for history context
                        organization_id: userProfile.organization_id // Strict RLS
                    }));

                    const { error: commentError } = await supabase
                        .from('task_comments')
                        .insert(commentRecords);

                    if (commentError) console.error('Error copying comments:', commentError);
                }
            }

            toast.success('Tarefa clonada com sucesso!');
            onClone(newTask.task_number);
            onClose();

        } catch (error: any) {
            console.error('Error cloning task:', error);
            toast.error(`Erro ao clonar: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="nf-drawer-overlay">
            <div className="nf-clone-dialog">

                {/* Header */}
                <div className="nf-drawer-header">
                    <h2 className="nf-drawer-title">
                        <span className="material-symbols-outlined text-primary">content_copy</span>
                        Clonar Tarefa
                    </h2>
                    <button onClick={onClose} className="nf-icon-btn">
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                {/* Body */}
                <div className="nf-clone-dialog-body">

                    {/* Title Input */}
                    <div className="nf-clone-title-field">
                        <label>Título da Nova Tarefa</label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="nf-input"
                            placeholder="Nome da tarefa..."
                            autoFocus
                        />
                    </div>

                    {/* Options Grid */}
                    <div className="nf-clone-options">
                        <label className="nf-clone-options-label">O que deseja copiar?</label>
                        <div className="nf-clone-options-grid">
                            <label className="nf-clone-option">
                                <CheckBox checked={options.description} onChange={(c) => setOptions({ ...options, description: c })} />
                                <span>Descrição (Texto)</span>
                            </label>

                            <label className="nf-clone-option">
                                <CheckBox checked={options.checklist} onChange={(c) => setOptions({ ...options, checklist: c })} />
                                <span>Checklist</span>
                            </label>

                            <label className="nf-clone-option">
                                <CheckBox checked={options.assignees} onChange={(c) => setOptions({ ...options, assignees: c })} />
                                <span>Alocados (Membros)</span>
                            </label>

                            <label className="nf-clone-option">
                                <CheckBox checked={options.attachments} onChange={(c) => setOptions({ ...options, attachments: c })} />
                                <span>Anexos</span>
                            </label>

                            <label className="nf-clone-option">
                                <CheckBox checked={options.dueDate} onChange={(c) => setOptions({ ...options, dueDate: c })} />
                                <span>Prazos / Datas</span>
                            </label>

                            <label className="nf-clone-option">
                                <CheckBox checked={options.priority} onChange={(c) => setOptions({ ...options, priority: c })} />
                                <span>Prioridade / Tags</span>
                            </label>

                            <label className="nf-clone-option nf-clone-option--full">
                                <CheckBox checked={(options as any).comments} onChange={(c) => setOptions({ ...options, comments: c })} />
                                <span>Comentários / Histórico</span>
                            </label>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="nf-clone-dialog-footer">
                    <button
                        onClick={onClose}
                        className="nf-btn nf-btn--ghost"
                        disabled={loading}
                    >
                        Cancelar
                    </button>
                    <button
                        onClick={handleClone}
                        disabled={loading || !title.trim()}
                        className="nf-btn nf-btn--primary"
                    >
                        {loading ? (
                            <>
                                <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                                Clonando...
                            </>
                        ) : (
                            <>
                                <span className="material-symbols-outlined text-[18px]">difference</span>
                                Confirmar Clonagem
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}

// Simple Neon Checkbox Sub-component
const CheckBox = ({ checked, onChange }: { checked: boolean, onChange: (v: boolean) => void }) => (
    <div className="nf-checkbox-wrap">
        <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="nf-checkbox-input"
        />
        <span className="material-symbols-outlined nf-checkbox-check">
            check
        </span>
    </div>
);
