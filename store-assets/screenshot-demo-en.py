# 영어 스토어 스크린샷용 사본(2026-12-14): 가상의 영어 책과 직접 지은 문장으로 채운다 (실제 앱 코드는 그대로)
import sys, json
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def iso(y, m, d): return f"{y}-{m:02d}-{d:02d}T10:00:00.000Z"
B = []
def book(i, title, author, status, genre, quotes=(), fmt="paper", rec=False, created=iso(2026, 9, 1), started="", finished="", feeling=""):
    B.append({"id": f"d{i}", "title": title, "author": author, "publisher": "Starlight Press", "status": status, "genre": genre, "format": fmt, "rec": rec,
              "createdAt": created, "updatedAt": created, "startedAt": started, "finishedAt": finished, "feeling": feeling,
              "summary": "A pilot stranded in the desert meets a child from a faraway star, and slowly finds the heart he had forgotten.",
              "quotes": [{"id": f"q{i}{k}", "text": t, "page": pg, "createdAt": iso(2026, 10, 1 + k + i)} for k, (t, pg) in enumerate(quotes)]})
# 책 종류(genre)는 앱 안 저장값이라 한국어 그대로 둔다(화면에선 영어로 바뀜)
book(1, "Counting Stars at Night", "Summer Hale", "reading", "소설", [("The things we watch for a long time become constellations inside us.", "48"), ("Some roads only appear to those who walk slowly.", "112")],
     rec=True, started=iso(2026, 10, 3), feeling="A book I save for one chapter before bed.")
book(2, "The Desert Well", "Ivy Larkin", "reading", "수필", [("The well I searched for was really the time we walked together.", "23")], started=iso(2026, 10, 8))
book(3, "Letters from a Fox", "Theo Marsh", "done", "소설", [("You taught me that waiting is part of meeting.", "77"), ("Growing close is calling each other's names for a long time.", "131")],
     finished=iso(2026, 3, 14), rec=True)
book(4, "Notes from a Small Garden", "June Okafor", "done", "수필", [("There were more days of waiting than days of watering.", "15")], finished=iso(2026, 6, 2))
book(5, "Where the Wind Rested", "Ren Calloway", "done", "시", [("The wind never stays, so it is always new.", "9")], finished=iso(2026, 9, 21))
book(6, "Under the Lamplight", "Clara Wynn", "want", "소설", created=iso(2026, 10, 10))
book(7, "A King's Long Day", "Owen Price", "want", "인문", created=iso(2026, 10, 12))
book(8, "Time for a Rose", "Mira Sol", "want", "시", created=iso(2026, 10, 14))
book(9, "The Railway Keeper's Notebook", "Felix Rowe", "done", "인문", finished=iso(2026, 8, 11))
book(10, "A Walk in the Night Sky", "Aurora Bell", "reading", "자기계발", fmt="audio", started=iso(2026, 10, 12))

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
