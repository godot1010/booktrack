# 스토어용 가로 소개 영상: 세로 폰 녹화(1080x1920)를 1920x1080 밤하늘 바탕 오른쪽에 넣고, 왼쪽에 장면별 큰 글을 붙인다.
# 사용: python promo_화면합치기.py 녹화.webm 층폴더 "T0,..,Tn" Tend 출력.mp4  → 시간축은 녹화와 같게 두어 합치기.py를 그대로 쓴다
import subprocess, sys
FF = r"C:\Users\user\AppData\Roaming\Python\Python314\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v7.1.exe"
webm, L, Ts, Tend, out = sys.argv[1:6]
T = [float(x) for x in Ts.split(",")]; Tend = float(Tend); total = Tend + 1
N = len(T)                              # 장면 수(한국어 6, 영어 7)
END_AT = T[-1] + 4.0                    # 마지막 장면 4초 뒤 끝 화면
spans = [(f"t{i}", T[i], T[i + 1] if i < N - 1 else END_AT) for i in range(N)] + [("end", END_AT, total)]
args = [FF, "-v", "error", "-y", "-i", webm, "-loop", "1", "-t", f"{total}", "-i", f"{L}/bg.png", "-loop", "1", "-t", f"{total}", "-i", f"{L}/mask.png"]
for name, _, _ in spans: args += ["-loop", "1", "-t", f"{total}", "-i", f"{L}/{name}.png"]
fc = "[0:v]fps=30,scale=540:960,format=rgba[ph0];[2:v]format=gray,scale=540:960[m];[ph0][m]alphamerge[ph];[1:v]format=rgba[bg];[bg][ph]overlay=1220:60[v0]"
for k, (name, a, b) in enumerate(spans):
    i = 3 + k
    fin = f"fade=in:st={a:.2f}:d=0.4:alpha=1" + ("" if name == "end" else f",fade=out:st={b - 0.35:.2f}:d=0.35:alpha=1")
    fc += f";[{i}:v]format=rgba,{fin}[l{k}];[v{k}][l{k}]overlay=0:0:enable='between(t,{a - 0.05:.2f},{b + 0.05:.2f})'[v{k + 1}]"
args += ["-filter_complex", fc, "-map", f"[v{len(spans)}]", "-t", f"{total}", "-r", "30", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", out]
subprocess.run(args, check=True); print("ok", out)
