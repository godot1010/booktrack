// Book612 영어판 베스트셀러: /api/nyt?list=fiction|nonfiction
// 뉴욕타임스 Books API의 '종이책+전자책 합산' 소설/비소설 순위(매주 갱신, 15권)를 가져온다.
// 키는 코드에 넣지 않고 Cloudflare 환경변수 NYT_API_KEY에서 읽는다(하루 500번·1분 5번 한도 → 6시간 저장해서 나눠 준다).
// 뉴욕타임스 이용 조건: 화면에 "Data provided by The New York Times"를 적는다(앱의 순위 칸 아래에 있음).
// 대답 모양은 한국어판 /api/popular와 같다: {items:[{rank,title,author,publisher,isbn,cover,summary,genre}], kind:"nyt", list, date}

const CACHE_HOURS = 6;
const LISTS = { fiction: "combined-print-and-e-book-fiction", nonfiction: "combined-print-and-e-book-nonfiction" };

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const list = url.searchParams.get("list") === "nonfiction" ? "nonfiction" : "fiction";
  const check = url.searchParams.get("check");
  const cacheKey = new Request(`https://booktrack-cache/nyt/${list}?v=1`);
  const cache = caches.default;
  if (!check) { const hit = await cache.match(cacheKey); if (hit) return hit; }
  if (!env.NYT_API_KEY) return json({ error: "no_key" }, 500);

  let d;
  try {
    const r = await fetch(`https://api.nytimes.com/svc/books/v3/lists/current/${LISTS[list]}.json?api-key=${encodeURIComponent(env.NYT_API_KEY)}`,
      { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!r.ok) return json({ error: "nyt_" + r.status }, 502);
    d = await r.json();
  } catch (e) { return json({ error: "nyt_fail", detail: String(e.message || e.name) }, 502); }

  const books = d?.results?.books || [];
  const items = books.map(b => ({
    rank: b.rank,
    title: titleCase(b.title || ""),
    author: (b.author || "").trim(),
    publisher: (b.publisher || "").trim(),
    isbn: /^\d{13}$/.test(b.primary_isbn13 || "") ? b.primary_isbn13 : "",
    cover: /^https:\/\/storage\.googleapis\.com\/du-prd\/books\//.test(b.book_image || "") ? b.book_image : "",
    summary: (b.description || "").trim(),
    genre: list === "fiction" ? "소설" : "",
  })).filter(x => x.title);
  if (items.length < 5) return json({ error: "too_few", n: items.length }, 502);

  const res = json({ list, kind: "nyt", date: d.results.published_date || "", items }, 200,
    { "cache-control": `public, max-age=${CACHE_HOURS * 3600}` });
  waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

// 뉴욕타임스 제목은 전부 대문자("THE WOMEN") → 보통 제목 모양으로("The Women")
const SMALL = /^(a|an|and|the|of|in|on|to|for|at|by|or|with|from|as|but|nor)$/;
function titleCase(t) {
  return t.trim().toLowerCase().replace(/(^|[\s:(\-"“/])([a-z][a-z']*)/g, (m, p, w, i) =>
    p + (i > 0 && p === " " && SMALL.test(w) ? w : w[0].toUpperCase() + w.slice(1)));
}

const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj),
  { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
