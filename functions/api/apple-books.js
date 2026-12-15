// Book612 영어판 베스트셀러: /api/apple-books?chart=paid|free&cc=us
// 애플 공식 홍보용 순위(Apple Marketing Tools RSS, 키 없음)에서 애플 북스 나라별 '유료 인기'·'무료 인기' 20권을 가져온다.
// (뉴욕타임스 API는 2026-12 새 가입을 닫아서 못 씀.) 나라(cc)는 폰 언어의 지역(en-GB → gb), 모르면 미국(us).
// 일본(cc=jp, 일본어판 2026-12-16)은 순위가 거의 다 만화라서 100권을 받아 만화·잡지를 빼고 20권(유료는 거의 안 남아 앱은 무료만 씀).
// 6시간 저장해서 모든 사용자에게 나눠 준다. 대답 모양은 한국어판 /api/popular와 같다.

const CACHE_HOURS = 6;
const SIZE = 20;

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  const chart = url.searchParams.get("chart") === "free" ? "free" : "paid";
  let cc = (url.searchParams.get("cc") || "us").toLowerCase();
  if (!/^[a-z]{2}$/.test(cc)) cc = "us";
  const cacheKey = new Request(`https://booktrack-cache/apple-books/${cc}/${chart}?v=2`);
  // 마지막으로 잘 받은 순위(7일 보관): 애플 서버가 가끔 실패해서, 그때는 이것을 대신 보여 준다
  const lastKey = new Request(`https://booktrack-cache/apple-books-last/${cc}/${chart}?v=1`);
  const cache = caches.default;
  const check = url.searchParams.get("check");
  const hit = check ? null : await cache.match(cacheKey);
  if (hit) return hit;

  // 그 나라 애플 북스가 없으면(오류) 미국 순위로. 미국 순위로 대신한 결과는 1시간만 저장(잠깐 오류였을 수 있어서)
  const errs = [];
  let feed = await getFeed(cc, chart, errs), usedCc = cc;
  if (!feed) {
    const last = await cache.match(lastKey);
    if (last) { const d = await last.json(); return json({ ...d, stale: true, detail: check ? errs : undefined }, 200, { "cache-control": "public, max-age=600" }); }
  }
  if (!feed && cc !== "us") { feed = await getFeed("us", chart, errs); usedCc = "us"; }
  if (!feed) return json({ error: "apple_fail", detail: errs }, 502);

  const items = feed.results.filter(b => usedCc !== "jp" || !isManga(b)).slice(0, SIZE).map((b, i) => ({
    rank: i + 1,
    title: clean(b.name),
    author: clean(b.artistName),
    publisher: "",
    isbn: isbnFrom(b.artworkUrl100),
    cover: bigArt(b.artworkUrl100),
    summary: "",
    genre: isFiction(b.genres) ? "소설" : "",
  })).filter(x => x.title);
  if (items.length < (usedCc === "jp" ? 2 : 5)) return json({ error: "too_few", n: items.length }, 502);

  const hours = usedCc === cc ? CACHE_HOURS : 1;
  const body = { chart, cc: usedCc, kind: "apple", date: feed.updated || "", items };
  const res = json(check ? { ...body, detail: errs } : body, 200, { "cache-control": `public, max-age=${hours * 3600}` });
  waitUntil(cache.put(cacheKey, res.clone()));
  if (usedCc === cc) waitUntil(cache.put(lastKey, json(body, 200, { "cache-control": `public, max-age=${7 * 24 * 3600}` })));
  return res;
}

// 애플 서버가 가끔 실패해서 한 번 더 해 본다
async function getFeed(cc, chart, errs) {
  for (let t = 0; t < 2; t++) {
    try {
      const r = await fetch(`https://rss.marketingtools.apple.com/api/v2/${cc}/books/top-${chart}/${cc === "jp" ? 100 : SIZE}/books.json`,
        { signal: AbortSignal.timeout(8000), headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (compatible; Book612/1.0)" } });
      if (!r.ok) { errs.push(cc + ":" + r.status); continue; }
      const d = await r.json();
      if (d?.feed?.results?.length) return d.feed;
      errs.push(cc + ":empty");
    } catch (e) { errs.push(cc + ":" + (e.message || e.name)); }
  }
  return null;
}

const clean = s => String(s || "").replace(/\s+/g, " ").trim();
// 표지: 100px 작은 그림 → 400×600 그림 주소로
const bigArt = u => /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//.test(u || "") ? u.replace(/\/\d+x\d+bb\.(png|jpg)$/, "/400x600bb.jpg") : "";
// 표지 파일 이름에 ISBN-13이 들어 있을 때가 많다(…/9780316600224.jpg/…). 검증 번호가 맞을 때만 쓴다.
function isbnFrom(u) {
  for (const m of String(u || "").matchAll(/97[89]\d{10}/g)) {
    const d = m[0]; let s = 0;
    for (let i = 0; i < 12; i++) s += +d[i] * (i % 2 ? 3 : 1);
    if ((10 - s % 10) % 10 === +d[12]) return d;
  }
  return "";
}
const isManga = b => (b.genres || []).some(g => /マンガ|コミック|グラフィックノベル|Comics|Manga/i.test(g.name)) || /単話|@COMIC|コミカライズ|マガジン|週刊|月刊/.test(b.name || "");
const isFiction = genres => (genres || []).some(g => !/non-?fiction|no ficción|essai|documents/i.test(g.name) &&
  /fiction|romance|romantic|myster|thriller|sleuth|fantasy|sci-fi|horror|suspense|crime|historical|literary|novela|ficción|romántica|misterio|suspense|fantasía|ciencia ficción|terror|policiaca|histórica|roman|policier|fantastique|science-fiction|horreur|polar|小説|文学|名作|ミステリー|ファンタジー|SF|ホラー|恋愛|時代/i.test(g.name));

const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj),
  { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
