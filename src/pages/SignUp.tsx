import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';

export default function Signup() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);

    // Form State
    const [fullName, setFullName] = useState('');
    const [companyName, setCompanyName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!fullName || !companyName || !email || !password) {
            toast.warning('Por favor, preencha todos os campos.');
            return;
        }

        if (password.length < 6) {
            toast.warning('A senha deve ter pelo menos 6 caracteres.');
            return;
        }

        setLoading(true);

        try {
            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        full_name: fullName,
                        company_name: companyName,
                        is_owner: true // CRITICAL: This bypasses whitelist and triggers Org creation
                    }
                }
            });

            if (error) {
                // Friendly error mapping
                if (error.message.includes('already registered')) throw new Error('Este e-mail já está cadastrado.');
                throw error;
            }

            if (data.user) {
                toast.success('Conta criada com sucesso!');
                toast.info('Verifique seu e-mail para confirmar o cadastro.', { duration: 5000 });
                // Redirect to login or wait for email confirmation?
                // Usually Supabase requires confirmation by default unless disabled.
                // Let's redirect to login.
                navigate('/login');
            }
        } catch (error: any) {
            console.error('Signup Error:', error);
            toast.error(error.message || 'Erro ao criar conta.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="nf-auth-page nf-auth-page--signup">
            <div className="nf-auth-panel nf-auth-panel--signup">
                {/* Header */}
                <div className="nf-auth-brand">
                    <div className="nf-auth-signup-logo-wrap">
                        <Link to="/" className="nf-auth-brand-link">
                            <img src="/Logo-nowflow-banco.png" alt="NowFlow Logo" className="nf-auth-logo" />
                        </Link>
                    </div>
                    <h2 className="nf-auth-signup-title">
                        Comece grátis no NowFlow
                    </h2>
                    <p className="nf-auth-tagline">
                        Crie seu espaço de trabalho e organize sua agência em minutos.
                    </p>
                </div>

                {/* Form Card */}
                <div className="nf-auth-card nf-auth-card--signup">
                    <form onSubmit={handleSignup} className="nf-auth-form nf-auth-form--spaced">

                        {/* Nome Completo */}
                        <div>
                            <label className="nf-auth-label nf-auth-label--uppercase">
                                Seu Nome
                            </label>
                            <input
                                type="text"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="Ex: João Silva"
                                className="nf-auth-input"
                                required
                            />
                        </div>

                        {/* Nome da Empresa */}
                        <div>
                            <label className="nf-auth-label nf-auth-label--uppercase nf-auth-label-row">
                                <span>Nome da Empresa</span>
                                <span className="nf-auth-workspace-badge">Será seu Workspace</span>
                            </label>
                            <input
                                type="text"
                                value={companyName}
                                onChange={(e) => setCompanyName(e.target.value)}
                                placeholder="Ex: Minha Agência Criativa"
                                className="nf-auth-input"
                                required
                            />
                        </div>

                        {/* Email */}
                        <div>
                            <label className="nf-auth-label nf-auth-label--uppercase">
                                E-mail Profissional
                            </label>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="seu@email.com"
                                className="nf-auth-input"
                                required
                            />
                        </div>

                        {/* Senha */}
                        <div>
                            <label className="nf-auth-label nf-auth-label--uppercase">
                                Senha
                            </label>
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                className="nf-auth-input"
                                required
                            />
                        </div>

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="nf-auth-submit nf-auth-submit--signup"
                        >
                            <div className="nf-auth-submit-content">
                                {loading ? (
                                    <span className="material-symbols-outlined nf-auth-spin">progress_activity</span>
                                ) : (
                                    <>
                                        <span>Criar Conta Grátis</span>
                                        <span className="material-symbols-outlined nf-auth-arrow">arrow_forward</span>
                                    </>
                                )}
                            </div>
                        </button>
                    </form>

                    <div className="nf-auth-login-prompt">
                        <span>Já tem uma conta? </span>
                        <Link to="/login" className="nf-auth-inline-link nf-auth-inline-link--bold">
                            Fazer Login
                        </Link>
                    </div>
                </div>

                {/* Footer / Trust */}
                <div className="nf-auth-footer">
                    <p>Ao se cadastrar, você concorda com nossos Termos de Uso.</p>
                </div>
            </div>
        </div>
    );
}
