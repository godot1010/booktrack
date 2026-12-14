// Book612 표지 통로: /api/cover?u=<표지 주소>
// 표지 사진 서버(카카오 등)는 다른 사이트가 사진을 그림(canvas)에 넣어 내보내는 것을 막는다(CORS 없음).
// '사진으로 보내기' 카드에 표지를 넣으려고, 우리 서버가 표지를 받아 같은 주소에서 돌려준다.
// 아무 주소나 받아 주면 남이 통로로 쓸 수 있어서, 앱이 쓰는 표지 서버만 허락하고 사진만 돌려준다.
// 영어판: Google Books(books.google.com) · Open Library(covers.openlibrary.org → archive.org로 넘겨줌)
const OK_HOST = /(^|\.)(kakaocdn\.net|daumcdn\.net|nl\.go\.kr|archive\.org)$|^image\.(aladin\.co\.kr|yes24\.com)$|^books\.google\.com$|^books\.googleusercontent\.com$|^covers\.openlibrary\.org$/;
const MAX_BYTES = 2_000_000;

export async function onRequestGet({ request, waitUntil }) {
  let target;
  try { target = new URL(new URL(request.url).searchParams.get("u") || ""); } catch { return new Response("bad url", { status: 400 }); }
  // 뉴욕타임스 순위 표지는 storage.googleapis.com 중 뉴욕타임스 폴더만
  const nytCover = target.hostname === "storage.googleapis.com" && target.pathname.startsWith("/du-prd/books/");
  if (!/^https?:$/.test(target.protocol) || !(OK_HOST.test(target.hostname) || nytCover)) return new Response("not allowed", { status: 403 });

  const cacheKey = new Request("https://booktrack-cache/cover/" + encodeURIComponent(target.href));
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let up;
  try { up = await fetch(target.href, { signal: AbortSignal.timeout(8000), cf: { cacheTtl: 2592000 } }); }
  catch { return new Response("upstream", { status: 502 }); }
  const type = up.headers.get("content-type") || "";
  if (!up.ok || !/^image\/(jpeg|png|webp|gif)/.test(type)) return new Response("not image", { status: 502 });
  const body = await up.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return new Response("too big", { status: 502 });

  const res = new Response(body, { headers: { "content-type": type, "cache-control": "public, max-age=2592000" } });
  waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
