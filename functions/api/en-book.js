// Book612 영어판 책 찾기 서버
//   /api/en-book?isbn=9780141036144  → 책 한 권 (바코드)
//   /api/en-book?q=animal farm        → 15권 목록 (제목·지은이 검색)
// 한국어판은 카카오(/api/book, /api/search)를 쓰고, 영어판은 여기서 Google Books → 안 되면 Open Library.
// Google Books는 키 없이도 되지만 하루 한도가 작아서, 형이 Cloudflare에 GOOGLE_BOOKS_KEY를 넣으면 그 키를 쓴다(없어도 동작).
// 대답 모양은 한국어판과 같게 맞춘다: 한 권 {isbn,title,author,publisher,cover,summary,genre}, 목록 {q, items:[…]}.
// genre는 앱에 저장되는 한국어 값(소설·시·수필·인문·자기계발·어린이·만화)으로 바꿔 준다. 못 정하면 빈칸.

const TIMEOUT_MS = 8000;
const UA = "Book612/1.0 (https://booktrack.pages.dev; personal reading log)";

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const isbn = String(url.searchParams.get("isbn") || "").replace(/[^0-9Xx]/g, "").toUpperCase();
  const q = String(url.searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!isbn && q.length < 2) return json({ error: "short_query" }, 400);
  if (isbn && !/^(\d{13}|\d{9}[\dX])$/.test(isbn)) return json({ error: "bad_isbn" }, 400);

  const cacheKey = new Request(`https://booktrack-cache/en-book/${isbn ? "isbn/" + isbn : "q/" + encodeURIComponent(q.toLowerCase())}?v=9`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const key = env.GOOGLE_BOOKS_KEY || "";
  let items = null, failed = [];
  // 1) Google Books
  try {
    const gq = isbn ? `isbn:${isbn}` : q;
    const p = new URLSearchParams({ q: gq, maxResults: isbn ? "3" : "15", printType: "books" });
    if (!isbn) p.set("langRestrict", "en");   // 검색 목록은 영어 책만(타밀어판 같은 다른 언어 판이 섞이지 않게)
    if (key) p.set("key", key);
    const r = await get(`https://www.googleapis.com/books/v1/volumes?${p}`);
    if (r.ok) items = ((await r.json()).items || []).map(fromGoogle).filter(b => b.title)
      // 구글이 영어로 잘못 표시한 한국어·일본어·중국어 책은 뺀다(예: 'The Hobbit' 검색에 『반지의 제왕』 한국어판)
      .filter(b => isbn || /[가-힣]/.test(q) || !/[가-힣ぁ-んァ-ン一-龥]/.test(b.title))
      // 출판 전 자리만 잡아 둔 가짜 항목('Untitled KN', 'To Be Confirmed') 빼기
      .filter(b => isbn || !/^(untitled|tbc|to be confirmed)\b/i.test(b.title) && !/^(to be confirmed|tbc)\b/i.test(b.author));
    else failed.push(`google ${r.status}`);
  } catch (e) { failed.push(`google ${e.name}`); }
  // 2) 못 찾았거나 막혔으면 Open Library
  if (!items || !items.length) {
    try { items = isbn ? await olIsbn(isbn) : await olSearch(q); }
    catch (e) { failed.push(`openlibrary ${e.name}`); }
  }
  if (!items) return json({ error: "upstream", detail: failed.join(", ") }, 502);

  let res;
  if (isbn && items[0]) {
    // 구글에 책 소개·출판사가 없으면 Open Library에서 채운다
    const b = items[0];
    if (!b.summary || !b.publisher) {
      const ol = await olIsbn(isbn).catch(() => []);
      if (ol[0]) { b.summary = b.summary || ol[0].summary; b.publisher = b.publisher || ol[0].publisher; b.genre = b.genre || ol[0].genre; }
    }
  }
  if (isbn) {
    const b = items[0];
    if (!b) res = json({ error: "not_found" }, 404, { "cache-control": "public, max-age=86400" });
    else res = json({ ...b, isbn: b.isbn || (isbn.length === 13 ? isbn : b.isbn) }, 200, { "cache-control": "public, max-age=2592000" });
  } else {
    res = json({ q, items }, 200, { "cache-control": "public, max-age=86400" });
  }
  waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

// 구글 자료에 가끔 전부 소문자로 온 제목·이름이 있어서(harry potter and …) 낱말 첫 글자를 대문자로
const SMALL = /^(a|an|and|the|of|in|on|to|for|at|by|or|with)$/;
const fixCase = t => !t || t !== t.toLowerCase() || !/[a-z]/.test(t) ? t
  : t.replace(/(^|[\s:(\-".])([a-z][a-z']*)/g, (m, p, w, i) => p + (i > 0 && p === " " && SMALL.test(w) ? w : w[0].toUpperCase() + w.slice(1)));

function fromGoogle(it) {
  const v = it.volumeInfo || {};
  const ids = v.industryIdentifiers || [];
  const isbn = (ids.find(x => x.type === "ISBN_13") || {}).identifier || "";
  const img = v.imageLinks || {};
  const cover = (img.thumbnail || img.smallThumbnail || "").replace(/^http:/, "https:").replace(/&edge=curl/, "");
  return {
    title: fixCase(clean([v.title, v.subtitle].filter(Boolean).join(": "))),
    author: (v.authors || []).map(x => fixCase(clean(x))).filter(Boolean).join(", "),
    publisher: clean(v.publisher),
    year: String(v.publishedDate || "").slice(0, 4),
    isbn: /^\d{13}$/.test(isbn) ? isbn : "",
    cover,
    summary: shorten(clean(v.description), 900),
    genre: genreFrom(v.categories || [], v.maturityRating),
  };
}

async function olIsbn(isbn) {
  const r = await get(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
  if (!r.ok) throw new Error("ol " + r.status);
  const d = Object.values(await r.json())[0];
  if (!d) return [];
  const summary = await olSummary(isbn).catch(() => "");
  return [{
    title: clean([d.title, d.subtitle].filter(Boolean).join(": ")),
    author: (d.authors || []).map(a => clean(a.name)).filter(Boolean).join(", "),
    publisher: clean((d.publishers || [])[0]?.name),
    year: (String(d.publish_date || "").match(/\d{4}/) || [""])[0],
    isbn: isbn.length === 13 ? isbn : "",
    cover: d.cover?.medium || d.cover?.large || "",
    summary,
    genre: genreFrom((d.subjects || []).map(s => s.name), ""),
  }];
}

// Open Library 책 소개: ISBN → 판(edition) → 작품(work)의 description
async function olSummary(isbn) {
  const e = await get(`https://openlibrary.org/isbn/${isbn}.json`);
  if (!e.ok) return "";
  const ed = await e.json();
  let desc = ed.description;
  if (!desc && ed.works?.[0]?.key) {
    const w = await get(`https://openlibrary.org${ed.works[0].key}.json`);
    if (w.ok) desc = (await w.json()).description;
  }
  const text = typeof desc === "string" ? desc : desc?.value || "";
  // 끝에 붙는 출처 표시('([source][1])', '----------' 아래 목록)를 뗀다
  return shorten(clean(text.split(/\n-{3,}|\(\[source\]/)[0].replace(/\[([^\]]+)\]\[\d+\]/g, "$1")), 900);
}

async function olSearch(q) {
  const p = new URLSearchParams({ q, lang: "en", limit: "15", fields: "title,subtitle,author_name,publisher,first_publish_year,isbn,cover_i" });
  const r = await get(`https://openlibrary.org/search.json?${p}`);
  if (!r.ok) throw new Error("ol " + r.status);
  return ((await r.json()).docs || []).filter(d => d.title).map(d => ({
    title: clean([d.title, d.subtitle].filter(Boolean).join(": ")),
    author: (d.author_name || []).slice(0, 3).map(clean).join(", "),
    publisher: "",   // 여러 판의 출판사가 섞여 와서 비워 둔다(ISBN으로 다시 찾을 때 채움)
    year: String(d.first_publish_year || ""),
    // 한 작품에 여러 나라 판의 ISBN이 섞여 오므로 영어권 판(978-0, 978-1)을 먼저 고른다
    isbn: (d.isbn || []).find(x => /^978[01]\d{9}$/.test(x)) || (d.isbn || []).find(x => /^97[89]\d{10}$/.test(x)) || "",
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "",
    summary: "",
    genre: "",
  }));
}

// 영어 분류 이름 → 앱의 한국어 종류 값(앱은 그릴 때 다시 영어로 보여 준다)
function genreFrom(cats, maturity) {
  const c = cats.join(" | ").toLowerCase();
  if (!c) return "";
  if (/comics|graphic novel|manga/.test(c)) return "만화";
  if (/juvenile|children/.test(c)) return "어린이";
  if (/poetry/.test(c)) return "시";
  if (/fiction|novel/.test(c)) return "소설";
  if (/essays|literary collections/.test(c)) return "수필";
  if (/self-help|business|personal growth|success/.test(c)) return "자기계발";
  if (/philosophy|history|social science|psychology|religion|literary criticism|biography|political|language arts/.test(c)) return "인문";
  return "";
}

// 앞에서부터 문장 단위로 max자 안쪽까지만(잘랐으면 …)
function shorten(text, max) {
  const s = String(text || "").trim();
  if (s.length <= max) return s;
  const sentences = s.match(/[^.!?]+[.!?]+["')\]]?\s*/g) || [];
  let out = "";
  for (const x of sentences) { if ((out + x).length > max) break; out += x; }
  return (out.trim() || s.slice(0, max)) + (out ? "" : "…");
}
function clean(s) {
  return String(s || "").replace(/<[^>]*>/g, " ").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
}
async function get(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try { return await fetch(url, { headers: { "User-Agent": UA }, signal: ctl.signal }); }
  finally { clearTimeout(t); }
}
function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
}
