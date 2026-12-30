/**
 * UED Calculate Theme & Color Palette Engine
 * Modes: light | dark | system
 * 6 curated presets: Xanh UED, Hồng Sakura, Vàng Hướng Dương, Xanh Ngọc Mint, Tím Lavender, Cam Hoàng Hôn
 * Plus arbitrary custom #RRGGBB accent color derivation.
 */

export const THEME_CACHE_KEY = 'uedcalc_theme_cache';

export const THEME_PALETTES = [
    {
        id: 'ued_blue',
        name: 'Xanh UED',
        primary: '#2455D6',
        deep: '#173E9B',
        bright: '#3975EE',
        light: '#E8F0FF',
        darkTint: 'rgba(57, 117, 238, 0.22)',
    },
    {
        id: 'pink',
        name: 'Hồng Sakura',
        primary: '#DB2777',
        deep: '#9D174D',
        bright: '#EC4899',
        light: '#FCE7F3',
        darkTint: 'rgba(236, 72, 153, 0.22)',
    },
    {
        id: 'yellow',
        name: 'Vàng Hướng Dương',
        primary: '#D97706',
        deep: '#92400E',
        bright: '#F59E0B',
        light: '#FEF3C7',
        darkTint: 'rgba(245, 158, 11, 0.22)',
    },
    {
        id: 'mint',
        name: 'Xanh Ngọc Mint',
        primary: '#059669',
        deep: '#065F46',
        bright: '#10B981',
        light: '#D1FAE5',
        darkTint: 'rgba(16, 185, 129, 0.22)',
    },
    {
        id: 'purple',
        name: 'Tím Lavender',
        primary: '#7C3AED',
        deep: '#5B21B6',
        bright: '#8B5CF6',
        light: '#EDE9FE',
        darkTint: 'rgba(139, 92, 246, 0.24)',
    },
    {
        id: 'coral',
        name: 'Cam Hoàng Hôn',
        primary: '#EA580C',
        deep: '#9A3412',
        bright: '#F97316',
        light: '#FFEDD5',
        darkTint: 'rgba(249, 115, 22, 0.22)',
    },
];

function clampByte(n) {
    return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex) {
    const clean = String(hex || '').trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 36, g: 85, b: 214 };
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16),
    };
}

function rgbToHex(r, g, b) {
    return '#' + [r, g, b]
        .map((v) => clampByte(v).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
}

export function deriveCustomPalette(hex) {
    const cleanHex = /^#[0-9a-fA-F]{6}$/.test(String(hex || '').trim())
        ? String(hex).trim().toUpperCase()
        : '#2455D6';
    const { r, g, b } = hexToRgb(cleanHex);
    const deep = rgbToHex(r * 0.7, g * 0.7, b * 0.7);
    const bright = rgbToHex(r + (255 - r) * 0.22, g + (255 - g) * 0.22, b + (255 - b) * 0.22);
    const light = rgbToHex(r + (255 - r) * 0.88, g + (255 - g) * 0.88, b + (255 - b) * 0.88);
    const darkTint = `rgba(${r}, ${g}, ${b}, 0.24)`;
    return {
        id: 'custom',
        name: 'Tùy chỉnh',
        primary: cleanHex,
        deep,
        bright,
        light,
        darkTint,
    };
}

export function getPalette(accentId, customColor) {
    if (accentId === 'custom') return deriveCustomPalette(customColor);
    return THEME_PALETTES.find((p) => p.id === accentId) || THEME_PALETTES[0];
}

export function resolveThemeMode(mode) {
    if (mode === 'dark') return 'dark';
    if (mode === 'system') {
        if (typeof window !== 'undefined' && window.matchMedia) {
            return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        return 'light';
    }
    return 'light';
}

export const TEXT_SIZES = { normal: 'Thường', large: 'Lớn', xlarge: 'Rất lớn' };

export function applyTheme({ theme = 'light', accentId = 'ued_blue', customColor = '#2455D6', textSize = 'normal' } = {}) {
    const resolvedMode = resolveThemeMode(theme);
    const pal = getPalette(accentId, customColor);
    const root = document.documentElement;
    root.dataset.theme = resolvedMode;
    root.dataset.accent = pal.id;
    root.dataset.size = TEXT_SIZES[textSize] ? textSize : 'normal';
    root.style.setProperty('--blue', pal.primary);
    root.style.setProperty('--blue-deep', pal.deep);
    root.style.setProperty('--blue-bright', pal.bright);
    root.style.setProperty('--blue-light', resolvedMode === 'dark' ? pal.darkTint : pal.light);

    // Trong app Android nền phía sau giờ và pin là nền của app: nền sáng thì chữ tối, nền tối thì chữ sáng.
    window.Capacitor?.Plugins?.SystemBars?.setStyle({ style: resolvedMode === 'dark' ? 'DARK' : 'LIGHT' })?.catch?.(() => {});

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', pal.primary);

    try {
        localStorage.setItem(THEME_CACHE_KEY, JSON.stringify({
            theme: ['light', 'dark', 'system'].includes(theme) ? theme : 'light',
            textSize: root.dataset.size,
            accentId: pal.id,
            customColor: pal.id === 'custom' ? pal.primary : (customColor || '#2455D6'),
        }));
    } catch (_e) { /* ignore storage quota */ }

    return { resolvedMode, palette: pal };
}

export function renderThemeControlsHtml({ theme = 'light', accentId = 'ued_blue', customColor = '#2455D6', textSize = 'normal' } = {}) {
    const safeMode = ['light', 'dark', 'system'].includes(theme) ? theme : 'light';
    const safeAccent = accentId || 'ued_blue';
    const safeCustom = /^#[0-9a-fA-F]{6}$/.test(String(customColor || '')) ? customColor : '#2455D6';
    return `
        <div class="stack" style="gap:12px;">
            <div>
                <div class="xs fw-700 muted" style="margin-bottom:6px;">Chế độ sáng / tối</div>
                <div class="segmented" style="width:100%;">
                    <button type="button" class="seg-btn ${safeMode === 'light' ? 'active' : ''}" data-tmode="light">Sáng</button>
                    <button type="button" class="seg-btn ${safeMode === 'dark' ? 'active' : ''}" data-tmode="dark">Tối</button>
                    <button type="button" class="seg-btn ${safeMode === 'system' ? 'active' : ''}" data-tmode="system">Theo máy</button>
                </div>
            </div>
            <div>
                <div class="xs fw-700 muted" style="margin-bottom:6px;">Cỡ chữ</div>
                <div class="segmented" style="width:100%;">
                    ${Object.entries(TEXT_SIZES).map(([k, n]) => `<button type="button" class="seg-btn ${(TEXT_SIZES[textSize] ? textSize : 'normal') === k ? 'active' : ''}" data-tsize="${k}">${n}</button>`).join('')}
                </div>
            </div>
            <div>
                <div class="xs fw-700 muted" style="margin-bottom:6px;">Chọn bảng màu (6 màu sẵn + tùy chỉnh)</div>
                <div class="swatch-grid">
                    ${THEME_PALETTES.map((p) => `
                        <button type="button" class="swatch-btn ${safeAccent === p.id ? 'active' : ''}" data-taccent="${p.id}">
                            <span class="swatch-dot" style="background:linear-gradient(135deg, ${p.bright}, ${p.deep});"></span>
                            <span class="xs fw-700">${p.name}</span>
                        </button>
                    `).join('')}
                </div>
            </div>
            <div class="row-between" style="border:1px solid var(--border);border-radius:12px;padding:8px 12px;">
                <label for="themeCustomColor" class="small fw-700" style="cursor:pointer;">Màu tùy chỉnh của bạn</label>
                <div class="row" style="gap:8px;">
                    <input type="color" id="themeCustomColor" value="${safeCustom}" style="width:36px;height:28px;border:none;background:none;cursor:pointer;padding:0;" />
                    <button type="button" class="btn ${safeAccent === 'custom' ? 'btn-primary' : 'btn-outline'} btn-sm" id="btnUseCustomColor">Áp dụng màu này</button>
                </div>
            </div>
        </div>
    `;
}

export function bindThemeControls(root, initial, onChange) {
    const state = {
        theme: ['light', 'dark', 'system'].includes(initial?.theme) ? initial.theme : 'light',
        accentId: initial?.accentId || 'ued_blue',
        textSize: TEXT_SIZES[initial?.textSize] ? initial.textSize : 'normal',
        customColor: /^#[0-9a-fA-F]{6}$/.test(String(initial?.customColor || '')) ? initial.customColor : '#2455D6',
    };

    const syncUi = () => {
        root.querySelectorAll('[data-tmode]').forEach((b) => {
            b.classList.toggle('active', b.dataset.tmode === state.theme);
        });
        root.querySelectorAll('[data-tsize]').forEach((b) => {
            b.classList.toggle('active', b.dataset.tsize === state.textSize);
        });
        root.querySelectorAll('[data-taccent]').forEach((b) => {
            b.classList.toggle('active', b.dataset.taccent === state.accentId);
        });
        const customBtn = root.querySelector('#btnUseCustomColor');
        if (customBtn) {
            customBtn.classList.toggle('btn-primary', state.accentId === 'custom');
            customBtn.classList.toggle('btn-outline', state.accentId !== 'custom');
        }
    };

    const commit = () => {
        applyTheme(state);
        syncUi();
        if (onChange) onChange({ ...state });
    };

    root.querySelectorAll('[data-tmode]').forEach((b) => {
        b.addEventListener('click', () => {
            state.theme = b.dataset.tmode;
            commit();
        });
    });
    root.querySelectorAll('[data-tsize]').forEach((b) => {
        b.addEventListener('click', () => {
            state.textSize = b.dataset.tsize;
            commit();
        });
    });
    root.querySelectorAll('[data-taccent]').forEach((b) => {
        b.addEventListener('click', () => {
            state.accentId = b.dataset.taccent;
            commit();
        });
    });
    const colorInp = root.querySelector('#themeCustomColor');
    const customBtn = root.querySelector('#btnUseCustomColor');
    if (colorInp) {
        colorInp.addEventListener('input', () => {
            state.customColor = colorInp.value.toUpperCase();
            state.accentId = 'custom';
            commit();
        });
    }
    if (customBtn && colorInp) {
        customBtn.addEventListener('click', () => {
            state.customColor = colorInp.value.toUpperCase();
            state.accentId = 'custom';
            commit();
        });
    }
}
