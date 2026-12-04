import React, { useState } from 'react';

import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useSettings } from '../contexts/SettingsContext';

export default function SetupPassword() {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const { settings } = useSettings();

    const handleSetup = async (e: React.FormEvent) => {
        e.preventDefault();

        if (password.length < 6) {
            toast.error('A senha deve ter pelo menos 6 caracteres.');
            return;
        }

        if (password !== confirmPassword) {
            toast.error('As senhas não coincidem.');
            return;
        }

        setLoading(true);

        try {
            // 1. Update Password in Auth
            const { error: updateError } = await supabase.auth.updateUser({ password: password });
            if (updateError) throw updateError;

            // 2. Clear flags in Database
            const { error: rpcError } = await supabase.rpc('complete_password_setup');
            if (rpcError) throw rpcError;

            // 3. Success
            toast.success('Senha definida com sucesso! Bem-vindo ao NowFlow.');

            // Force reload to refresh context state or just navigate
            // Reloading is safer to ensure AuthContext picks up new DB state if it re-fetches
            window.location.href = '/';

        } catch (error: any) {
            console.error('Error setting password:', error);
            toast.error(error.message || 'Erro ao definir senha. Tente novamente.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="nf-auth-page nf-auth-page--setup">
            {/* Background Pattern */}
            <div className="nf-auth-background">
                <div className="nf-auth-background-gradient"></div>
                <div className="nf-auth-topline"></div>
            </div>

            <div className="nf-auth-panel nf-auth-panel--setup">
                {/* Branding */}
                <div className="nf-auth-brand">
                    {settings.logo_dark_url ? (
                        <img
                            src={settings.logo_dark_url}
                            alt="Logo"
                            className="nf-auth-logo nf-auth-logo--large-gap"
                        />
                    ) : (
                        <div className="nf-auth-brand-mark nf-auth-brand-mark--large-gap">
                            <span className="material-symbols-outlined">all_inclusive</span>
                        </div>
                    )}
                    <h1 className="nf-auth-setup-title">
                        Bem-vindo ao Time!
                    </h1>
                    <p className="nf-auth-tagline">
                        Para sua segurança, defina sua senha de acesso pessoal.
                    </p>
                </div>

                {/* Form Card */}
                <div className="nf-auth-card">
                    <form onSubmit={handleSetup} className="nf-auth-form nf-auth-form--roomy">

                        {/* New Password */}
                        <div>
                            <label className="nf-auth-label nf-auth-label--with-space">
                                Nova Senha
                            </label>
                            <div className="nf-auth-field nf-auth-field--password">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="nf-auth-input nf-auth-input--password"
                                    placeholder="Mínimo 6 caracteres"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="nf-auth-password-toggle"
                                >
                                    <span className="material-symbols-outlined">
                                        {showPassword ? 'visibility_off' : 'visibility'}
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Confirm Password */}
                        <div>
                            <label className="nf-auth-label nf-auth-label--with-space">
                                Confirmar Senha
                            </label>
                            <input
                                type={showPassword ? "text" : "password"}
                                required
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="nf-auth-input"
                                placeholder="Confirme sua senha"
                            />
                        </div>

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="nf-auth-submit"
                        >
                            {loading ? (
                                <span className="nf-auth-submit-content">
                                    <span className="nf-auth-button-spinner"></span>
                                    Salvando...
                                </span>
                            ) : (
                                'Definir Senha e Entrar'
                            )}
                        </button>

                    </form>
                </div>
            </div>
        </div>
    );
}
