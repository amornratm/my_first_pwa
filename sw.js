// sw.js (Lesson_1) - Simple offline navigation for 3 static pages

const CACHE_NAME = "lesson1-static-v2";

// เราจะ precache ทั้ง 3 หน้า + CDN เพื่อให้ offline แล้วยังสวย
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/about-us.html",
  "/contact-us.html",
  "/inventories.html",
  "/user.html",
  "/offline.html",
  "/user-profile-idb.html",
  "https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css",
  "https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // addAll จะพยายาม cache ทุก URL
      // ถ้า CDN บางอัน fail ก็ยังมี local pages (ถ้าอยาก strict ให้แยก try/catch)
      await cache.addAll(PRECACHE_URLS);
    })(),
  );

  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

// Offline navigation:
// - ถ้าเป็น "เปิดหน้า" (navigate) ให้ตอบจาก cache ก่อน
// - ถ้าไม่มีใน cache (เช่นเปิดครั้งแรกแบบ offline) ให้ไป offline.html
self.addEventListener("fetch", async (event) => {
  const req = event.request;
  if (req.mode === "navigate") {
    console.log("Handling navigation request for", req);
    event.respondWith(
      (async () => {
        const cached = await caches.match(req);
        if (cached) return cached;

        return caches.match("/offline.html");
      })(),
    );
    return;
  }


  if (req.method === "GET" && (req.url.includes("api/v1/inventories"))) {
    event.respondWith(networkFirst(req));
    return;
  }

  // if (req.method === "GET" && req.url.includes("/api/v1/user")) {
  //     event.respondWith(staleWhileRevalidate(req));
  //     return;
  // }

  // Static assets: cache-first
  event.respondWith(
    (async () => {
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
    })(),
  );
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);

  try {
    // 1) พยายามเอาจาก network ก่อน
    const fresh = await fetch(req);

    // 2) ถ้าได้ 200 เก็บลง cache ไว้ใช้ตอน offline
    if (fresh && fresh.ok) {
      cache.put(req, fresh.clone());
    }

    return fresh;
  } catch (e) {
    // 3) ถ้า network พัง → เอาจาก cache
    const cached = await cache.match(req);
    if (cached) return cached;

    // 4) ไม่มี cache เลย → ส่ง error response แบบง่าย
    return new Response(JSON.stringify([]), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  }
}


async function staleWhileRevalidate(req) {
    const cache = await caches.open(CACHE_NAME);
    console.log("[staleWhileRevalidate] for Request", req.url);
    const cached = await cache.match(req.url, { ignoreVary: true });
    console.log("[staleWhileRevalidate] for Cache", cached);

    // ✅ Background update - always fetch to revalidate
    const networkPromise = fetch(req)
        .then(async (fresh) => {
            if (fresh && fresh.ok) {
                const old = await cache.match(req.url, { ignoreVary: true });

                // เปรียบเทียบ response เพื่อดูว่าเปลี่ยนหรือไม่
                const oldText = old ? await old.text() : null;
                const freshClone = fresh.clone();
                const freshText = await freshClone.text();
                const changed = oldText !== freshText;

                // บันทึก cache ใหม่
                await cache.put(req, fresh.clone());

                // ส่ง message ถ้าข้อมูลเปลี่ยน
                if (changed) {
                    const clients = await self.clients.matchAll();
                    for (const client of clients) {
                        client.postMessage({
                            type: "USER_API_UPDATED",
                            data: freshText
                        });
                    }
                }
            }
            return fresh;
        })
        .catch(() => null);

    // ถ้ามี cache คืนทันที + background update
    if (cached) {
        console.log("ฉันมี USER Cache");
        return cached;
    }

    // ไม่มี cache รอ network
    return (await networkPromise) ?? new Response(JSON.stringify([]), {
        headers: { "Content-Type": "application/json" },
    });
}
