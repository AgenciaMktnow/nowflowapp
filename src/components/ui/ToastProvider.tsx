import { Toaster } from 'sonner';
import { useTheme } from '../../contexts/ThemeContext';

export function ToastProvider() {
    const { theme } = useTheme();

    return (
        <Toaster
            position="top-right"
            theme={theme}
            richColors
            closeButton
            toastOptions={{
                classNames: {
                    toast: 'nf-toast',
                    success: 'nf-toast--success',
                    error: 'nf-toast--error',
                    info: 'nf-toast--info',
                    warning: 'nf-toast--warning',
                },
            }}
        />
    );
}
