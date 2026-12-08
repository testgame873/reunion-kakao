const fs=require("fs"),p=require("path");
const root=p.join(__dirname,"..");
let html=fs.readFileSync(p.join(__dirname,"src.html"),"utf8");
const css=fs.readFileSync(p.join(__dirname,"style.css"),"utf8");
const an=fs.readFileSync(p.join(root,"analyzer.js"),"utf8");
const sample=fs.readFileSync(p.join(root,"sample","sample_pc.txt"),"utf8");
const sj=JSON.stringify(sample).replace(/</g,"\u003c");
html=html.replace("/*@@CSS@@*/",()=>css);
html=html.replace("/*@@ANALYZER@@*/",()=>an+"\nwindow.SAMPLE_TXT="+sj+";");
html=html.replace('const r = await fetch("sample.txt"); loadText(await r.text(), "sample");',()=>'loadText(window.SAMPLE_TXT, "sample");');
if(html.includes("fetch(")) throw new Error("fetch left");
fs.writeFileSync(p.join(__dirname,"index.html"),html);
fs.writeFileSync(p.join(root,"index.html"),html);
console.log("ok",(html.length/1024).toFixed(0)+"KB");

// 글꼴 파일을 beta/ 쪽에도 복사 (beta/index.html 이 상대경로로 읽음)
fs.mkdirSync(p.join(__dirname,"fonts"),{recursive:true});
for (const f of fs.readdirSync(p.join(root,"fonts"))) fs.copyFileSync(p.join(root,"fonts",f), p.join(__dirname,"fonts",f));
fs.mkdirSync(p.join(__dirname,"tarot"),{recursive:true});
for (const f of fs.readdirSync(p.join(root,"tarot"))) fs.copyFileSync(p.join(root,"tarot",f), p.join(__dirname,"tarot",f));
