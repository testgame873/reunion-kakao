const A = require("./analyzer.js");
const fs = require("fs");
for (const f of ["sample/sample_pc.txt", "sample/sample_mobile.txt"]) {
  const p = A.parse(fs.readFileSync(f, "utf8"));
  console.log("==", f, p.format, p.messages.length, JSON.stringify(p.participants));
  const r = A.analyze(p.messages, { me: "지수", other: "민호", whoEnded: "other" });
  console.log("breakup", r.breakup, "score", r.score, r.band.label);
  console.log("early", JSON.stringify(r.phase.early.other));
  console.log("late ", JSON.stringify(r.phase.late.other));
  console.log("after", JSON.stringify(r.phase.after.other));
  console.log("monthly", JSON.stringify(r.monthly));
  for (const s of r.signals) console.log(" ", s.type, s.pts, s.title, "|", s.detail);
}
const p = A.parse(fs.readFileSync("sample/sample_pc.txt", "utf8"));
const r = A.analyze(p.messages, { me: "지수", other: "민호" });
const pl = A.aiPayload(p.messages, r);
console.log("payload lines", pl.발췌.length, pl.발췌.slice(-6));
console.log(A.mask("내 번호 010-1234-5678 메일 a@b.com 민호야", {"민호":"상대"}));
