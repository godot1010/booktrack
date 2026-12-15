// 북트랙 작가 소개 서버: /api/author?name=한강  (영어판: &lang=en → 영어 위키백과, 일본어판: &lang=ja → 일본어 위키백과,
//   스페인어판·프랑스어판: &lang=es|fr → 그 언어 위키백과, 없으면 영어 위키백과에서 사람을 찾아 그 언어 문서로)
// 일본어판에서 로마자 이름(George Orwell)은 영어 위키백과로 작가를 가린 뒤, 그 문서의 일본어판(ジョージ・オーウェル)이 있으면 그것을 쓴다.
// 한국어 위키백과에서 작가 문서를 찾아 첫 부분 요약을 돌려준다. 키가 필요 없다.
// 같은 이름이 강·지명·다른 사람일 수 있어서(예: '한강'), 요약에 작가·시인 같은 말이 있는 문서만 쓴다.
// 동명이인(예: 시인 유홍준 / 미술사학자 유홍준)을 가리려고 책 제목(title)이 문서 본문에 나오는 사람을 먼저 고른다.
// 제목으로 못 가리면, 작가로 보이는 사람이 딱 한 명일 때만 쓴다.
// 못 찾으면 404 → 앱은 작가 소개 칸을 숨기고, 형이 직접 쓸 수 있게 둔다. AI가 소개를 지어내지 않는다.

const UA = "BookTrack/1.0 (https://booktrack.pages.dev; personal reading log)";
const WRITER = /(작가|소설가|시인|수필가|저술가|문인|번역가|극작가|아동문학가|동화|평론가|칼럼니스트|저자|철학자|학자|교수|기자|만화가|일러스트레이터|에세이스트)/;
const WRITER_EN = /\b(writer|novelist|poet|author|essayist|journalist|playwright|dramatist|screenwriter|philosopher|historian|scholar|professor|illustrator|cartoonist|translator|critic|columnist|memoirist|biographer|scientist|economist|psychologist)\b/i;
const WRITER_ES = /(escritor|escritora|novelista|poeta|poetisa|autor|autora|ensayista|periodista|dramaturgo|dramaturga|guionista|filósofo|filósofa|historiador|historiadora|profesor|profesora|ilustrador|ilustradora|historietista|traductor|traductora|crítico|crítica|columnista|científico|científica|economista|psicólogo|psicóloga)/i;
const WRITER_FR = /(écrivain|écrivaine|romancier|romancière|poète|poétesse|auteur|autrice|auteure|essayiste|journaliste|dramaturge|scénariste|philosophe|historien|historienne|universitaire|professeur|professeure|illustrateur|illustratrice|dessinateur|dessinatrice|traducteur|traductrice|critique|chroniqueur|chroniqueuse|scientifique|économiste|psychologue)/i;
const WRITER_JA = /(作家|小説家|詩人|歌人|俳人|随筆家|エッセイスト|翻訳家|劇作家|脚本家|童話作家|絵本作家|児童文学|評論家|批評家|コラムニスト|著述家|文筆家|哲学者|思想家|学者|教授|記者|ジャーナリスト|漫画家|イラストレーター|ノンフィクション)/;
const TIMEOUT_MS = 8000;

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  // 여러 명이면 첫 번째 사람만, 괄호 속 역할 표시는 지운다
  const lang = ["en", "ja", "es", "fr"].includes(url.searchParams.get("lang")) ? url.searchParams.get("lang") : "ko";
  let name = String(url.searchParams.get("name") || "").split(/[,·]/)[0].replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
  // 영어 이름의 붙은 머리글자(J.R.R. Tolkien)는 위키백과 제목처럼 띄운다(J. R. R. Tolkien)
  if (lang !== "ko") name = name.replace(/\b([A-Z])\.(?=[A-Z])/g, "$1. ");
  if (!name || name.length > 40) return json({ error: "bad_name" }, 400);
  // 부제목과 끝의 권 번호('… 1', '… 2권')는 빼고 비교한다
  const book = squash(String(url.searchParams.get("title") || "").split(/[:(\-–—]/)[0].replace(/\s+\d+\s*권?\s*$/, ""));

  const cacheKey = new Request(`https://booktrack-cache/author/${lang === "ko" ? "" : lang + "/"}${encodeURIComponent(name)}/${encodeURIComponent(book)}?v=4`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let found = null;
  try {
    if (lang === "ja" && /^[A-Za-z .'-]+$/.test(name)) {
      // 로마자 이름: 영어 위키백과에서 찾고 → 일본어 문서가 있으면 그 요약으로
      const en = await findWriter(name, book, "en");
      found = en && (await jaFromEn(en.title).catch(() => null)) || en;
    } else {
      found = await findWriter(name, book, lang);
      // 스페인어·프랑스어 위키백과에서 못 찾으면: 영어 위키백과에서 사람을 가린 뒤 그 언어 문서로(없으면 영어 요약)
      if (!found && (lang === "es" || lang === "fr")) {
        const en = await findWriter(name, book, "en");
        found = en && (await jaFromEn(en.title, lang).catch(() => null)) || en;
      }
    }
  }
  catch (e) { return json({ error: "upstream", detail: e.name }, 502); }

  const res = found
    ? json({ name, ...found, source: { ko: "위키백과", ja: "ウィキペディア", es: "Wikipedia", fr: "Wikipédia" }[found.lang || lang] || "Wikipedia", title: undefined, lang: undefined }, 200, { "cache-control": "public, max-age=2592000" })
    : json({ error: "not_found" }, 404, { "cache-control": "public, max-age=604800" });
  waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

async function findWriter(name, book, lang) {
  const host = `https://${lang}.wikipedia.org`, isWriter = { ko: WRITER, ja: WRITER_JA, es: WRITER_ES, fr: WRITER_FR }[lang] || WRITER_EN;
  const q = new URLSearchParams({ action: "query", list: "search", srsearch: name, srlimit: "10", format: "json", origin: "*" });
  const r = await get(`${host}/w/api.php?${q}`);
  const titles = ((await r.json()).query?.search || []).map(s => s.title)
    .filter(t => { const k = v => v.toLowerCase().replace(/[.\s]/g, ""), x = t.toLowerCase(), n = name.toLowerCase(); return x === n || x.startsWith(`${n} (`) || k(t.replace(/\s*\(.*$/, "")) === k(name); });
  // '이름 (작가)'처럼 괄호에 직업이 붙은 문서를 먼저 본다
  titles.sort((a, b) => score(b, isWriter) - score(a, isWriter));

  // 1) 작가로 보이는 문서만 모은다
  const writers = [];
  for (const title of titles.slice(0, 5)) {
    const s = await get(`${host}/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
    if (!s.ok) continue;
    const d = await s.json();
    if (d.type === "disambiguation" || !d.extract) continue;
    if (!isWriter.test(`${d.description || ""} ${d.extract.slice(0, 200)}`)) continue;
    writers.push({ title, bio: shorten(d.extract), url: d.content_urls?.mobile?.page || d.content_urls?.desktop?.page || "" });
  }
  if (!writers.length) return null;

  // 2) 책 제목이 본문에 나오는 사람
  if (book.length >= 2) {
    for (const w of writers) {
      const q2 = new URLSearchParams({ action: "query", prop: "extracts", explaintext: "1", titles: w.title, format: "json", origin: "*" });
      const pages = (await (await get(`${host}/w/api.php?${q2}`)).json()).query?.pages || {};
      const text = squash(Object.values(pages)[0]?.extract || "");
      if (text.includes(book)) return { bio: w.bio, url: w.url, match: "title", title: w.title, lang };
    }
  }
  // 3) 제목으로 못 가렸으면, 작가가 한 명뿐일 때만
  return writers.length === 1 ? { bio: writers[0].bio, url: writers[0].url, match: "only", title: writers[0].title, lang } : null;
}

// 영어 위키백과 문서 → 같은 사람의 일본어(스페인어·프랑스어) 문서 요약
async function jaFromEn(enTitle, to = "ja") {
  const q = new URLSearchParams({ action: "query", prop: "langlinks", lllang: to, titles: enTitle, format: "json", origin: "*" });
  const page = Object.values((await (await get(`https://en.wikipedia.org/w/api.php?${q}`)).json()).query?.pages || {})[0];
  const jaTitle = page?.langlinks?.[0]?.["*"];
  if (!jaTitle) return null;
  const s = await get(`https://${to}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(jaTitle)}`);
  if (!s.ok) return null;
  const d = await s.json();
  if (!d.extract) return null;
  return { bio: shorten(d.extract), url: d.content_urls?.mobile?.page || d.content_urls?.desktop?.page || "", match: "langlink", lang: to };
}

// 띄어쓰기·문장부호를 빼고 비교한다
function squash(s) { return String(s || "").replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase(); }

const score = (t, re) => (re.test(t) ? 2 : 0) + (t.includes("(") ? 0 : 1);

// 앞에서부터 문장 단위로 300자 안쪽까지만
function shorten(text) {
  const sentences = String(text).replace(/\s+/g, " ").trim().match(/[^.!?。]+[.!?。]?/g) || [];
  let out = "";
  for (const s of sentences) {
    if ((out + s).length > 300) break;
    out += s;
  }
  return (out || String(text).slice(0, 300)).trim();
}

async function get(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA }, signal: ctl.signal });
    if (r.status >= 500) throw new Error("wiki " + r.status);
    return r;
  } finally { clearTimeout(t); }
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}
