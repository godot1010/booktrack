// 영어판 앱이 보낸 책 카드 주소: /s-en#...
// 화면은 /s(public/s.html)와 같은 파일을 쓰고, 카톡·메신저 미리보기에 나오는 글(제목·설명)만 영어로 바꿔 준다.
// ('#' 뒤 카드 내용은 서버로 오지 않으므로, 영어 여부는 주소로 정한다)
export async function onRequestGet({ request, env }) {
  const res = await env.ASSETS.fetch(new URL("/s", request.url));
  if (!res.ok) return res;
  const html = (await res.text())
    .replace('<html lang="ko">', '<html lang="en">')
    .replace("<title>Book612 책 카드</title>", "<title>Book612 book card</title>")
    .replace('content="친구가 Book612에서 보낸 책 카드예요."', 'content="A book card sent from Book612."')
    .replace('content="친구가 책 한 권을 보냈어요"', 'content="A friend sent you a book"')
    .replace('content="Book612에서 보낸 책 카드예요. 눌러서 열어 보세요."', 'content="A book card from Book612. Tap to open."');
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600" } });
}
