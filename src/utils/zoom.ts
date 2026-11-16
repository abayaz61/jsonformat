// Icerik alani zoom'u (page.tsx): slider ve Ctrl+tekerlek ayni sinir/kademeyi kullanir.
export const ZOOM_MIN = 50;
export const ZOOM_MAX = 200;
export const ZOOM_STEP = 10;
export const ZOOM_DEFAULT = 100;

// Bir adim icin gereken birikmis piksel. Fare centigi (~100px) tek adim; trackpad pinch'in
// cok sayida kucuk olayi ise birikerek adim uretir, her olayda zoom ziplamaz.
const WHEEL_STEP_THRESHOLD_PX = 50;
const LINE_HEIGHT_PX = 40;
const PAGE_HEIGHT_PX = 800;

export function accumulateWheelSteps(
    accumulated: number,
    deltaY: number,
    deltaMode: number
): { steps: number; accumulated: number } {
    const scale = deltaMode === 1 ? LINE_HEIGHT_PX : deltaMode === 2 ? PAGE_HEIGHT_PX : 1;
    const total = accumulated + deltaY * scale;
    if (Math.abs(total) < WHEEL_STEP_THRESHOLD_PX) {
        return { steps: 0, accumulated: total };
    }
    // Tekerlek yukari (deltaY < 0) = yakinlastir
    return { steps: total < 0 ? 1 : -1, accumulated: 0 };
}

export function stepZoom(level: number, steps: number): number {
    const base = Number.isFinite(level) ? Math.round(level / ZOOM_STEP) * ZOOM_STEP : ZOOM_DEFAULT;
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, base + steps * ZOOM_STEP));
}

// page.tsx icerik alanini transform: scale(level / 100) ile olcekler.
export function zoomScale(level: number): number {
    return Number.isFinite(level) && level > 0 ? level / 100 : 1;
}

// Monaco, getBoundingClientRect ile olctugu (olceklenmis) widget boyutunu kendi olceksiz
// koordinatinda kullanir; transform altinda hover/oneri popup'lari kayar ve kirpilir.
// Bu stil dis olcegi tersine cevirir, boylece Monaco olceksiz bir alanda calisir.
export function counterZoomStyle(level: number): { transform: string; width: string; height: string } {
    const scale = zoomScale(level);
    return {
        transform: `scale(${1 / scale})`,
        width: `${scale * 100}%`,
        height: `${scale * 100}%`,
    };
}

// Olcek tersine cevrildigi icin zoom Monaco'ya yazi boyutu olarak verilir.
export function scaledFontSize(baseFontSize: number, level: number): number {
    return Math.round(baseFontSize * zoomScale(level) * 10) / 10;
}

export function zoomPx(px: number, level: number): number {
    return Math.round(px * zoomScale(level));
}

// Monaco varsayilanlari (editorOptions: verticalScrollbarSize 14, horizontalScrollbarSize 12,
// lineDecorationsWidth 10). Zoom yalnizca fontSize'a verilirse bunlar sabit kalir ve editor
// cercevesi icerige gore orantisiz gorunur; hepsi ayni oranda olceklenir.
const MONACO_VERTICAL_SCROLLBAR_PX = 14;
const MONACO_HORIZONTAL_SCROLLBAR_PX = 12;
const MONACO_LINE_DECORATIONS_PX = 10;

export function scaledEditorChrome(level: number, paddingPx: number, lineDecorationsWidthPx = MONACO_LINE_DECORATIONS_PX) {
    return {
        padding: { top: zoomPx(paddingPx, level), bottom: zoomPx(paddingPx, level) },
        lineDecorationsWidth: zoomPx(lineDecorationsWidthPx, level),
        scrollbar: {
            verticalScrollbarSize: zoomPx(MONACO_VERTICAL_SCROLLBAR_PX, level),
            horizontalScrollbarSize: zoomPx(MONACO_HORIZONTAL_SCROLLBAR_PX, level),
        },
    };
}

// Ctrl+0 (macOS'ta Cmd+0) dahili zoom'u sifirlar. Shift/Alt'li kombinasyonlar disarida:
// Ctrl+Alt Windows'ta AltGr'dir ve klavye duzenine gore karakter girmek icin kullanilir.
export function isZoomResetShortcut(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
    return e.key === '0' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey;
}
