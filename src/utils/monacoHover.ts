// Monaco hover kutusunun yuksekligini editor alanina gore acar.
//
// Monaco (0.55, CDN) hover yuksekligini kod icinde max(editor/4, 250px) ile sinirlar ve bunu
// ayarla degistirmeye izin vermez; zoom'da yazi buyudugu icin JWT payload'i bu kutuda kaydirma
// gerektirir. Ayrica kullanilabilir alani pencereye gore hesaplar, oysa .content-panels
// overflow:hidden oldugu icin editorden tasan hover kirpilir.
//
// Bu dosya Monaco'nun DISA ACIK OLMAYAN ContentHoverWidget metotlarini yamar. Ic yapi
// beklenenden farkliysa hicbir seye dokunmaz ve false doner; o durumda Monaco'nun varsayilan
// davranisi (250px + kaydirma) gecerli kalir, uygulama bozulmaz.

// Hover ile editor kenari arasinda birakilan bosluk
const EDGE_PADDING_PX = 8;

interface DimensionLike {
    width: number;
    height: number;
}

interface LineBox {
    top: number;
    height: number;
}

interface ContentHoverWidgetLike {
    _editor: {
        getScrolledVisiblePosition(position: unknown): LineBox | null;
        getLayoutInfo(): { height: number };
    };
    _renderedHover?: { showAtPosition?: unknown };
    _resizableNode: { maxSize: DimensionLike };
    _availableVerticalSpaceAbove(position: unknown): number | undefined;
    _availableVerticalSpaceBelow(position: unknown): number | undefined;
    _updateMaxDimensions(): void;
    _setHoverWidgetMaxDimensions(width: number | string, height: number | string): void;
}

interface EditorLike {
    getContribution(id: string): unknown;
}

export function hoverSpaceInEditor(lineTop: number, lineHeight: number, editorHeight: number) {
    return {
        above: Math.max(0, lineTop - EDGE_PADDING_PX),
        below: Math.max(0, editorHeight - lineTop - lineHeight - EDGE_PADDING_PX),
    };
}

function findContentHoverWidget(editor: EditorLike): ContentHoverWidgetLike | null {
    const controller = editor.getContribution('editor.contrib.contentHover') as
        { _getOrCreateContentWidget?: () => { _contentHoverWidget?: unknown } } | null;
    const widget = controller?._getOrCreateContentWidget?.()?._contentHoverWidget as
        Partial<ContentHoverWidgetLike> | undefined;
    const isExpectedShape = !!widget
        && typeof widget._editor?.getScrolledVisiblePosition === 'function'
        && typeof widget._editor?.getLayoutInfo === 'function'
        && typeof widget._availableVerticalSpaceAbove === 'function'
        && typeof widget._availableVerticalSpaceBelow === 'function'
        && typeof widget._updateMaxDimensions === 'function'
        && typeof widget._setHoverWidgetMaxDimensions === 'function'
        && typeof widget._resizableNode?.maxSize?.height === 'number';
    return isExpectedShape ? (widget as ContentHoverWidgetLike) : null;
}

export function fitContentHoverToEditor(editor: EditorLike): boolean {
    let widget: ContentHoverWidgetLike | null;
    try {
        widget = findContentHoverWidget(editor);
    } catch {
        return false;
    }
    if (!widget) {
        return false;
    }
    const hover = widget;

    const spaceAround = (position: unknown) => {
        const line = hover._editor.getScrolledVisiblePosition(position);
        return line ? hoverSpaceInEditor(line.top, line.height, hover._editor.getLayoutInfo().height) : undefined;
    };

    // Ust/alt secimini (Monaco _findPositionPreference) ve kullanici boyutlandirmasini da
    // editor sinirlarina gore yaptirir.
    hover._availableVerticalSpaceAbove = (position) => spaceAround(position)?.above;
    hover._availableVerticalSpaceBelow = (position) => spaceAround(position)?.below;

    const updateMaxDimensions = hover._updateMaxDimensions.bind(hover);
    hover._updateMaxDimensions = () => {
        updateMaxDimensions();
        const position = hover._renderedHover?.showAtPosition;
        const space = position ? spaceAround(position) : undefined;
        if (!space) {
            return;
        }
        const current = hover._resizableNode.maxSize;
        const height = Math.max(current.height, space.above, space.below);
        if (height === current.height) {
            return;
        }
        const DimensionCtor = current.constructor as new (width: number, height: number) => DimensionLike;
        hover._resizableNode.maxSize = new DimensionCtor(current.width, height);
        hover._setHoverWidgetMaxDimensions(current.width, height);
    };
    return true;
}
