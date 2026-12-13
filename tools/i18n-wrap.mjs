// Book612 화면 글자 자동 감싸기: public/index.html 스크립트의 한국어 글자를 tr("…")로 감싼다.
//   node tools/i18n-wrap.mjs          → 무엇을 감쌀지 개수만 보여 줌
//   node tools/i18n-wrap.mjs --write  → 실제로 고침
// 감싸는 것: ① 템플릿 글(`…`) 안의 화면 글자, aria-label·placeholder·title·alt 값
//            ② toast·ask·celebrate·msg·draw·oops·prompt 에 바로 넣는 한국어 문자열
// 안 감싸는 것(목록으로만 보여 줌, 손으로 판단): 비교에 쓰는 값, 저장되는 값(종류·상태 등), 그 밖의 문자열
import fs from "node:fs";
import { parse } from "@babel/parser";
import _traverse from "@babel/traverse";
const traverse = _traverse.default || _traverse;

const FILE = new URL("../public/index.html", import.meta.url);
const html = fs.readFileSync(FILE, "utf8");
const MARK = "// ───────────────────────── 다국어 틀";
const start = html.indexOf(MARK);
const end = html.indexOf("</script>", start);
const code = html.slice(start, end);
const HANGUL = /[가-힣]/;
const ast = parse(code, { sourceType: "script", errorRecovery: true });

const CALLS = new Set(["toast", "ask", "celebrate", "msg", "draw", "oops", "prompt"]);
const ATTRS = new Set(["aria-label", "placeholder", "title", "alt"]);
const edits = [];   // {from, to, text}
const wrapped = [];
// 문자열을 감싸면 안 되는 자리: 저장·비교에 쓰는 한국어 값
function skipReason(path){
  const p = path.parentPath, n = path.node;
  if(p.isBinaryExpression() && /^(===|!==|==|!=)$/.test(p.node.operator)) return "비교";
  if(p.isSwitchCase()) return "case";
  if(p.isObjectProperty() && p.node.key === n) return "열쇠";
  if(p.isMemberExpression() && p.node.property === n) return "열쇠";
  if(p.isCallExpression()){
    const c = p.node.callee;
    const name = c.type === "Identifier" ? c.name : c.type === "MemberExpression" && c.property.type === "Identifier" ? c.property.name : "";
    if(["includes", "indexOf", "startsWith", "endsWith", "split", "replace", "replaceAll", "setItem", "getItem", "RegExp", "josa", "test", "match"].includes(name)) return "함수 " + name;
  }
  if(p.isNewExpression()) return "new";
  // 책에 저장되는 종류 값(genre: … "기타")
  const prop = path.findParent(x => x.isObjectProperty());
  if(prop && prop.node.key && (prop.node.key.name === "genre" || prop.node.key.value === "genre")) return "저장 값 genre";
  // 저장되는 책 종류 목록
  const decl = path.findParent(x => x.isVariableDeclarator());
  if(decl && decl.node.id.type === "Identifier" && ["GENRES"].includes(decl.node.id.name)) return "저장 값 " + decl.node.id.name;
  return "";
}
const report = [];
const lineOf = pos => code.slice(0, pos).split("\n").length;
const q = s => '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';

function isTrCall(path){
  const p = path.parentPath;
  return p && p.isCallExpression() && p.node.callee.type === "Identifier" && p.node.callee.name === "tr";
}

traverse(ast, {
  TemplateLiteral(path){
    if(isTrCall(path)) return;
    // 태그 안/속성 값 상태를 글 조각마다 이어서 센다
    let state = "text", attr = "", quote = "";
    for(const qs of path.node.quasis){
      const raw = qs.value.raw, base = qs.start;
      let i = 0, runStart = -1;
      const flush = (j) => {
        if(runStart < 0) return;
        let a = runStart, b = j;
        while(a < b && /\s/.test(raw[a])) a++;
        while(b > a && /\s/.test(raw[b - 1])) b--;
        const t = raw.slice(a, b);
        if(HANGUL.test(t)){
          if(state === "text" || (state === "val" && ATTRS.has(attr)))
            edits.push({ from: base + a, to: base + b, text: "${tr(" + q(t) + ")}" });
          else report.push(`${lineOf(base + a)}: 속성 ${attr}="${t}" (안 감쌈)`);
        }
        runStart = -1;
      };
      for(; i < raw.length; i++){
        const c = raw[i];
        if(state === "text"){
          if(c === "<" && /[a-zA-Z\/!]/.test(raw[i + 1] || "")){ flush(i); state = "tag"; continue; }
          if(c === "\n"){ flush(i); continue; }
          if(runStart < 0) runStart = i;
        } else if(state === "tag"){
          if(c === ">"){ state = "text"; continue; }
          if(c === "="){ const m = raw.slice(0, i).match(/([\w-]+)\s*$/); attr = m ? m[1] : ""; continue; }
          if(c === '"' || c === "'"){ state = "val"; quote = c; runStart = i + 1; continue; }
        } else if(state === "val"){
          if(c === quote){ flush(i); state = "tag"; continue; }
          if(runStart < 0) runStart = i;
        }
      }
      // 조각 끝(다음은 ${…}): 글자 칸은 여기서 끊는다
      if(state === "text" || state === "val") flush(raw.length);
      if(state === "val") runStart = -1;
    }
  },
  StringLiteral(path){
    const v = path.node.value;
    if(!HANGUL.test(v) || isTrCall(path)) return;
    const why = skipReason(path);
    if(why){ report.push(`${lineOf(path.node.start)}: [${why}] "${v.slice(0, 40)}"`); return; }
    edits.push({ from: path.node.start, to: path.node.end, text: "tr(" + q(v) + ")" });
    wrapped.push(`${lineOf(path.node.start)}: "${v.slice(0, 50)}"`);

  },
});

console.log(`감쌀 곳 ${edits.length}개, 손으로 볼 곳 ${report.length}개`);
if(process.argv.includes("--report")) console.log(report.join("\n"));
if(process.argv.includes("--wrapped")) console.log(wrapped.join("\n"));
if(process.argv.includes("--write")){
  edits.sort((a, b) => b.from - a.from);
  let out = code;
  for(const e of edits) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  fs.writeFileSync(FILE, html.slice(0, start) + out + html.slice(end));
  console.log("고침");
}
