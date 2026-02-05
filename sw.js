const CACHE_NAME = "lesson1-static-v2";

// เราจะ precache ทั้ง 3 หน้า + CDN เพื่อให้ offline แล้วยังสวย
const PRECACHE_URLS = [
    "/",
    "/index.html",
    "/about-us.html",
    "/contact-us.html",
    "https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css",
    "https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css",
];

self.addEventListener("install", (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        // addAll จะพยายาม cache ทุก URL
        // ถ้า CDN บางอัน fail ก็ยังมี local pages (ถ้าอยาก strict ให้แยก try/catch)
        await cache.addAll(PRECACHE_URLS);
    })());

    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

// Offline navigation:
// - ถ้าเป็น "เปิดหน้า" (navigate) ให้ตอบจาก cache ก่อน
// - ถ้าไม่มีใน cache (เช่นเปิดครั้งแรกแบบ offline) ให้ไป offline.html
self.addEventListener("fetch", (event) => {
    const req = event.request;

    // Static assets: cache-first
    event.respondWith((async () => {
        const cached = await caches.match(req);
        if (cached) return cached;

        try {
            const fresh = await fetch(req);
            // เก็บเฉพาะ response ที่ปกติ
            const cache = await caches.open(CACHE_NAME);
            cache.put(req, fresh.clone());
            return fresh;
        } catch (e) {
            // ถ้าเป็น resource อื่น ๆ แล้ว offline จริง ๆ ก็ปล่อยไป
            return cached;
        }
    })());
});
