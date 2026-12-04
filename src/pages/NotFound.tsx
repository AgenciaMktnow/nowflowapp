
import { useNavigate } from 'react-router-dom';
import { useSettings } from '../contexts/SettingsContext';

export default function NotFound() {
    const navigate = useNavigate();
    const { settings } = useSettings();

    return (
        <div className="nf-not-found">
            {/* Background Effects (Subtle Neon Glow) */}
            <div className="nf-not-found-glow"></div>

            <div className="nf-not-found-content">
                {/* Logo */}
                <div className="nf-not-found-brand">
                    <div className="nf-not-found-logo" style={{ backgroundImage: `url("${settings.logo_dark_url || 'https://lh3.googleusercontent.com/aida-public/AB6AXuB24_ZfT5X-sHKLttEZrmZar0qRv82CJJoVclokr6vYhyK6Xda1MQvRK_M0kB-K1AEEG17vCBCtSpAJXsA0EYTmAc7f7m7WVDTna75o4axavHe6391KJuJtRMdSSRJq-4da07WvwAqgB0Vbw-D11RJtPUgGBHO4Kj5lJGYHmOvIbZoGGSDqdjccux4psjAaYN0fHpWj5EPA6JCFFV2OqxROgun0VeDZs51SsX1v9AQvu5ZV4iSd6mPil7PWjacPo8rZp6Zl1CDKHd8'}")` }}></div>
                    <h2>{settings.company_name || 'NowFlow'}</h2>
                </div>

                {/* 404 Text */}
                <h1 className="nf-not-found-code">
                    404
                </h1>

                {/* Message */}
                <p className="nf-not-found-message">
                    Ops! Parece que essa página se perdeu no fluxo.
                </p>
                <p className="nf-not-found-help">
                    O link que você tentou acessar não existe ou foi movido.
                </p>

                {/* Action Button */}
                <button
                    onClick={() => navigate('/dashboard')}
                    className="nf-not-found-button"
                >
                    <span className="material-symbols-outlined">dataset</span>
                    Voltar para Dashboard
                </button>
            </div>

            {/* Footer decoration */}
            <div className="nf-not-found-footer">
                NowFlow &copy; {new Date().getFullYear()}
            </div>
        </div>
    );
}
