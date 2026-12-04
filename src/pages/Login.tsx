import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { authService } from '../services/auth.service';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const navigate = useNavigate();
    const { session } = useAuth();
    const { settings } = useSettings();

    if (session) {
        navigate('/');
    }

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const { error } = await authService.signIn({
                email,
                password,
            });

            if (error) throw error;

            toast.success('Login realizado com sucesso!');
            navigate('/');
        } catch (err: any) {
            console.error(err);
            toast.error(err.message || 'Erro ao realizar login');
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        try {
            const { error } = await authService.signInWithGoogle();
            if (error) throw error;
        } catch (error) {
            console.error("Google Login Cancelled/Failed:", error);
            // Discrete Neon Toast for Cancellation/Error
            toast.message('Login cancelado ou não concluído.', {
                style: {
                    border: '1px solid #13ec5b', // Neon Green Border
                    color: '#fff',
                    backgroundColor: 'rgba(19, 236, 91, 0.1)'
                },
                description: 'Feche a janela apenas se não quiser logar.'
            });
        }
    };

    const [showForgotPassword, setShowForgotPassword] = useState(false);
    const [resetEmail, setResetEmail] = useState('');
    const [resetLoading, setResetLoading] = useState(false);

    // Fallback: Check for recovery hash if we landed on login page mistakenly
    useEffect(() => {
        if (window.location.hash.includes('type=recovery')) {
            console.log("Login: Recovery hash detected, redirecting to /reset-password");
            navigate('/reset-password');
        }
    }, [navigate]);

    const handleForgotPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setResetLoading(true);
        try {
            const redirectUrl = `${window.location.origin}/auth/callback`;
            console.log('Sending recovery email with redirect:', redirectUrl);
            const { error } = await authService.resetPasswordForEmail(resetEmail, redirectUrl);
            if (error) throw error;
            toast.success('Email de recuperação enviado! Verifique sua caixa de entrada.');
            setShowForgotPassword(false);
            setResetEmail('');
        } catch (error: any) {
            console.error(error);
            toast.error(error.message || 'Erro ao enviar email de recuperação');
        } finally {
            setResetLoading(false);
        }
    };

    return (
        <div className="nf-auth-page">
            {/* Background Pattern - Subtle Neon Glow */}
            <div className="nf-auth-background">
                <div className="nf-auth-background-gradient"></div>
                <div className="nf-auth-topline"></div>
            </div>

            <div className="nf-auth-layout">
                <div className="nf-auth-panel">
                    {/* Branding Header */}
                    <div className="nf-auth-brand">
                        <Link to="/" className="nf-auth-brand-link">
                            {settings.logo_dark_url ? (
                                <img
                                    src={settings.logo_dark_url}
                                    alt="Logo"
                                    className="nf-auth-logo"
                                />
                            ) : (
                                <>
                                    <div className="nf-auth-brand-mark">
                                        <span className="material-symbols-outlined">all_inclusive</span>
                                    </div>
                                    <h1 className="nf-auth-brand-title">
                                        {settings.company_name || 'Nowflow'}
                                    </h1>
                                </>
                            )}
                        </Link>
                        <p className="nf-auth-tagline">
                            Produtividade em sincronia.
                        </p>
                    </div>

                    {/* Login Card */}
                    <div className="nf-auth-card">
                        <h2 className="nf-auth-card-title">
                            Acesse sua conta
                        </h2>

                        <form className="nf-auth-form" onSubmit={handleLogin}>

                            {/* Email Field */}
                            <div>
                                <label className="nf-auth-label" htmlFor="email">
                                    E-mail ou Usuário
                                </label>
                                <div className="nf-auth-field">
                                    <input
                                        id="email"
                                        name="email"
                                        type="email"
                                        autoComplete="email"
                                        required
                                        placeholder="exemplo@nowflow.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="nf-auth-input"
                                    />
                                </div>
                            </div>

                            {/* Password Field */}
                            <div>
                                <div className="nf-auth-label-row">
                                    <label className="nf-auth-label" htmlFor="password">
                                        Senha
                                    </label>
                                        <button
                                            type="button"
                                            onClick={() => setShowForgotPassword(true)}
                                            className="nf-auth-inline-link"
                                        >
                                            Esqueci minha senha
                                        </button>
                                </div>
                                <div className="nf-auth-field nf-auth-field--password">
                                    <input
                                        id="password"
                                        name="password"
                                        type={showPassword ? "text" : "password"}
                                        autoComplete="current-password"
                                        required
                                        placeholder="••••••••"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="nf-auth-input nf-auth-input--password"
                                    />
                                    <div
                                        className="nf-auth-password-toggle"
                                        onClick={() => setShowPassword(!showPassword)}
                                    >
                                        <span className="material-symbols-outlined">
                                            {showPassword ? 'visibility_off' : 'visibility'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Submit Button */}
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="nf-auth-submit"
                                >
                                    {loading ? 'Entrando...' : 'Entrar'}
                                </button>
                        </form>

                        <div className="nf-auth-divider nf-auth-divider--spaced">
                            <div aria-hidden="true"><div></div></div>
                            <div>
                                <span>
                                    Ou continue com
                                </span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleGoogleLogin}
                            className="nf-auth-google-button"
                        >
                            <svg className="nf-auth-google-icon" viewBox="0 0 24 24">
                                <path
                                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                    fill="#4285F4"
                                />
                                <path
                                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                    fill="#34A853"
                                />
                                <path
                                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                    fill="#FBBC05"
                                />
                                <path
                                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                    fill="#EA4335"
                                />
                            </svg>
                            Entrar com Google
                        </button>

                        {/* Divider */}
                        <div className="nf-auth-divider">
                            <div aria-hidden="true"><div></div></div>
                            <div>
                                <span>
                                    Novo no Nowflow?
                                </span>
                            </div>
                        </div>

                        {/* Create Account Link */}
                        <div className="nf-auth-create-account-wrap">
                            <Link to="/signup" className="nf-auth-create-account">
                                Criar uma conta
                            </Link>
                        </div>
                    </div>

                    {/* Footer Links */}
                    <p className="nf-auth-footer">
                        © {new Date().getFullYear()} NowFlow Inc. Todos os direitos reservados.
                        <br />
                        <a href="#" className="nf-auth-footer-link">Privacidade</a> · <a href="#" className="nf-auth-footer-link">Termos</a>
                    </p>
                </div>
            </div>

            {/* Forgot Password Modal */}
            {showForgotPassword && (
                <div className="nf-auth-dialog-overlay">
                    <div className="nf-auth-dialog">
                        <button
                            onClick={() => setShowForgotPassword(false)}
                            className="nf-auth-dialog-close"
                        >
                            <span className="material-symbols-outlined">close</span>
                        </button>

                        <div className="nf-auth-dialog-heading">
                            <div>
                                <span className="material-symbols-outlined">lock_reset</span>
                            </div>
                            <h3>Recuperar Senha</h3>
                            <p>
                                Digite seu email para receber um link de redefinição de senha.
                            </p>
                        </div>

                        <form onSubmit={handleForgotPassword} className="nf-auth-form">
                            <div>
                                <label className="nf-auth-label" htmlFor="resetEmail">
                                    Email cadastrado
                                </label>
                                <input
                                    id="resetEmail"
                                    type="email"
                                    required
                                    value={resetEmail}
                                    onChange={(e) => setResetEmail(e.target.value)}
                                    placeholder="seu@email.com"
                                    className="nf-auth-input"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={resetLoading}
                                className="nf-auth-submit"
                            >
                                {resetLoading ? 'Enviando...' : 'Enviar Link de Recuperação'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
