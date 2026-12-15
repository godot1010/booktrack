# 일본어 스토어 스크린샷용 사본(2026-12-16): 가상의 일본어 책과 직접 지은 문장으로 채운다 (실제 앱 코드는 그대로)
import sys, json
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def iso(y, m, d): return f"{y}-{m:02d}-{d:02d}T10:00:00.000Z"
B = []
def book(i, title, author, status, genre, quotes=(), fmt="paper", rec=False, created=iso(2026, 9, 1), started="", finished="", feeling=""):
    B.append({"id": f"d{i}", "title": title, "author": author, "publisher": "星あかり書房", "status": status, "genre": genre, "format": fmt, "rec": rec,
              "createdAt": created, "updatedAt": created, "startedAt": started, "finishedAt": finished, "feeling": feeling,
              "summary": "砂漠に不時着したパイロットが、遠い星から来た子どもと出会い、忘れていた心を少しずつ取り戻していく物語。",
              "quotes": [{"id": f"q{i}{k}", "text": t, "page": pg, "createdAt": iso(2026, 10, 1 + k + i)} for k, (t, pg) in enumerate(quotes)]})
# 가상의 일본어 책·지은이·문장(직접 지음). 책 종류는 앱 저장값이라 한국어 그대로(화면에선 일본어로 바뀜)
book(1, "夜の星をかぞえて", "葉山 夏海", "reading", "소설", [("長く見つめたものは、心の中で星座になる。", "48"), ("ゆっくり歩く人にだけ、見える道がある。", "112")],
     rec=True, started=iso(2026, 10, 3), feeling="寝る前に一章ずつ大事に読んでいる本。")
book(2, "砂漠の井戸", "岸 いずみ", "reading", "수필", [("さがしていた井戸は、いっしょに歩いた時間だった。", "23")], started=iso(2026, 10, 8))
book(3, "キツネからの手紙", "真島 透", "done", "소설", [("待つことも、出会いの一部だと教えてくれた。", "77"), ("なかよくなるとは、長いあいだ名前を呼び合うこと。", "131")],
     finished=iso(2026, 3, 14), rec=True)
book(4, "小さな庭のノート", "岡 ひなた", "done", "수필", [("水をやる日より、待つ日のほうが多かった。", "15")], finished=iso(2026, 6, 2))
book(5, "風の休む場所", "加賀 蓮", "done", "시", [("風はとどまらないから、いつも新しい。", "9")], finished=iso(2026, 9, 21))
book(6, "街灯の下で", "白石 くるみ", "want", "소설", created=iso(2026, 10, 10))
book(7, "王さまの長い一日", "大野 航", "want", "인문", created=iso(2026, 10, 12))
book(8, "バラのための時間", "美空 そら", "want", "시", created=iso(2026, 10, 14))
book(9, "鉄道員の手帳", "古川 誠", "done", "인문", finished=iso(2026, 8, 11))
book(10, "夜空の散歩", "月岡 あかり", "reading", "자기계발", fmt="audio", started=iso(2026, 10, 12))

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
