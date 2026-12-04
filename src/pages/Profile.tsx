import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import Header from '../components/layout/Header/Header';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';

export default function Profile() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(false);
    const [full_name, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [role, setRole] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (user) {
            setFullName(user.user_metadata?.full_name || '');
            setEmail(user.email || '');
            setRole(user.user_metadata?.role || '');
            setAvatarUrl(user.user_metadata?.avatar_url || null);
        }
    }, [user]);

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        if (password && password !== confirmPassword) {
            toast.error('As senhas não conferem.');
            setLoading(false);
            return;
        }

        try {
            const updates: any = {
                data: {
                    full_name,
                    role,
                    avatar_url: avatarUrl,
                },
            };

            if (email !== user?.email) {
                updates.email = email;
            }

            if (password) {
                updates.password = password;
            }

            const { error } = await supabase.auth.updateUser(updates);
            if (error) throw error;

            if (user) {
                const { error: publicError } = await supabase
                    .from('users')
                    .update({ full_name, avatar_url: avatarUrl })
                    .eq('id', user.id);

                if (publicError) console.warn('Error updating public user record:', publicError);
            }

            if (email !== user?.email) {
                toast.success('Solicitação de troca de e-mail enviada!', {
                    description: 'Verifique a caixa de entrada do seu NOVO e-mail para confirmar a alteração.',
                    duration: 8000,
                });
            } else {
                toast.success('Perfil atualizado com sucesso!');
            }

            setPassword('');
            setConfirmPassword('');

            if (email === user?.email) {
                window.location.reload();
            }
        } catch (error: any) {
            console.error('Error updating profile:', error);
            toast.error(`Erro ao atualizar perfil: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        if (!event.target.files || event.target.files.length === 0 || !user) return;

        const file = event.target.files[0];
        const fileExt = file.name.split('.').pop();
        const fileName = `${user.id}/${Math.random()}.${fileExt}`;

        try {
            setLoading(true);

            const { error: uploadError } = await supabase.storage
                .from('avatars')
                .upload(fileName, file, { upsert: true });

            if (uploadError) {
                if (uploadError.message.includes('Bucket not found')) {
                    toast.error('Bucket "avatars" não encontrado no Supabase Storage.');
                    throw uploadError;
                }
                throw uploadError;
            }

            const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
            const publicUrl = data.publicUrl;

            const { error: updateError } = await supabase.auth.updateUser({
                data: { avatar_url: publicUrl },
            });

            if (updateError) throw updateError;

            setAvatarUrl(publicUrl);
            toast.success('Foto de perfil atualizada!');
        } catch (error: any) {
            console.error('Error uploading avatar:', error);
            toast.error(`Erro ao fazer upload da foto: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="nf-page">
            <Header title="Meu Perfil" />

            <div className="nf-page__scroll">
                <div className="nf-page__container" style={{ maxWidth: '880px' }}>
                    <div className="nf-profile-layout">
                        {/* Left Avatar Card */}
                        <div className="nf-card nf-profile-avatar-box">
                            <div
                                className="nf-profile-avatar-trigger"
                                onClick={() => fileInputRef.current?.click()}
                                title="Alterar foto"
                            >
                                <div className="nf-avatar nf-avatar--xl nf-avatar--bordered">
                                    {avatarUrl ? (
                                        <img src={avatarUrl} alt="Avatar" className="nf-avatar__img" />
                                    ) : (
                                        <span>
                                            {full_name?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || 'U'}
                                        </span>
                                    )}
                                </div>
                                <div className="nf-profile-avatar-overlay">
                                    <span className="nf-icon nf-icon--xl">photo_camera</span>
                                </div>
                            </div>

                            <input
                                type="file"
                                ref={fileInputRef}
                                style={{ display: 'none' }}
                                accept="image/*"
                                onChange={handleAvatarUpload}
                            />

                            <div>
                                <h3 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                    {full_name || 'Seu Nome'}
                                </h3>
                                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>{email}</p>
                            </div>

                            <button
                                type="button"
                                disabled={loading}
                                onClick={() => fileInputRef.current?.click()}
                                className="nf-btn nf-btn--sm nf-btn--secondary"
                            >
                                <span className="nf-icon nf-icon--xs">photo_camera</span>
                                Alterar foto
                            </button>
                        </div>

                        {/* Right Form Card */}
                        <form onSubmit={handleUpdateProfile} className="nf-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            <div className="nf-form-grid-2">
                                <div>
                                    <label className="nf-label">Nome Completo</label>
                                    <input
                                        type="text"
                                        value={full_name}
                                        onChange={(e) => setFullName(e.target.value)}
                                        className="nf-input"
                                        placeholder="Ex: Neto Duque"
                                    />
                                </div>

                                <div>
                                    <label className="nf-label">Cargo / Função</label>
                                    <input
                                        type="text"
                                        value={role}
                                        onChange={(e) => setRole(e.target.value)}
                                        className="nf-input"
                                        placeholder="Ex: Gerente de Projetos"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="nf-label">E-mail</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="nf-input"
                                    placeholder="seu@email.com"
                                />
                                {(user as any)?.new_email && (
                                    <div
                                        style={{
                                            marginTop: '10px',
                                            padding: '10px 12px',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--status-warning-border)',
                                            backgroundColor: 'var(--status-warning-bg)',
                                            color: 'var(--status-warning)',
                                            fontSize: '12px',
                                            display: 'flex',
                                            alignItems: 'flex-start',
                                            gap: '8px',
                                        }}
                                    >
                                        <span className="nf-icon nf-icon--sm">info</span>
                                        <span>
                                            Alteração pendente para: <strong>{(user as any).new_email}</strong>. Verifique sua caixa de entrada para confirmar.
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '18px' }}>
                                <div className="nf-form-grid-2">
                                    <div>
                                        <label className="nf-label">Nova Senha (Opcional)</label>
                                        <input
                                            type="password"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            className="nf-input"
                                            placeholder="••••••••"
                                        />
                                    </div>

                                    <div>
                                        <label className="nf-label">Confirmar Senha</label>
                                        <input
                                            type="password"
                                            value={confirmPassword}
                                            onChange={(e) => setConfirmPassword(e.target.value)}
                                            className="nf-input"
                                            placeholder="••••••••"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px' }}>
                                <button type="submit" disabled={loading} className="nf-btn nf-btn--primary">
                                    {loading ? (
                                        <>
                                            <span className="nf-icon nf-icon--md nf-spin">progress_activity</span>
                                            Salvando...
                                        </>
                                    ) : (
                                        <>
                                            <span className="nf-icon nf-icon--md">save</span>
                                            Salvar Alterações
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
