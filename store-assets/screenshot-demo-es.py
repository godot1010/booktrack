# 스페인어 스토어 스크린샷용 사본(2026-12-16): 가상의 스페인어 책과 직접 지은 문장으로 채운다 (실제 앱 코드는 그대로)
import sys, json
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def iso(y, m, d): return f"{y}-{m:02d}-{d:02d}T10:00:00.000Z"
B = []
def book(i, title, author, status, genre, quotes=(), fmt="paper", rec=False, created=iso(2026, 9, 1), started="", finished="", feeling=""):
    B.append({"id": f"d{i}", "title": title, "author": author, "publisher": "Ediciones Luz de Estrella", "status": status, "genre": genre, "format": fmt, "rec": rec,
              "createdAt": created, "updatedAt": created, "startedAt": started, "finishedAt": finished, "feeling": feeling,
              "summary": "Un piloto que aterriza en el desierto conoce a un niño venido de una estrella lejana y, poco a poco, recupera lo que había olvidado.",
              "quotes": [{"id": f"q{i}{k}", "text": t, "page": pg, "createdAt": iso(2026, 10, 1 + k + i)} for k, (t, pg) in enumerate(quotes)]})
# 가상의 스페인어 책·지은이·문장(직접 지음). 책 종류는 앱 저장값이라 한국어 그대로(화면에선 일본어로 바뀜)
book(1, "Contar estrellas de noche", "Lucía Romero", "reading", "소설", [("Lo que miramos mucho tiempo se vuelve constelación por dentro.", "48"), ("Hay caminos que solo ve quien camina despacio.", "112")],
     rec=True, started=iso(2026, 10, 3), feeling="Lo leo capítulo a capítulo antes de dormir.")
book(2, "El pozo del desierto", "Martín Aranda", "reading", "수필", [("El pozo que buscaba era el tiempo que caminamos juntos.", "23")], started=iso(2026, 10, 8))
book(3, "Cartas de un zorro", "Elena Vidal", "done", "소설", [("Esperar también es parte de encontrarse.", "77"), ("Hacerse amigos es llamarse por el nombre durante mucho tiempo.", "131")],
     finished=iso(2026, 3, 14), rec=True)
book(4, "Cuaderno de un jardín pequeño", "Sofía Llorente", "done", "수필", [("Hubo más días de espera que días de riego.", "15")], finished=iso(2026, 6, 2))
book(5, "Donde descansa el viento", "Pablo Ferrer", "done", "시", [("El viento nunca se queda, por eso siempre es nuevo.", "9")], finished=iso(2026, 9, 21))
book(6, "Bajo la farola", "Inés Cabrera", "want", "소설", created=iso(2026, 10, 10))
book(7, "El largo día del rey", "Tomás Olmedo", "want", "인문", created=iso(2026, 10, 12))
book(8, "Tiempo para una rosa", "Clara Medina", "want", "시", created=iso(2026, 10, 14))
book(9, "La libreta del guardagujas", "Andrés Prieto", "done", "인문", finished=iso(2026, 8, 11))
book(10, "Paseo por el cielo", "Nora Salas", "reading", "자기계발", fmt="audio", started=iso(2026, 10, 12))
def rep(a, b):
    global s
    assert s.count(a) == 1, (a[:60], s.count(a))
    s = s.replace(a, b)
rep('try { books = (await dbAll()).map(normalizeBook).filter(Boolean); }',
    'try { books = ' + json.dumps(B, ensure_ascii=False) + '.map(normalizeBook).filter(Boolean); }')
rep('const storySeen = () =>', 'const storySeen = () => true; const _storySeen0 = () =>')
rep('const skyPhase = h =>', 'const skyPhase = h => "night"; const _skyPhase0 = h =>')
rep('async function saveBook(b){', 'async function saveBook(b){ return;')
rep('  if(!storySeen()) openStory();', '  if(location.hash === "#/story"){ openStory(); document.querySelector(".story [data-st=skip]").click(); }\n  if(location.hash === "#/fox"){ location.hash = "#/quotes"; setTimeout(openFoxPick, 400); }\n  if(!storySeen()) openStory();')
rep('let foxLast = "";', 'let foxLast = "q30";')
# 서비스 워커는 찍을 때 필요 없음
rep('if("serviceWorker" in navigator)', 'if(false)')
open(p, 'w', encoding='utf-8').write(s)
print('ok', len(B))
