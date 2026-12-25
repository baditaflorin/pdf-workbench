// v2: v1 answered every visit from its first copy, so a returning visitor
// never got a newer page. The page itself now comes from the network first.
const cacheName = "pdf-workbench-v2";
const shellAssets = [
  "/pdf-workbench/",
  "/pdf-workbench/index.html",
  "/pdf-workbench/favicon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          shellAssets.map((url) => new Request(url, { cache: "reload" })),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        // Other apps on this address keep their own caches.
        keys.filter(
          (key) => key.startsWith("pdf-workbench-") && key !== cacheName,
        ),
      )
      .then(async (oldKeys) => {
        await Promise.all(oldKeys.map((key) => caches.delete(key)));
        await self.clients.claim();

        if (oldKeys.length > 0) {
          // An open page still runs the old code, whose files are gone now.
          // Not awaited: the reload itself waits for this worker.
          const pages = await self.clients.matchAll({ type: "window" });
          pages.forEach((page) => {
            page.navigate(page.url).catch(() => undefined);
          });
        }
      }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (
    request.method !== "GET" ||
    !new URL(request.url).pathname.startsWith("/pdf-workbench/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches
              .open(cacheName)
              .then((cache) => cache.put("/pdf-workbench/", clone));
          }

          return response;
        })
        .catch(() => caches.match("/pdf-workbench/")),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }

      return fetch(request).then((response) => {
        if (response.ok && request.destination !== "document") {
          const clone = response.clone();
          caches.open(cacheName).then((cache) => cache.put(request, clone));
        }

        return response;
      });
    }),
  );
});
