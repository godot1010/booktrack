# 프랑스어 스토어 스크린샷용 사본(2026-12-16): 가상의 프랑스어 책과 직접 지은 문장으로 채운다 (실제 앱 코드는 그대로)
import sys, json
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def iso(y, m, d): return f"{y}-{m:02d}-{d:02d}T10:00:00.000Z"
B = []
def book(i, title, author, status, genre, quotes=(), fmt="paper", rec=False, created=iso(2026, 9, 1), started="", finished="", feeling=""):
    B.append({"id": f"d{i}", "title": title, "author": author, "publisher": "Éditions Clair d’Étoile", "status": status, "genre": genre, "format": fmt, "rec": rec,
              "createdAt": created, "updatedAt": created, "startedAt": started, "finishedAt": finished, "feeling": feeling,
              "summary": "Un pilote posé en plein désert rencontre un enfant venu d’une étoile lointaine et retrouve peu à peu ce qu’il avait oublié.",
              "quotes": [{"id": f"q{i}{k}", "text": t, "page": pg, "createdAt": iso(2026, 10, 1 + k + i)} for k, (t, pg) in enumerate(quotes)]})
# 가상의 프랑스어 책·지은이·문장(직접 지음). 책 종류는 앱 저장값이라 한국어 그대로(화면에선 일본어로 바뀜)
book(1, "Compter les étoiles la nuit", "Camille Roux", "reading", "소설", [("Ce qu’on regarde longtemps devient une constellation au-dedans.", "48"), ("Certains chemins ne se montrent qu’à ceux qui marchent lentement.", "112")],
     rec=True, started=iso(2026, 10, 3), feeling="Je le lis un chapitre par soir, avant de dormir.")
book(2, "Le puits du désert", "Julien Marchand", "reading", "수필", [("Le puits que je cherchais, c’était le temps passé à marcher ensemble.", "23")], started=iso(2026, 10, 8))
book(3, "Lettres d’un renard", "Hélène Fabre", "done", "소설", [("Attendre fait aussi partie de la rencontre.", "77"), ("Devenir amis, c’est s’appeler par son nom pendant longtemps.", "131")],
     finished=iso(2026, 3, 14), rec=True)
book(4, "Carnet d’un petit jardin", "Margot Lenoir", "done", "수필", [("Il y a eu plus de jours d’attente que de jours d’arrosage.", "15")], finished=iso(2026, 6, 2))
book(5, "Là où le vent se repose", "Louis Garnier", "done", "시", [("Le vent ne reste jamais, c’est pourquoi il est toujours neuf.", "9")], finished=iso(2026, 9, 21))
book(6, "Sous le réverbère", "Anaïs Moreau", "want", "소설", created=iso(2026, 10, 10))
book(7, "La longue journée du roi", "Victor Lambert", "want", "인문", created=iso(2026, 10, 12))
book(8, "Du temps pour une rose", "Léa Fontaine", "want", "시", created=iso(2026, 10, 14))
book(9, "Le carnet de l’aiguilleur", "Paul Mercier", "done", "인문", finished=iso(2026, 8, 11))
book(10, "Promenade dans le ciel", "Zoé Perrin", "reading", "자기계발", fmt="audio", started=iso(2026, 10, 12))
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
