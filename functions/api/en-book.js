// Book612 영어판 책 찾기 서버
//   /api/en-book?isbn=9780141036144  → 책 한 권 (바코드)
//   /api/en-book?q=animal farm        → 15권 목록 (제목·지은이 검색)
// 한국어판은 카카오(/api/book, /api/search)를 쓰고, 영어판은 여기서 Google Books → 안 되면 Open Library.
// Google Books는 키 없이도 되지만 하루 한도가 작아서, 형이 Cloudflare에 GOOGLE_BOOKS_KEY를 넣으면 그 키를 쓴다(없어도 동작).
// 대답 모양은 한국어판과 같게 맞춘다: 한 권 {isbn,title,author,publisher,cover,summary,genre}, 목록 {q, items:[…]}.
// genre는 앱에 저장되는 한국어 값(소설·시·수필·인문·자기계발·어린이·만화)으로 바꿔 준다. 못 정하면 빈칸.
// 일본어판(&lang=ja, 2026-12-16): 검색은 일본어 책(langRestrict=ja), 바코드는 Google Books + 국립국회도서관(NDL, 분류 번호 NDC로 종류)
//   + openBD(출판사 자료, 책 소개·표지)를 함께 본다. 셋 다 키 없이(구글은 GOOGLE_BOOKS_KEY) 쓴다. Google이 막히면 검색은 NDL로.
// 스페인어판·프랑스어판(&lang=es|fr, 2026-12-16): 검색은 그 언어 책(langRestrict) 먼저, 적으면 언어 제한 없이 더 받아 뒤에 붙인다.
//   Open Library도 그 언어로 찾고, ISBN은 스페인(978-84)·프랑스(978-2) 판을 먼저 고른다.

const TIMEOUT_MS = 8000;
const UA = "Book612/1.0 (https://booktrack.pages.dev; personal reading log)";

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const isbn = String(url.searchParams.get("isbn") || "").replace(/[^0-9Xx]/g, "").toUpperCase();
  const q = String(url.searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 80);
  const lang = ["ja", "es", "fr"].includes(url.searchParams.get("lang")) ? url.searchParams.get("lang") : "en";
  if (!isbn && q.length < 2) return json({ error: "short_query" }, 400);
  if (isbn && !/^(\d{13}|\d{9}[\dX])$/.test(isbn)) return json({ error: "bad_isbn" }, 400);

  const cacheKey = new Request(`https://booktrack-cache/en-book/${lang === "en" ? "" : lang + "/"}${isbn ? "isbn/" + isbn : "q/" + encodeURIComponent(q.toLowerCase())}?v=12`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const key = env.GOOGLE_BOOKS_KEY || "";
  let items = null, failed = [];
  // 일본어판 제목 찾기: 구글 결과에는 ISBN·출판사가 빠진 일본 책이 많아서 국립국회도서관 결과를 같이 받아 합친다
  const ndlP = lang === "ja" && !isbn ? ndlSearch(q).catch(e => { failed.push(`ndl ${e.name}`); return null; }) : null;
  // 1) Google Books
  try {
    const gq = isbn ? `isbn:${isbn}` : q;
    const p = new URLSearchParams({ q: gq, maxResults: isbn ? "3" : "15", printType: "books" });
    if (!isbn) p.set("langRestrict", lang);   // 검색 목록은 그 언어 책만(타밀어판 같은 다른 언어 판이 섞이지 않게)
    if (key) p.set("key", key);
    const r = await get(`https://www.googleapis.com/books/v1/volumes?${p}`);
    if (r.ok) items = ((await r.json()).items || []).map(fromGoogle).filter(b => b.title)
      // 구글이 영어로 잘못 표시한 한국어·일본어·중국어 책은 뺀다(예: 'The Hobbit' 검색에 『반지의 제왕』 한국어판)
      .filter(b => isbn || /[가-힣]/.test(q) || !(lang === "ja" ? /[가-힣]/ : /[가-힣ぁ-んァ-ン一-龥]/).test(b.title))
      // 출판 전 자리만 잡아 둔 가짜 항목('Untitled KN', 'To Be Confirmed') 빼기
      .filter(b => isbn || !/^(untitled|tbc|to be confirmed)\b/i.test(b.title) && !/^(to be confirmed|tbc)\b/i.test(b.author));
    else failed.push(`google ${r.status}`);
    // 스페인어·프랑스어 책이 적게 나오면 언어 제한 없이 한 번 더(영어 원서 등), 같은 책은 빼고 뒤에 붙인다
    if (!isbn && (lang === "es" || lang === "fr") && items && items.length < 5) {
      p.delete("langRestrict");
      const r2 = await get(`https://www.googleapis.com/books/v1/volumes?${p}`);
      if (r2.ok) {
        const seen = new Set(items.map(b => b.isbn || b.title.toLowerCase()));
        for (const b of ((await r2.json()).items || []).map(fromGoogle))
          if (b.title && !/[가-힣ぁ-んァ-ン一-龥]/.test(b.title) && !seen.has(b.isbn || b.title.toLowerCase()) && items.length < 15) { seen.add(b.isbn || b.title.toLowerCase()); items.push(b); }
      }
    }
  } catch (e) { failed.push(`google ${e.name}`); }
  if (ndlP) items = mergeJa(items || [], (await ndlP) || [], q);
  // 2) 못 찾았거나 막혔으면 Open Library
  if (!items || !items.length) {
    if ((!items || !items.length) && !(isbn && (lang === "ja" || /^9784/.test(isbn)))) {   // 일본 책 바코드는 아래 NDL·openBD로(Open Library는 영어 자료라)
      try { items = isbn ? await olIsbn(isbn) : await olSearch(q, lang); }
      catch (e) { failed.push(`openlibrary ${e.name}`); }
    }
  }
  // 일본 책(978-4) 바코드: NDL(종류·기본 정보)과 openBD(소개·표지)로 빈칸을 채운다. 구글에 없어도 이 둘로 찾아진다.
  if (isbn && (lang === "ja" || /^9784/.test(isbn))) {
    const [n, o] = await Promise.all([ndlIsbn(isbn).catch(() => null), openbd(isbn).catch(() => null)]);
    const base = (items && items[0]) || n || o;
    if (base) {
      // 일본어판에서 구글 소개가 영어뿐이면 openBD의 일본어 소개를 먼저 쓴다
      if (lang === "ja" && base.summary && !/[ぁ-んァ-ン一-龥]/.test(base.summary) && o?.summary) base.summary = "";
      for (const x of [n, o]) if (x) for (const k of ["title", "author", "publisher", "year", "summary", "cover"]) if (!base[k] && x[k]) base[k] = x[k];
      if (n?.genre) base.genre = n.genre;   // NDC 분류가 구글 분류보다 정확하다
      items = [base];
    }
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

async function olSearch(q, lang = "en") {
  const p = new URLSearchParams({ q, lang: lang === "ja" ? "en" : lang, limit: "15", fields: "title,subtitle,author_name,publisher,first_publish_year,isbn,cover_i" });
  const r = await get(`https://openlibrary.org/search.json?${p}`);
  if (!r.ok) throw new Error("ol " + r.status);
  return ((await r.json()).docs || []).filter(d => d.title).map(d => ({
    title: clean([d.title, d.subtitle].filter(Boolean).join(": ")),
    author: (d.author_name || []).slice(0, 3).map(clean).join(", "),
    publisher: "",   // 여러 판의 출판사가 섞여 와서 비워 둔다(ISBN으로 다시 찾을 때 채움)
    year: String(d.first_publish_year || ""),
    // 한 작품에 여러 나라 판의 ISBN이 섞여 오므로 영어권 판(978-0, 978-1)을 먼저 고른다
    isbn: (d.isbn || []).find(x => ({es: /^97884\d{8}$/, fr: /^9782\d{9}$/}[lang] || /^978[01]\d{9}$/).test(x)) || (d.isbn || []).find(x => /^978[01]\d{9}$/.test(x)) || (d.isbn || []).find(x => /^97[89]\d{10}$/.test(x)) || "",
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "",
    summary: "",
    genre: "",
  }));
}

// ── 일본 책 ──
// 국립국회도서관 OpenSearch(키 없음). 결과는 RSS(XML)라 필요한 칸만 꺼낸다.
const xmlText = s => String(s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
const tag = (x, re) => xmlText((x.match(re) || [])[1]);
// 'NDL 이름 표기'(新海, 誠, 1973-)를 보통 이름(新海誠)으로
//   한자 이름은 붙이고(新海誠), 가타카나 외국 이름은 이름·성 순서로 가운뎃점(ジェイン・オースティン), 로마자는 'Haruki Murakami'.
function ndlName(s) {
  const [last, first] = String(s || "").split(/,\s*\d{4}-?\d*/)[0].split(/,\s*/).map(x => x.trim());
  if (!first) return (last || "").replace(/\s+/g, "");
  if (/^[\u30A0-\u30FF・]+$/.test(last + first)) return `${first}・${last}`;
  if (/^[A-Za-z .'-]+$/.test(last + first)) return `${first} ${last}`;
  return (last + first).replace(/\s+/g, "");
}
function fromNdl(x) {
  const isbn = to13(tag(x, /<dc:identifier xsi:type="dcndl:ISBN">([^<]+)</).replace(/-/g, ""));
  const vol = tag(x, /<dcndl:volume>([^<]+)</);
  return {
    // 전각 영숫자(Ｂｏｏｋ２)는 반각으로, 제목 뒤의 읽는 법 괄호((イチキュウハチヨン))는 뺀다
    title: clean((tag(x, /<dc:title>([\s\S]*?)<\/dc:title>/) + (vol ? " " + vol : "")).normalize("NFKC").replace(/\([\u30A0-\u30FF\s]+\)/g, "")),
    author: [...x.matchAll(/<dc:creator>([^<]+)</g)].slice(0, 3).map(m => ndlName(xmlText(m[1]))).filter(Boolean).join(", "),
    publisher: clean(tag(x, /<dc:publisher>([^<]+)</)),
    year: (tag(x, /<dc:date[^>]*>([^<]+)</).match(/\d{4}/) || [""])[0],
    isbn: /^97[89]\d{10}$/.test(isbn) ? isbn : "",
    cover: "",
    summary: "",
    genre: genreFromNdc(tag(x, /<dc:subject xsi:type="dcndl:NDC\d*">([^<]+)</)),
  };
}
// 구글·NDL 목록을 번갈아 섞고, 같은 책(제목+지은이)은 ISBN 있는 쪽을 남긴다(표지는 서로 채움)
function mergeJa(g, n, q) {
  const key = b => (b.title || "").normalize("NFKC").replace(/[\s:：・･,，.。\-―—()（）「」『』]/g, "").toLowerCase() + "|" + (b.author || "").replace(/[\s,、・]/g, "").split(/[,]/)[0];
  const out = [], at = new Map();
  for (let i = 0; i < Math.max(g.length, n.length); i++) for (const b of [g[i], n[i]]) {
    if (!b) continue;
    const k = key(b), j = at.get(k);
    if (j === undefined) { at.set(k, out.length); out.push(b); continue; }
    const a = out[j];
    if (!a.isbn && b.isbn) out[j] = { ...b, cover: b.cover || a.cover, summary: b.summary || a.summary, genre: b.genre || a.genre };
    else { a.cover = a.cover || b.cover; a.publisher = a.publisher || b.publisher; a.genre = a.genre || b.genre; }
  }
  // 제목이 찾는 말과 같은 책 → ISBN 있는 책 순으로 앞에(ISBN이 있으면 바코드처럼 종류·작가 소개까지 채워짐)
  const nq = String(q || "").normalize("NFKC").replace(/\s/g, "");
  const rank = b => (b.title.normalize("NFKC").replace(/\s/g, "") === nq ? 4 : b.title.normalize("NFKC").replace(/\s/g, "").startsWith(nq) ? 2 : 0) + (b.isbn ? 1 : 0);
  return out.map((b, i) => [b, i]).sort((x, y) => rank(y[0]) - rank(x[0]) || x[1] - y[1]).map(x => x[0]).slice(0, 15);
}

// 옛 책은 ISBN-10(4-06-203516-X)만 있어서 13자리로 바꾼다
function to13(d) {
  if (/^\d{13}$/.test(d)) return d;
  if (!/^\d{9}[\dX]$/i.test(d)) return "";
  const b = "978" + d.slice(0, 9);
  let sum = 0; for (let i = 0; i < 12; i++) sum += +b[i] * (i % 2 ? 3 : 1);
  return b + ((10 - sum % 10) % 10);
}
async function ndlIsbn(isbn) {
  const r = await get(`https://ndlsearch.ndl.go.jp/api/opensearch?isbn=${isbn}&cnt=3`);
  if (!r.ok) throw new Error("ndl " + r.status);
  const x = ((await r.text()).match(/<item>[\s\S]*?<\/item>/g) || [])[0];
  return x ? { ...fromNdl(x), isbn } : null;
}
async function ndlSearch(q) {
  const p = new URLSearchParams({ title: q, mediatype: "books", cnt: "40" });
  const r = await get(`https://ndlsearch.ndl.go.jp/api/opensearch?${p}`);
  if (!r.ok) throw new Error("ndl " + r.status);
  const seen = new Set();
  return ((await r.text()).match(/<item>[\s\S]*?<\/item>/g) || []).map(fromNdl)
    .filter(b => b.title && b.isbn && !/[■�]/.test(b.title) && !seen.has(b.isbn) && seen.add(b.isbn))
    .sort((a, b) => (b.title.startsWith(q) ? 1 : 0) - (a.title.startsWith(q) ? 1 : 0)).slice(0, 15);
}
// openBD(출판사들이 모은 자료, 키 없음): 책 소개(TextType 03 내용 소개 → 02 짧은 소개)와 표지
async function openbd(isbn) {
  const r = await get(`https://api.openbd.jp/v1/get?isbn=${isbn}`);
  if (!r.ok) throw new Error("openbd " + r.status);
  const d = (await r.json())[0];
  if (!d) return null;
  const sm = d.summary || {}, texts = d.onix?.CollateralDetail?.TextContent || [];
  const t = (texts.find(x => x.TextType === "03") || texts.find(x => x.TextType === "02") || {}).Text || "";
  return {
    title: clean(sm.title), author: ndlName(String(sm.author || "").split(/[／/]/)[0]), publisher: clean(sm.publisher),
    year: String(sm.pubdate || "").slice(0, 4), isbn, cover: /^https:/.test(sm.cover || "") ? sm.cover : "",
    summary: shorten(clean(t), 900), genre: "",
  };
}
// 일본 십진분류(NDC) → 앱의 종류 값. 9xx 문학: 끝자리 1 시가, 3 소설, 4 평론·수필, 5 일기·서간·기행(수필로). 726 만화.
function genreFromNdc(ndc) {
  const m = String(ndc || "").match(/^([0-9])([0-9])([0-9])/);
  if (!m) return "";
  const n = +m[0];
  if (/^726/.test(ndc)) return "만화";
  if (m[1] === "9") { const last = m[3]; if (last === "1") return "시"; if (last === "3") return "소설"; if (last === "4" || last === "5") return "수필"; return ""; }
  if (n === 159) return "자기계발";
  if (n >= 330 && n <= 336) return "자기계발";   // 경제·경영
  if (m[1] === "1" || m[1] === "2" || (m[1] === "3" && n < 330) || (m[1] === "3" && n >= 360) || m[1] === "8") return "인문";
  return "";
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
  const sentences = s.match(/[^.!?。！？]+[.!?。！？]+["')\]」』]?\s*/g) || [];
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
