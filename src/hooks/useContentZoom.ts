'use client';

import { useLocalStorage } from '@/hooks/useLocalStorage';
import { ZOOM_DEFAULT } from '@/utils/zoom';

// Icerik alani zoom seviyesi (yuzde). page.tsx yazar; Monaco yuzeyleri yazi boyutu icin okur.
// Ayni anahtari kullanan hook'lar useLocalStorage'in custom event'i ile senkron kalir.
export function useContentZoom() {
    return useLocalStorage<number>('json-formatter-zoom', ZOOM_DEFAULT);
}
