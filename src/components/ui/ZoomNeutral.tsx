'use client';

import React from 'react';
import { counterZoomStyle } from '@/utils/zoom';

interface ZoomNeutralProps {
    zoomLevel: number;
    children: React.ReactNode;
}

// Icerik alaninin transform: scale zoom'unu kendi alt agacinda geri alir. Monaco editorleri
// bunun icinde render edilir ve zoom'u yazi boyutu olarak alir (scaledFontSize); aksi halde
// hover/oneri popup'lari olcekli olcum yuzunden kayar ve editorun disina tasip kirpilir.
// DOM yapisi zoom 100'de de ayni kalir: kosullu render editoru yeniden mount ederdi.
export function ZoomNeutral({ zoomLevel, children }: ZoomNeutralProps) {
    return (
        <div className="zoom-neutral">
            <div className="zoom-neutral-inner" style={counterZoomStyle(zoomLevel)}>
                {children}
            </div>
        </div>
    );
}
