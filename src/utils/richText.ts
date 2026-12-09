type RgbaColor = {
    r: number;
    g: number;
    b: number;
    a: number;
};

function parseCssColor(raw: string | null | undefined): RgbaColor | null {
    if (!raw) return null;
    const value = raw.trim().toLowerCase();
    if (!value || value === 'inherit' || value === 'initial' || value === 'unset' || value === 'currentcolor') {
        return null;
    }
    if (value === 'transparent') {
        return { r: 0, g: 0, b: 0, a: 0 };
    }
    if (value === 'white') {
        return { r: 255, g: 255, b: 255, a: 1 };
    }
    if (value === 'black') {
        return { r: 0, g: 0, b: 0, a: 1 };
    }

    const hexMatch = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
    if (hexMatch) {
        const hex = hexMatch[1];
        if (hex.length === 3) {
            return {
                r: parseInt(hex[0] + hex[0], 16),
                g: parseInt(hex[1] + hex[1], 16),
                b: parseInt(hex[2] + hex[2], 16),
                a: 1,
            };
        }
        return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16),
            a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
        };
    }

    const rgbMatch = value.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
    if (rgbMatch) {
        let alpha = 1;
        if (rgbMatch[4] !== undefined) {
            alpha = rgbMatch[4].endsWith('%')
                ? parseFloat(rgbMatch[4]) / 100
                : parseFloat(rgbMatch[4]);
        }
        return {
            r: Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[1])))),
            g: Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[2])))),
            b: Math.min(255, Math.max(0, Math.round(parseFloat(rgbMatch[3])))),
            a: Number.isFinite(alpha) ? alpha : 1,
        };
    }

    return null;
}

function getRelativeLuminance({ r, g, b }: RgbaColor): number {
    const channel = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function getEffectiveBackgroundLuminance(el: HTMLElement, root: HTMLElement): number | null {
    let current: HTMLElement | null = el;
    while (current && current !== root) {
        const bgColor = parseCssColor(current.style.backgroundColor || current.getAttribute('bgcolor'));
        if (bgColor && bgColor.a > 0.25) {
            return getRelativeLuminance(bgColor);
        }
        current = current.parentElement;
    }
    return null;
}

/**
 * Normalizes inline text colors inside stored rich-text HTML so legacy dark-mode
 * white text stays readable in Light Mode (and black text stays readable in Dark Mode),
 * while preserving accent colors (red, blue, orange, etc.) and elements with explicit backgrounds.
 */
export function normalizeRichTextForTheme(
    html: string,
    theme: 'light' | 'dark',
    options?: { stripTaskLists?: boolean }
): string {
    if (!html) return '';

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    if (options?.stripTaskLists) {
        doc.querySelectorAll('ul[data-type="taskList"]').forEach((ul) => ul.remove());
    }

    const elements = doc.body.querySelectorAll<HTMLElement>('[style], font[color]');
    elements.forEach((el) => {
        const rawColor = el.style.color || el.getAttribute('color');
        const parsed = parseCssColor(rawColor);
        if (!parsed || parsed.a <= 0.2) return;

        const bgLum = getEffectiveBackgroundLuminance(el, doc.body);
        if (bgLum !== null) {
            // Element sits on its own explicit background (e.g., a white callout box); keep its contrast intact.
            return;
        }

        const textLum = getRelativeLuminance(parsed);
        const shouldResetInLight = theme === 'light' && textLum > 0.68;
        const shouldResetInDark = theme === 'dark' && textLum < 0.22;

        if (shouldResetInLight || shouldResetInDark) {
            el.style.removeProperty('color');
            if (el.hasAttribute('color')) {
                el.removeAttribute('color');
            }
        }
    });

    return doc.body.innerHTML;
}
