import { memo, useState } from 'react';

interface UserAvatarProps {
    user?: {
        full_name?: string;
        avatar_url?: string | null;
        email?: string;
    } | null;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
    showBorder?: boolean;
    className?: string;
}

const SIZE_MAP: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', { px: number; fontSize: number }> = {
    xs: { px: 20, fontSize: 9 },
    sm: { px: 24, fontSize: 10 },
    md: { px: 32, fontSize: 12 },
    lg: { px: 40, fontSize: 14 },
    xl: { px: 64, fontSize: 18 },
};

const UserAvatar = ({ user, size = 'sm', showBorder = false, className = '' }: UserAvatarProps) => {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);

    const dimensions =
        typeof size === 'number'
            ? { width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.36)) }
            : { width: SIZE_MAP[size].px, height: SIZE_MAP[size].px, fontSize: SIZE_MAP[size].fontSize };

    const fullName = user?.full_name || user?.email || '?';
    const avatarUrl = user?.avatar_url;
    const showImage = Boolean(avatarUrl && failedUrl !== avatarUrl);

    const initials =
        fullName !== '?'
            ? fullName
                  .split(' ')
                  .map(n => n[0])
                  .join('')
                  .substring(0, 2)
                  .toUpperCase()
            : '?';

    return (
        <div
            className={`nf-avatar ${showBorder ? 'nf-avatar--bordered' : ''} ${className}`.trim()}
            style={dimensions}
            title={fullName}
        >
            {showImage && avatarUrl ? (
                <img
                    src={avatarUrl}
                    alt={fullName}
                    className="nf-avatar__img"
                    onError={() => setFailedUrl(avatarUrl)}
                />
            ) : (
                <span>{initials}</span>
            )}
        </div>
    );
};

export default memo(UserAvatar);
