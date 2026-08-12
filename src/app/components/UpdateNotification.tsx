
"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { isTauri } from "@/utils/tauri";

export default function UpdateNotification() {
    const [showReload, setShowReload] = useState(false);
    const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

    useEffect(() => {
        // Tauri ortamında Service Worker kullanma (native update mekanizması var)
        if (isTauri()) {
            return;
        }

        if (typeof window !== "undefined" && "serviceWorker" in navigator) {
            // Development modunda next.config.ts sw.js'yi üretmediği için 404 hatası verir.
            // Bu yüzden development modunda Service Worker kaydetmeyi atla.
            if (process.env.NODE_ENV === "development") {
                return;
            }

            // Register the service worker
            navigator.serviceWorker
                .register("/sw.js")
                .then((registration) => {
                    // Check if there's already a waiting worker
                    if (registration.waiting) {
                        setWaitingWorker(registration.waiting);
                        setShowReload(true);
                    }

                    // Listener for new updates found
                    registration.addEventListener("updatefound", () => {
                        const newWorker = registration.installing;
                        if (newWorker) {
                            newWorker.addEventListener("statechange", () => {
                                if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                                    // New update available and ready to activate
                                    setWaitingWorker(newWorker);
                                    setShowReload(true);
                                }
                            });
                        }
                    });
                })
                .catch((error) => {
                    console.error("Service Worker registration failed:", error);
                });

            // Yeni service worker kontrolu devraldiginda sayfayi yenile.
            // ONEMLI: ilk ziyarette henuz controller yoktur; SW kurulup
            // aktiflesince controllerchange yine tetiklenir. Kosulsuz reload
            // her yeni ziyaretcide gereksiz bir tam sayfa yeniden yuklemesine
            // ve GA'nin her yeni kullaniciyi iki page_view saymasina yol
            // aciyordu. Yalnizca ONCEDEN bir controller varsa, yani gercek
            // bir guncelleme oldugunda yenile.
            const hadController = !!navigator.serviceWorker.controller;
            let refreshing = false;
            navigator.serviceWorker.addEventListener("controllerchange", () => {
                if (!hadController || refreshing) {
                    return;
                }
                refreshing = true;
                window.location.reload();
            });
        }
    }, []);

    const reloadPage = () => {
        if (waitingWorker) {
            waitingWorker.postMessage({ type: "SKIP_WAITING" });
        }
        setShowReload(false);
    };

    if (!showReload) return null;

    return (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto z-50 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="bg-slate-800 border border-slate-700 rounded-lg shadow-lg p-4 flex items-center gap-4 w-full sm:max-w-md">
                <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-white">Update Available</h3>
                    <p className="text-xs text-slate-400 mt-1">
                        A new version of the app is available.
                    </p>
                </div>
                <button
                    onClick={reloadPage}
                    className="flex shrink-0 items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-md transition-colors"
                >
                    <RefreshCw className="w-3 h-3" />
                    Refresh
                </button>
            </div>
        </div>
    );
}
