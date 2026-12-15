import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import UserDeleteModal from '../components/modals/UserDeleteModal';
import { toast } from 'sonner';
import { usePermissions } from '../hooks/usePermissions';

type User = {
    id: string;
    full_name: string;
    email: string;
    role: 'admin' | 'manager' | 'member';
    last_access?: string;
    is_active: boolean;
    avatar_url?: string;
    user_id: string;
    team: string | null;
};

type TeamOption = {
    id: string;
    name: string;
};

export default function TeamManagement() {
    const [users, setUsers] = useState<User[]>([]);
    const [teams, setTeams] = useState<TeamOption[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('all');

    const { getLimit } = usePermissions();
    const activeUserCount = users.filter(u => u.is_active).length;
    const maxUsers = getLimit('max_users');
    const userLimitReached = typeof maxUsers === 'number' && activeUserCount >= maxUsers;

    useEffect(() => {
        fetchTeams();
        fetchUsers();
    }, []);

    // ... (fetchTeams, fetchUsers, getRoleBadge, filteredUsers omitted for brevity if unchanged) ...

    // REPLACING header content to include Logic
    // Using previous context to locate, but I need to be careful with replace_file_content range.
    // I will target the Header section specifically.


    const fetchTeams = async () => {
        const { data } = await supabase.from('teams').select('id, name').order('name');
        if (data) {
            setTeams(data);
        }
    };

    const fetchUsers = async () => {
        try {
            // Fetch users
            const { data: usersData, error: usersError } = await supabase
                .from('users')
                .select('*')
                .order('created_at', { ascending: false });

            if (usersError) throw usersError;


            // Map users data
            const mappedUsers = (usersData || []).map(user => {
                return {
                    id: user.id,
                    full_name: user.full_name || '',
                    email: user.email,
                    role: (['admin', 'manager'].includes(user.role?.toLowerCase())
                        ? user.role?.toLowerCase()
                        : 'member') as 'admin' | 'manager' | 'member',
                    last_access: user.last_sign_in_at
                        ? new Date(user.last_sign_in_at).toLocaleDateString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit'
                        })
                        : undefined,
                    is_active: true,
                    avatar_url: user.avatar_url,
                    user_id: user.id,
                    team: user.team || null
                };
            });

            setUsers(mappedUsers);
        } catch (error) {
            console.error('Error fetching users:', error);
        }
    };

    const getRoleBadge = (role: string) => {
        const styles = {
            admin: 'nf-badge--neutral',
            manager: 'nf-badge--warning',
            member: 'nf-badge--info',
        };
        const labels = {
            admin: 'Admin',
            manager: 'Gestor',
            member: 'Membro',
        };

        const validRole = (role in styles) ? role as keyof typeof styles : 'member';

        return (
            <span className={`nf-badge ${styles[validRole]}`}>
                {labels[validRole]}
            </span>
        );
    };

    const roleOptions: { value: User['role']; label: string; description: string; icon: string }[] = [
        { value: 'admin', label: 'Administrador', description: 'Acesso total ao sistema, configuraÃ§Ãµes e gestÃ£o de usuÃ¡rios.', icon: 'admin_panel_settings' },
        { value: 'manager', label: 'Gestor', description: 'Gerenciamento de projetos, equipes e relatÃ³rios.', icon: 'manage_accounts' },
        { value: 'member', label: 'Membro', description: 'VisualizaÃ§Ã£o de tarefas e execuÃ§Ã£o de atividades.', icon: 'person' },
    ];

    const filteredUsers = users.filter(user => {
        // Search filter
        const matchesSearch = user.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            user.email.toLowerCase().includes(searchQuery.toLowerCase());

        // Role filter
        const matchesRole = roleFilter === 'all' || user.role === roleFilter;

        // Status filter
        const matchesStatus = statusFilter === 'all' ||
            (statusFilter === 'active' && user.is_active) ||
            (statusFilter === 'inactive' && !user.is_active);

        return matchesSearch && matchesRole && matchesStatus;
    });

    const handleSaveUser = async () => {
        if (!selectedUser) return;

        try {
            if (selectedUser.id === 'new') {
                // Generate a temporary random password
                const tempPassword = Math.random().toString(36).slice(-12) + Math.random().toString(36).slice(-12);

                console.log('Creating auth account for:', selectedUser.email);

                // 1. PRE-INVITE (Bypass Shield Protocol): Create invitation record
                // This ensures the email is whitelisted before Auth Trigger runs.
                const { error: inviteError } = await supabase.rpc('invite_user', {
                    new_email: selectedUser.email,
                    new_role: selectedUser.role.toUpperCase(),
                    new_name: selectedUser.full_name
                });

                if (inviteError) {
                    console.error('Error creating invitation:', inviteError);
                    throw new Error(`Erro ao criar convite: ${inviteError.message}`);
                }

                // 2. Create authentication account (Now allowed by Shield Trigger)
                const { data: authData, error: authError } = await supabase.auth.signUp({
                    email: selectedUser.email,
                    password: tempPassword,
                    options: {
                        data: {
                            full_name: selectedUser.full_name,
                            role: selectedUser.role.toUpperCase()
                        },
                        emailRedirectTo: `${window.location.origin}/auth/callback`
                    }
                });

                console.log('Auth signup result:', { authData, authError });

                if (authError) {
                    console.error('Auth error:', authError);
                    throw new Error(`Erro ao criar conta de autenticaÃ§Ã£o: ${authError.message}`);
                }

                if (!authData.user) {
                    throw new Error('Conta de autenticaÃ§Ã£o nÃ£o foi criada. Verifique se o email jÃ¡ existe.');
                }

                console.log('Auth user created:', authData.user.id);

                // Wait a bit for the auth user to be created
                await new Promise(resolve => setTimeout(resolve, 1000));

                // Use RPC function to create user profile (bypasses RLS)
                const { data, error } = await supabase
                    .rpc('ensure_user_profile', {
                        user_id: authData.user.id,
                        user_email: selectedUser.email,
                        user_full_name: selectedUser.full_name,
                        user_role: selectedUser.role.toUpperCase(),
                        user_needs_password_change: true // Force password setup on first login
                    });

                if (error) throw error;

                if (data) {
                    const userId = data.id; // RPC returns JSON object, not array

                    // Salvar equipe do usuÃ¡rio
                    if (selectedUser.team) {
                        await supabase
                            .from('users')
                            .update({ team: selectedUser.team })
                            .eq('id', userId);
                    }

                    const newUser = {
                        id: userId,
                        full_name: selectedUser.full_name || '',
                        email: selectedUser.email,
                        role: selectedUser.role?.toLowerCase() as 'admin' | 'manager' | 'member' || 'member',
                        last_access: undefined,
                        is_active: true,
                        avatar_url: selectedUser.avatar_url,
                        user_id: userId,
                        team: selectedUser.team
                    };
                    setUsers([...users, newUser]);
                    alert(`âœ… UsuÃ¡rio criado com sucesso!\n\nðŸ“§ Um email de confirmaÃ§Ã£o foi enviado para ${selectedUser.email}\n\nO usuÃ¡rio deve:\n1. Verificar a caixa de entrada (e spam)\n2. Clicar no link de confirmaÃ§Ã£o\n3. Fazer login e redefinir a senha`);
                }
            } else {
                // Update existing user
                const { error } = await supabase
                    .from('users')
                    .update({
                        full_name: selectedUser.full_name,
                        role: selectedUser.role.toUpperCase(),
                        avatar_url: selectedUser.avatar_url,
                        team: selectedUser.team
                    })
                    .eq('id', selectedUser.id);

                if (error) throw error;

              

                // Update local state
                setUsers(users.map(u => u.id === selectedUser.id ? selectedUser : u));

                // IF editing current user, sync auth metadata
                const { data: { user } } = await supabase.auth.getUser();
                if (user && user.id === selectedUser.user_id) { // user_id in table matches auth.uid
                    const { error: updateError } = await supabase.auth.updateUser({
                        data: {
                            avatar_url: selectedUser.avatar_url,
                            full_name: selectedUser.full_name
                        }
                    });
                    if (!updateError) {
                        // Force reload to update Header
                        window.location.reload();
                    }
                }
            }

            setSelectedUser(null);
            fetchUsers(); // Refresh list to assume consistency
        } catch (error: any) {
            console.error('Error saving user:', error);
            const msg = error?.message || '';

            if (msg.includes('PLAN_LIMIT_REACHED')) {
                toast.error('Limite de usuÃ¡rios atingido no seu plano atual. FaÃ§a um upgrade para adicionar mais membros.');
            } else if (msg.includes('ACCOUNT_SUSPENDED')) {
                toast.error('Sua conta estÃ¡ suspensa. Entre em contato com o suporte.');
            } else {
                toast.error(`Erro ao salvar usuÃ¡rio: ${msg}`);
            }
        }
    };


    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [userToDelete, setUserToDelete] = useState<User | null>(null);

    const checkDeleteUser = (user: User) => {
        if (user.id === 'new') return;
        setUserToDelete(user);
        setIsDeleteModalOpen(true);
    };

    const handleConfirmDelete = async (targetUserId: string, newOwnerId: string | null) => {
        try {
            const toastId = toast.loading('Processando exclusÃ£o...');

            // Call the secure RPC
            const { error } = await supabase.rpc('delete_user_complete', {
                target_user_id: targetUserId,
                new_owner_id: newOwnerId
            });

            if (error) throw error;

            toast.success('UsuÃ¡rio excluÃ­do com sucesso!', { id: toastId });

            setUsers(users.filter(u => u.id !== targetUserId));
            if (selectedUser?.id === targetUserId) {
                setSelectedUser(null);
            }
        } catch (error: any) {
            console.error('Error deleting user:', error);
            toast.error(`Erro ao excluir usuÃ¡rio: ${error?.message || 'Verifique suas permissÃµes.'}`);
            throw error; // Re-throw to let modal handle loading state if sophisticated, though here modal closes on success via parent state update usually, but wait, modal calls this.
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative', overflow: 'hidden' }}>
            {isDeleteModalOpen && userToDelete && (
                <UserDeleteModal
                    isOpen={isDeleteModalOpen}
                    onClose={() => setIsDeleteModalOpen(false)}
                    onConfirm={handleConfirmDelete}
                    userToDelete={userToDelete}
                    allUsers={users}
                />
            )}

            <div className="nf-page__toolbar" style={{ flexShrink: 0 }}>
                <div>
                    <h2 className="nf-page__title">Cadastro de UsuÃ¡rios</h2>
                    <p className="nf-page__subtitle">Gerencie o acesso e as permissÃµes dos membros da equipe.</p>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        if (userLimitReached) {
                            toast.error(`Limite de usuÃ¡rios atingido (${maxUsers}). Atualize seu plano.`);
                            return;
                        }
                        setSelectedUser({
                            id: 'new',
                            full_name: '',
                            email: '',
                            role: 'member',
                            is_active: true,
                            user_id: '',
                            team: null
                        });
                    }}
                    className="nf-btn nf-btn--primary"
                    disabled={!!userLimitReached}
                    title={userLimitReached ? 'Limite de usuÃ¡rios atingido' : 'Criar novo usuÃ¡rio'}
                >
                    <span className="nf-icon nf-icon--md">{userLimitReached ? 'lock' : 'add'}</span>
                    <span>{userLimitReached ? 'Limite Atingido' : 'Novo UsuÃ¡rio'}</span>
                </button>
            </div>

            <div className="nf-team-layout">
                {/* Users Table */}
                <div className="nf-team-table-card">
                    <div className="nf-team-filters">
                        <div className="nf-search-field" style={{ flex: 1 }}>
                            <span className="nf-icon nf-icon--md nf-search-field__icon">search</span>
                            <input
                                className="nf-input nf-search-field__input"
                                placeholder="Buscar por nome ou e-mail..."
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                        <select
                            value={roleFilter}
                            onChange={(e) => setRoleFilter(e.target.value)}
                            className="nf-select"
                            style={{ width: 'auto', minWidth: '170px' }}
                        >
                            <option value="all">FunÃ§Ã£o: Todos</option>
                            <option value="admin">FunÃ§Ã£o: Administrador</option>
                            <option value="manager">FunÃ§Ã£o: Gestor</option>
                            <option value="member">FunÃ§Ã£o: Membro</option>
                        </select>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="nf-select"
                            style={{ width: 'auto', minWidth: '150px' }}
                        >
                            <option value="all">Status: Todos</option>
                            <option value="active">Status: Ativo</option>
                            <option value="inactive">Status: Inativo</option>
                        </select>
                    </div>

                    <div style={{ flex: 1, overflow: 'auto' }}>
                        <table className="nf-table">
                            <thead>
                                <tr>
                                    <th>UsuÃ¡rio</th>
                                    <th>FunÃ§Ã£o</th>
                                    <th>Ãšltimo Acesso</th>
                                    <th>Status</th>
                                    <th style={{ textAlign: 'right' }}>AÃ§Ãµes</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredUsers.map((user) => (
                                    <tr
                                        key={user.id}
                                        style={{ cursor: 'pointer' }}
                                        onClick={() => setSelectedUser(user)}
                                    >
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                <span className="nf-avatar nf-avatar--md nf-avatar--bordered">
                                                    {user.avatar_url ? (
                                                        <img src={user.avatar_url} alt={user.full_name} className="nf-avatar__img" />
                                                    ) : (
                                                        user.full_name.split(' ').map(n => n[0]).join('').slice(0, 2)
                                                    )}
                                                </span>
                                                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>{user.full_name}</span>
                                                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{user.email}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td>{getRoleBadge(user.role)}</td>
                                        <td>
                                            <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{user.last_access || 'Nunca'}</span>
                                        </td>
                                        <td>
                                            <span className={`nf-badge ${user.is_active ? 'nf-badge--success' : 'nf-badge--danger'}`}>
                                                {user.is_active ? 'Ativo' : 'Inativo'}
                                            </span>
                                        </td>
                                        <td style={{ textAlign: 'right' }}>
                                            <button type="button" className="nf-icon-btn" title="Editar">
                                                <span className="nf-icon nf-icon--lg">edit_square</span>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="nf-team-table-footer">
                        <span>
                            Mostrando <strong style={{ color: 'var(--text-primary)' }}>1-{filteredUsers.length}</strong> de{' '}
                            <strong style={{ color: 'var(--text-primary)' }}>{users.length}</strong>
                        </span>
                    </div>
                </div>

                {/* Edit Panel */}
                {selectedUser && (
                    <div className="nf-team-edit-panel">
                        <div className="nf-modal__header">
                            <h3 className="nf-modal__title">{selectedUser.id === 'new' ? 'Novo UsuÃ¡rio' : 'Editar UsuÃ¡rio'}</h3>
                            <button type="button" onClick={() => setSelectedUser(null)} className="nf-icon-btn">
                                <span className="nf-icon nf-icon--lg">close</span>
                            </button>
                        </div>

                        <div className="nf-modal__body" style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                            {/* Avatar */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                                <div
                                    className="nf-profile-avatar-trigger"
                                    onClick={() => document.getElementById('avatar-upload')?.click()}
                                >
                                    <div className="nf-avatar nf-avatar--xl nf-avatar--bordered">
                                        {selectedUser.avatar_url ? (
                                            <img src={selectedUser.avatar_url} alt="Avatar" className="nf-avatar__img" />
                                        ) : (
                                            <span>{selectedUser.full_name?.charAt(0).toUpperCase() || 'U'}</span>
                                        )}
                                    </div>
                                    <div className="nf-profile-avatar-overlay">
                                        <span className="nf-icon nf-icon--xl">camera_alt</span>
                                    </div>
                                </div>
                                <input
                                    id="avatar-upload"
                                    type="file"
                                    accept="image/*"
                                    style={{ display: 'none' }}
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;

                                        try {
                                            const toastId = toast.loading('Enviando foto...');
                                            const fileExt = file.name.split('.').pop();
                                            const userIdPath = selectedUser.id === 'new' ? 'temp' : selectedUser.id;
                                            const fileName = `${userIdPath}/${Math.random().toString(36).slice(2)}.${fileExt}`;

                                            const { error: uploadError } = await supabase.storage
                                                .from('avatars')
                                                .upload(fileName, file, { upsert: true });

                                            if (uploadError) throw uploadError;

                                            const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);

                                            setSelectedUser({ ...selectedUser, avatar_url: data.publicUrl });
                                            toast.success('Foto enviada com sucesso!', { id: toastId });
                                        } catch (error: any) {
                                            console.error('Upload error:', error);
                                            toast.error('Erro ao enviar foto. Tente novamente.');
                                        }
                                    }}
                                />
                                <button
                                    type="button"
                                    className="nf-btn nf-btn--sm nf-btn--ghost"
                                    onClick={() => document.getElementById('avatar-upload')?.click()}
                                >
                                    Alterar foto
                                </button>
                            </div>

                            {/* Personal Info */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                <span className="nf-label" style={{ marginBottom: 0 }}>InformaÃ§Ãµes Pessoais</span>
                                <div>
                                    <label className="nf-label">Nome Completo</label>
                                    <input
                                        className="nf-input"
                                        type="text"
                                        value={selectedUser.full_name}
                                        onChange={(e) => setSelectedUser({ ...selectedUser, full_name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="nf-label">
                                        {selectedUser.id === 'new' ? 'E-mail' : 'E-mail de acesso (somente leitura)'}
                                    </label>
                                    <input
                                        className="nf-input"
                                        type="email"
                                        readOnly={selectedUser.id !== 'new'}
                                        value={selectedUser.email}
                                        onChange={(e) => setSelectedUser({ ...selectedUser, email: e.target.value })}
                                    />
                                </div>
                            </div>

                            {/* Team Selection */}
                            <div>
                                <label className="nf-label">Equipe</label>
                                <select
                                    className="nf-select"
                                    value={selectedUser.team || ''}
                                    onChange={(e) =>
                                        setSelectedUser({
                                            ...selectedUser,
                                            team: e.target.value
                                        })
                                    }
                                >
                                    <option value="">Selecione uma equipe</option>
                                    {teams.map(team => (
                                        <option key={team.id} value={team.id}>
                                            {team.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Role Selection */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <span className="nf-label" style={{ marginBottom: 0 }}>DefiniÃ§Ã£o de Acesso</span>
                                {roleOptions.map(option => {
                                    const isSelected = selectedUser.role === option.value;
                                    return (
                                        <label
                                            key={option.value}
                                            className={`nf-role-option ${isSelected ? 'nf-role-option--selected' : ''}`}
                                        >
                                            <input
                                                style={{ display: 'none' }}
                                                name="role"
                                                type="radio"
                                                checked={isSelected}
                                                onChange={() => setSelectedUser({ ...selectedUser, role: option.value })}
                                            />
                                            <span className="nf-role-option__icon">
                                                <span className="nf-icon nf-icon--lg">{option.icon}</span>
                                            </span>
                                            <span style={{ flex: 1, minWidth: 0 }}>
                                                <span style={{ display: 'block', fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                    {option.label}
                                                </span>
                                                <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                    {option.description}
                                                </span>
                                            </span>
                                            {isSelected && (
                                                <span className="nf-icon nf-icon--lg" style={{ color: 'var(--text-primary)' }}>check_circle</span>
                                            )}
                                        </label>
                                    );
                                })}
                            </div>

                            {/* Status Toggle */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>Status do UsuÃ¡rio</span>
                                <button
                                    type="button"
                                    onClick={() => setSelectedUser({ ...selectedUser, is_active: !selectedUser.is_active })}
                                    className={`nf-toggle ${selectedUser.is_active ? 'nf-toggle--on' : ''}`}
                                    aria-pressed={selectedUser.is_active}
                                >
                                    <span className="nf-toggle__thumb" />
                                </button>
                            </div>
                        </div>

                        <div className="nf-modal__footer" style={{ justifyContent: 'space-between' }}>
                            {selectedUser.id !== 'new' ? (
                                <button
                                    type="button"
                                    onClick={() => checkDeleteUser(selectedUser)}
                                    className="nf-btn nf-btn--danger"
                                >
                                    <span className="nf-icon nf-icon--md">delete</span>
                                    Excluir
                                </button>
                            ) : <span />}
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <button type="button" onClick={() => setSelectedUser(null)} className="nf-btn nf-btn--secondary">
                                    Cancelar
                                </button>
                                <button type="button" onClick={handleSaveUser} className="nf-btn nf-btn--primary">
                                    Salvar
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
