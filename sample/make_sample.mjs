// 가상 연애 대화 생성기 (테스트용, 실존 인물 아님)
// 흐름: 썸·초반(뜨거움) → 안정 → 권태·싸움 → 이별 → 이별 후 짧은 연락
import { writeFileSync } from "node:fs";

let s = 20261208;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];

const ME = "지수", YOU = "민호";
const P = {
  hot: {
    me: ["뭐해?ㅋㅋ", "오빠 보고싶다ㅠㅠ", "오늘 진짜 재밌었어ㅎㅎ", "자기 퇴근했어?", "이모티콘", "ㅋㅋㅋㅋㅋ 아 웃겨", "내일 뭐 먹을까?", "사랑해❤️"],
    you: ["나도 보고싶어 자기야ㅎㅎ", "ㅋㅋㅋㅋ 귀여워", "지금 퇴근! 전화할게", "이모티콘", "우리 애기 뭐해", "주말에 바다 갈까?ㅎㅎ", "사랑해 많이❤️", "오늘 너무 좋았어"],
  },
  calm: {
    me: ["퇴근했어?", "저녁 뭐 먹었어", "ㅋㅋ 그렇구나", "주말에 뭐해?", "사진", "오늘 좀 피곤하다", "자기 잘자"],
    you: ["응 방금", "그냥 대충 먹었어", "ㅋㅋ", "아직 모르겠어", "피곤하겠다 쉬어", "잘자", "이모티콘"],
  },
  cold: {
    me: ["왜 답이 없어?", "요즘 왜 이렇게 연락이 늦어", "서운하다 진짜", "우리 얘기 좀 해", "또 바빠?", "됐어 그냥", "나만 노력하는 것 같아"],
    you: ["바빴어", "응", "미안 정신없었어", "나중에 얘기하자", "그만하자 좀", "피곤해", "왜 또 그래", "알겠어"],
  },
  breakup: [
    [ME, "우리 이대로 괜찮은 거 맞아?"],
    [YOU, "솔직히 요즘 많이 지쳤어"],
    [ME, "그게 무슨 말이야"],
    [YOU, "우리 그만하는 게 맞는 것 같아"],
    [ME, "진짜 헤어지자는 거야?"],
    [YOU, "응 미안해. 너 잘못 아니야"],
    [ME, "알겠어..."],
  ],
  after: [
    [21, YOU, "잘 지내?"],
    [21, ME, "응 그럭저럭. 너는?"],
    [21, YOU, "나도 그냥 그래ㅎㅎ 갑자기 생각나서"],
    [21, ME, "그렇구나"],
    [34, ME, "이번 주에 너 좋아하던 그 카페 지나갔어"],
    [34, YOU, "아 거기ㅋㅋ 아직 있구나"],
    [34, YOU, "그때 좋았는데"],
  ],
};

const start = new Date(2026, 2, 1, 20, 0); // 2026-03-01
const msgs = [];
const push = (t, who, text) => msgs.push({ t: new Date(t), who, text });

// 단계별 일수, 하루 대화 묶음 수, 답장 지연(분), 상대 선톡 확률
const phases = [
  { key: "hot", days: 75, bursts: [3, 5], delayMe: [1, 6], delayYou: [1, 8], youInit: 0.55, len: [4, 8] },
  { key: "calm", days: 75, bursts: [2, 3], delayMe: [2, 15], delayYou: [5, 40], youInit: 0.4, len: [3, 6] },
  { key: "cold", days: 50, bursts: [1, 2], delayMe: [2, 20], delayYou: [40, 300], youInit: 0.2, len: [2, 5] },
];
let day = new Date(start);
for (const ph of phases) {
  for (let d = 0; d < ph.days; d++) {
    const nb = ph.bursts[0] + Math.floor(rnd() * (ph.bursts[1] - ph.bursts[0] + 1));
    for (let b = 0; b < nb; b++) {
      let t = new Date(day);
      t.setHours(9 + Math.floor(rnd() * 14), Math.floor(rnd() * 60));
      let who = rnd() < ph.youInit ? YOU : ME;
      const n = ph.len[0] + Math.floor(rnd() * (ph.len[1] - ph.len[0] + 1));
      for (let i = 0; i < n; i++) {
        push(t, who, pick(P[ph.key][who === ME ? "me" : "you"]));
        const dl = who === ME ? ph.delayYou : ph.delayMe; // 다음 사람의 답장 지연
        t = new Date(t.getTime() + (dl[0] + rnd() * (dl[1] - dl[0])) * 60000);
        if (rnd() < 0.75) who = who === ME ? YOU : ME;
      }
    }
    day.setDate(day.getDate() + 1);
  }
}
// 이별 대화
let t = new Date(day); t.setHours(23, 10);
for (const [who, text] of P.breakup) { push(t, who, text); t = new Date(t.getTime() + (3 + rnd() * 10) * 60000); }
const breakDay = new Date(day);
// 이별 후
P.after.forEach(([dd, who, text], i) => {
  const tt = new Date(breakDay); tt.setDate(tt.getDate() + dd); tt.setHours(22, 10 + i * 3);
  push(tt, who, text);
});
msgs.sort((a, b) => a.t - b.t);

const pad = (n) => String(n).padStart(2, "0");
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const ampm = (d) => { const h = d.getHours(); return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())}`; };

// PC(윈도우) 내보내기 형식
let pc = `${YOU} 님과 카카오톡 대화\n저장한 날짜 : 2026-12-08 22:10:33\n\n`;
let lastDay = "";
for (const m of msgs) {
  const dk = m.t.toDateString();
  if (dk !== lastDay) { pc += `--------------- ${m.t.getFullYear()}년 ${m.t.getMonth() + 1}월 ${m.t.getDate()}일 ${WD[m.t.getDay()]}요일 ---------------\n`; lastDay = dk; }
  pc += `[${m.who}] [${ampm(m.t)}] ${m.text}\n`;
}
writeFileSync(new URL("./sample_pc.txt", import.meta.url), pc);

// 모바일(안드로이드/아이폰) 내보내기 형식
let mo = `${YOU}님과 카카오톡 대화\n저장한 날짜 : 2026. 12. 8. 오후 10:10\n\n`;
lastDay = "";
for (const m of msgs) {
  const dk = m.t.toDateString();
  if (dk !== lastDay) { mo += `\n${m.t.getFullYear()}년 ${m.t.getMonth() + 1}월 ${m.t.getDate()}일 ${WD[m.t.getDay()]}요일\n`; lastDay = dk; }
  mo += `${m.t.getFullYear()}. ${m.t.getMonth() + 1}. ${m.t.getDate()}. ${ampm(m.t)}, ${m.who} : ${m.text}\n`;
}
writeFileSync(new URL("./sample_mobile.txt", import.meta.url), mo);
console.log("messages", msgs.length, "breakup", breakDay.toDateString());
