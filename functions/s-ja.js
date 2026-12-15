// 일본어판 앱이 보낸 책 카드 주소: /s-ja#...
// 화면은 /s(public/s.html)와 같은 파일을 쓰고, LINE·메신저 미리보기에 나오는 글(제목·설명)만 일본어로 바꿔 준다.
export async function onRequestGet({ request, env }) {
  const res = await env.ASSETS.fetch(new URL("/s", request.url));
  if (!res.ok) return res;
  const html = (await res.text())
    .replace('<html lang="ko">', '<html lang="ja">')
    .replace("<title>Book612 책 카드</title>", "<title>Book612 本のカード</title>")
    .replace('content="친구가 Book612에서 보낸 책 카드예요."', 'content="Book612 から届いた本のカードです。"')
    .replace('content="친구가 책 한 권을 보냈어요"', 'content="友だちから本が一冊届きました"')
    .replace('content="Book612에서 보낸 책 카드예요. 눌러서 열어 보세요."', 'content="Book612 から届いた本のカード。タップして開いてください。"');
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600" } });
}
