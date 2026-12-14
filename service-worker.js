// ========================================
// GymFlow Progressive Web App
// Service Worker v2
// ========================================

/* global self, caches, Request, Response, URL */

const CACHE_NAME = "gymflow-offline-v2";

const CACHE_PREFIX = "gymflow-offline-";

const APP_SCOPE = self.registration.scope;

const OFFLINE_URL = new URL(
    "offline.html",
    APP_SCOPE
).href;


// ========================================
// 安裝 Service Worker
// ========================================

self.addEventListener("install", event => {

    event.waitUntil(

        (async () => {

            const cache = await caches.open(
                CACHE_NAME
            );

            await cache.add(
                new Request(OFFLINE_URL, {
                    cache: "reload"
                })
            );

            await self.skipWaiting();

            console.log(
                "[GymFlow SW] 安裝成功"
            );

        })()

    );

});


// ========================================
// 啟用 Service Worker
// ========================================

self.addEventListener("activate", event => {

    event.waitUntil(

        (async () => {

            const keys = await caches.keys();

            await Promise.all(

                keys

                    .filter(key =>

                        key.startsWith(CACHE_PREFIX) &&

                        key !== CACHE_NAME

                    )

                    .map(key => caches.delete(key))

            );

            await self.clients.claim();

            console.log(
                "[GymFlow SW] 啟用成功"
            );

        })()

    );

});


// ========================================
// 網路請求管理
// ========================================

self.addEventListener("fetch", event => {

    const request = event.request;

    // 不處理 POST 或其他資料寫入請求

    if (request.method !== "GET") {

        return;

    }

    const url = new URL(request.url);

    // 不處理 Firebase 或外部網站

    if (url.origin !== self.location.origin) {

        return;

    }

    // 只處理 GymFlow 專案範圍

    if (!url.href.startsWith(APP_SCOPE)) {

        return;

    }

    // 只處理網頁導航

    if (request.mode !== "navigate") {

        return;

    }

    // 優先從網路取得最新網頁

    event.respondWith(

        (async () => {

            try {

                return await fetch(request);

            } catch (error) {

                console.warn(
                    "[GymFlow SW] 網路連線失敗",
                    error
                );

                const cache = await caches.open(
                    CACHE_NAME
                );

                const offlinePage = await cache.match(
                    OFFLINE_URL
                );

                if (offlinePage) {

                    return offlinePage;

                }

                return new Response(

                    "GymFlow 目前沒有網路連線。",

                    {

                        status: 503,

                        headers: {

                            "Content-Type":
                                "text/plain; charset=UTF-8"

                        }

                    }

                );

            }

        })()

    );

});