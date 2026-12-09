import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isChunkLoadError, reloadOnceForChunkError } from '../utils/chunkRecovery';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null,
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('Uncaught error:', error, errorInfo);
        if (isChunkLoadError(error)) {
            reloadOnceForChunkError();
        }
    }

    public render() {
        if (this.state.hasError) {
            const isChunkError = isChunkLoadError(this.state.error);
            return (
                <div className="nf-error-page">
                    <div className="nf-card nf-error-card">
                        <div
                            style={{
                                width: '64px',
                                height: '64px',
                                margin: '0 auto 18px',
                                borderRadius: '9999px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: isChunkError ? 'var(--status-info-bg)' : 'var(--status-danger-bg)',
                                color: isChunkError ? 'var(--status-info)' : 'var(--status-danger)',
                            }}
                        >
                            <span className="nf-icon" style={{ fontSize: '32px' }}>
                                {isChunkError ? 'system_update' : 'error_outline'}
                            </span>
                        </div>

                        <h1 style={{ margin: '0 0 8px', fontSize: '22px', fontWeight: 700 }}>
                            {isChunkError ? 'Nova versão disponível' : 'Ops! Algo deu errado.'}
                        </h1>
                        <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                            {isChunkError
                                ? 'Uma atualização do NowFlow foi publicada. Recarregue a página para continuar.'
                                : 'O sistema encontrou um erro inesperado ao tentar exibir esta tela.'}
                        </p>

                        {!isChunkError && (
                            <div className="nf-error-card__code">
                                {this.state.error?.message || 'Unknown Error'}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginTop: '20px', flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                onClick={() => window.location.reload()}
                                className="nf-btn nf-btn--primary"
                            >
                                Recarregar Página
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    window.location.href = '/dashboard';
                                }}
                                className="nf-btn nf-btn--secondary"
                            >
                                Voltar ao Início
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
