

interface QuotaProgressBarProps {
    current: number;
    max?: number; // Optional because Enterprise might be null/unlimited
    label?: string; // e.g. "users"
    showText?: boolean;
    compact?: boolean;
}

export function QuotaProgressBar({ current, max, label, showText = true, compact = false }: QuotaProgressBarProps) {
    // If no limit or unlimited, assume safe
    if (!max || max > 99999) {
        return (
            <div className="nf-admin-quota">
                {showText && <span className="nf-admin-quota-unlimited">{current} (Ilimitado)</span>}
                <div className={`nf-admin-quota-track ${compact ? 'nf-admin-quota-track--compact' : ''}`}>
                    <div className="nf-admin-quota-fill nf-admin-quota-fill--unlimited" />
                </div>
            </div>
        );
    }

    const percentage = Math.min(100, (current / max) * 100);

    // Color Logic
    let colorClass = 'nf-admin-quota-fill--normal';
    if (percentage >= 90) colorClass = 'nf-admin-quota-fill--critical';
    else if (percentage >= 70) colorClass = 'nf-admin-quota-fill--warning';

    return (
        <div className="nf-admin-quota nf-admin-quota--limited">
            {showText && (
                <div className="nf-admin-quota-label">
                    <span>{current} de {max} {label}</span>
                </div>
            )}
            <div className={`nf-admin-quota-track ${compact ? 'nf-admin-quota-track--compact' : ''}`}>
                <div
                    className={`nf-admin-quota-fill ${colorClass}`}
                    style={{ width: `${percentage}%` }}
                />
            </div>
        </div>
    );
}
