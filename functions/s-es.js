// 스페인어판 앱이 보낸 책 카드 주소: /s-es#...
// 화면은 /s(public/s.html)와 같은 파일을 쓰고, 메신저 미리보기에 나오는 글(제목·설명)만 스페인어로 바꿔 준다.
export async function onRequestGet({ request, env }) {
  const res = await env.ASSETS.fetch(new URL("/s", request.url));
  if (!res.ok) return res;
  const html = (await res.text())
    .replace('<html lang="ko">', '<html lang="es">')
    .replace("<title>Book612 책 카드</title>", "<title>Tarjeta de libro de Book612</title>")
    .replace('content="친구가 Book612에서 보낸 책 카드예요."', 'content="Una tarjeta de libro enviada desde Book612."')
    .replace('content="친구가 책 한 권을 보냈어요"', 'content="Un amigo te envió un libro"')
    .replace('content="Book612에서 보낸 책 카드예요. 눌러서 열어 보세요."', 'content="Una tarjeta de libro de Book612. Toca para abrirla."');
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600" } });
}
