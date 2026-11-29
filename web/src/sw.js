const CACHE = "bunkmate-shell-__BUNKMATE_VERSION__";
const SHELL = [
  "/",
  "/manifest.webmanifest",
  "/favicon-light.png",
  "/favicon-dark.png",
  "/icons/apple-touch-icon.png",
  "/icons/apple-touch-icon-light.png",
  "/icons/apple-touch-icon-dark.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll([
        ...SHELL,
        "/fonts/Ionicons.ttf",
        ...self.__BUNKMATE_PRECACHE__,
      ]);
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) => key.startsWith("bunkmate-shell-") && key !== CACHE,
              )
              .map((key) => caches.delete(key)),
          ),
        ),
      self.clients.claim(),
    ]),
  );
});

self.addEventListener("message", (event) => {
  const { type, pathname } = event.data ?? {};
  if (
    type !== "cache-page" ||
    typeof pathname !== "string" ||
    !/^\/(?:[a-z-]+(?:\/\d+)?)?$/.test(pathname) ||
    pathname.startsWith("/api")
  )
    return;
  const url = new URL(pathname, self.location.origin);
  event.waitUntil(
    fetch(url)
      .then(async (response) => {
        if (
          response.ok &&
          response.headers.get("content-type")?.includes("text/html")
        ) {
          await (await caches.open(CACHE)).put(url, response);
        }
      })
      .catch(() => undefined),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  )
    return;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (
            response.ok &&
            response.headers.get("content-type")?.includes("text/html")
          ) {
            await (await caches.open(CACHE)).put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return (
            cached ??
            (url.pathname !== "/"
              ? Response.redirect(new URL("/", url))
              : Response.error())
          );
        }),
    );
  } else if (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/fonts/")
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      })(),
    );
  }
});
