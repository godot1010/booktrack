// 번역표 점검: index.html의 tr("…") 원문이 번역표(public/i18n/en.js)에 다 있는지, 안 쓰는 열쇠, {자리} 맞는지.
//   node tools/i18n-check.mjs            → 요약
//   node tools/i18n-check.mjs --missing  → 빠진 원문을 JSON으로(번역표에 붙여 넣기용)
import fs from "node:fs";
import vm from "node:vm";
const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const keys = new Set();
const body = html.split("\n").filter(l => !/^\s*\/\//.test(l)).join("\n"); // 주석 줄은 빼고
for(const m of body.matchAll(/\btr\("((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse('"' + m[1] + '"'));
// 언어: node tools/i18n-check.mjs [en|ja|es|fr] (기본 en)
const L = (process.argv.find(a => /^(en|ja|es|fr)$/.test(a)) || "en"), U = L.toUpperCase();
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL(`../public/i18n/${L}.js`, import.meta.url), "utf8"), box);
const en = box.window["BT_I18N_" + U] || {};
const dynamic = new Set(Object.keys(box.window[`BT_I18N_${U}_DYNAMIC`] || {}));
const missing = [...keys].filter(k => !(k in en));
const unused = Object.keys(en).filter(k => !keys.has(k) && !dynamic.has(k));
// 번역에 원문에 없는 {자리}가 있으면 문제(영어는 조사 {j} 같은 자리를 안 써도 됨)
const holes = Object.entries(en).filter(([k, v]) => (v.match(/\{\w+\}/g) || []).some(h => !k.includes(h))).map(([k]) => k);
if(process.argv.includes("--missing")){ console.log(JSON.stringify(missing, null, 1)); process.exit(0); }
console.log(`[${L}] 원문 ${keys.size}개 · 번역 ${Object.keys(en).length}개 · 빠짐 ${missing.length} · 안 씀 ${unused.length} · {자리} 안 맞음 ${holes.length}`);
if(unused.length) console.log("안 씀:", unused.slice(0, 20));
if(holes.length) console.log("{자리}:", holes);
