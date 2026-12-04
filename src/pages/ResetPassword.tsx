import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useSettings } from '../contexts/SettingsContext';

export default function ResetPassword() {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const navigate = useNavigate();
    const { settings } = useSettings();

    useEffect(() => {
        const checkAccess = async () => {
            // Check for active session FIRST
            const { data: { session } } = await supabase.auth.getSession();

            if (session) {
                // User is authenticated (via recovery link or login), allow access
                return;
            }

            // Fallback: Check hash if session is not immediately available (rare)
            const hashParams = new URLSearchParams(window.location.hash.substring(1));
            const type = hashParams.get('type');

            if (type !== 'recovery' && type !== 'signup') {
                // No session and no valid hash -> invalid access
                toast.error('Link inválido ou expirado');
                navigate('/login');
            }
        };

        checkAccess();
    }, [navigate]);

    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();

        if (password !== confirmPassword) {
            toast.error('As senhas não coincidem');
            return;
        }

        if (password.length < 6) {
            toast.error('A senha deve ter pelo menos 6 caracteres');
            return;
        }

        setLoading(true);

        try {
            const { error } = await supabase.auth.updateUser({
                password: password
            });

            if (error) throw error;

            toast.success('Senha definida com sucesso!');
            setTimeout(() => {
                navigate('/login');
            }, 1500);
        } catch (err: any) {
            console.error(err);
            toast.error(err.message || 'Erro ao definir senha');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="nf-auth-page">
            {/* Background Pattern */}
            <div className="nf-auth-background">
                <div className="nf-auth-background-gradient"></div>
                <div className="nf-auth-topline"></div>
            </div>

            <div className="nf-auth-layout">
                <div className="nf-auth-panel">
                    {/* Branding Header */}
                    <div className="nf-auth-brand">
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
                                    {settings.company_name || 'NowFlow'}
                                </h1>
                            </>
                        )}
                        <p className="nf-auth-tagline">
                            Defina sua senha de acesso
                        </p>
                    </div>

                    {/* Reset Password Card */}
                    <div className="nf-auth-card">
                        <h2 className="nf-auth-card-title">
                            Criar Nova Senha
                        </h2>

                        <form className="nf-auth-form" onSubmit={handleResetPassword}>
                            {/* Password Field */}
                            <div>
                                <label className="nf-auth-label" htmlFor="password">
                                    Nova Senha
                                </label>
                                <div className="nf-auth-field nf-auth-field--password">
                                    <input
                                        id="password"
                                        name="password"
                                        type={showPassword ? "text" : "password"}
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

                            {/* Confirm Password Field */}
                            <div>
                                <label className="nf-auth-label" htmlFor="confirmPassword">
                                    Confirmar Senha
                                </label>
                                <div className="nf-auth-field nf-auth-field--password">
                                    <input
                                        id="confirmPassword"
                                        name="confirmPassword"
                                        type={showConfirmPassword ? "text" : "password"}
                                        required
                                        placeholder="••••••••"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="nf-auth-input nf-auth-input--password"
                                    />
                                    <div
                                        className="nf-auth-password-toggle"
                                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                    >
                                        <span className="material-symbols-outlined">
                                            {showConfirmPassword ? 'visibility_off' : 'visibility'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Submit Button */}
                            <div>
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="nf-auth-submit"
                                >
                                    {loading ? 'Definindo Senha...' : 'Definir Senha'}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Footer */}
                    <p className="nf-auth-footer">
                        © {new Date().getFullYear()} NowFlow Inc. Todos os direitos reservados.
                    </p>
                </div>
            </div>
        </div>
    );
}
