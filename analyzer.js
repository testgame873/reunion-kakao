/* 카톡 대화 재회 가능성 분석기 (브라우저·Node 공용, 의존성 없음)
 * parse(text)            → 카톡 내보내기 텍스트(PC·모바일·맥 CSV)를 메시지 배열로
 * analyze(msgs, opts)    → 지표·월별 온도·재회 가능성 구간·신호
 * mask(text, names)      → 전화번호·이메일·계좌·이름 가리기
 * aiPayload(msgs, res)   → AI 해석용 요약(가린 발췌 포함)
 */
(function (root) {
  "use strict";
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;

  // ---------- 파싱 ----------
  const toH = (ap, h) => { h = +h; if (ap === "오후" && h < 12) h += 12; if (ap === "오전" && h === 12) h = 0; return h; };
  const RE = {
    pcDay: /^-{3,}\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일.*-{3,}\s*$/,
    pcMsg: /^\[(.+?)\]\s*\[(오전|오후)\s*(\d{1,2}):(\d{2})\]\s?(.*)$/,
    moMsg: /^(\d{4})[.년]\s*(\d{1,2})[.월]\s*(\d{1,2})[.일]?\s*(?:(오전|오후)\s*)?(\d{1,2}):(\d{2}),\s*(.+?)\s:\s?(.*)$/,
    moSys: /^(\d{4})[.년]\s*(\d{1,2})[.월]\s*(\d{1,2})[.일]?\s*(?:(오전|오후)\s*)?(\d{1,2}):(\d{2})(?::\d{2})?[:,]?\s*(.*)$/,
    dayHead: /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일\s*\S*요일\s*$/,
    csv: /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::\d{2})?,"?(.*?)"?,"?(.*?)"?$/,
  };
  const SYS = /^(사진|동영상|이모티콘|파일|음성메시지|삭제된 메시지입니다\.?|사진 \d+장)$/;

  function rtfToText(r) {
    r = r.replace(/\\\r?\n/g, "\\par ").replace(/\r?\n/g, "");
    r = r.replace(/\{\\\*[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, "").replace(/\{\\(?:fonttbl|colortbl|stylesheet|info)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, "");
    r = r.replace(/\\uc\d+ ?/g, "");
    r = r.replace(/\\u(-?\d+) ?/g, (m, n) => String.fromCharCode(+n < 0 ? +n + 65536 : +n));
    r = r.replace(/\\(?:par|line)d? ?/g, "\n").replace(/\\tab ?/g, "\t");
    r = r.replace(/\\'[0-9a-fA-F]{2}/g, "").replace(/\\([\\{}])/g, "\u0001$1");
    r = r.replace(/\\[a-zA-Z]+-?\d* ?/g, "").replace(/[{}]/g, "").replace(/\u0001/g, "");
    return r;
  }

  function parse(text) {
    if (/^\s*\{\\rtf/.test(text)) text = rtfToText(text);
    const lines = String(text).replace(/\r/g, "").split("\n");
    const out = [];
    let day = null, format = "unknown";
    for (const raw of lines) {
      const line = raw.replace(/^\uFEFF/, "");
      if (!line.trim()) continue;
      let m;
      if ((m = line.match(RE.pcDay))) { day = [+m[1], +m[2] - 1, +m[3]]; format = "pc"; continue; }
      if ((m = line.match(RE.dayHead))) { day = [+m[1], +m[2] - 1, +m[3]]; continue; }
      if (!day && RE.pcMsg.test(line)) { const d = new Date(); day = [d.getFullYear(), d.getMonth(), d.getDate()]; }
      if (day && (m = line.match(RE.pcMsg))) {
        out.push(mk(new Date(day[0], day[1], day[2], toH(m[2], m[3]), +m[4]), m[1], m[5]));
        continue;
      }
      if ((m = line.match(RE.moMsg))) {
        format = format === "unknown" ? "mobile" : format;
        out.push(mk(new Date(+m[1], +m[2] - 1, +m[3], m[4] ? toH(m[4], m[5]) : +m[5], +m[6]), m[7].trim(), m[8]));
        continue;
      }
      if ((m = line.match(RE.csv))) {
        format = "csv";
        out.push(mk(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), m[6], m[7].replace(/""/g, '"')));
        continue;
      }
      if (RE.moSys.test(line) || /님과 카카오톡 대화|저장한 날짜|^Date,User,Message/.test(line)) continue;
      // 여러 줄 메시지의 이어지는 줄
      if (out.length) out[out.length - 1].text += "\n" + line;
    }
    out.sort((a, b) => a.t - b.t);
    const counts = {};
    for (const x of out) counts[x.who] = (counts[x.who] || 0) + 1;
    const participants = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
    return { messages: out, participants, format };
  }
  function mk(t, who, text) {
    text = (text || "").trim();
    return { t, who: who.trim(), text, kind: SYS.test(text) ? text.replace(/ \d+장/, "") : "text" };
  }

  // ---------- 가리기 ----------
  function mask(text, names) {
    let s = String(text)
      .replace(/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g, "[전화번호]")
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[이메일]")
      .replace(/\d{2,6}-\d{2,6}-\d{2,8}/g, "[번호]")
      .replace(/https?:\/\/\S+/g, "[링크]");
    if (names) for (const [n, r] of Object.entries(names)) if (n) s = s.split(n).join(r);
    return s;
  }

  // ---------- 지표 ----------
  const WORDS = {
    laugh: /[ㅋㅎ]{2,}/g,
    emoji: /이모티콘|[\u{1F300}-\u{1FAFF}\u2764\u2665]/gu,
    affection: /사랑|보고\s?싶|자기|애기|여보|좋아해|❤|♥|💕|😘/g,
    conflict: /서운|짜증|됐어|그만해|그만하|왜\s?또|지쳤|지친|헤어지|헤어져|실망|화났|답답|싫어|미안/g,
    nostalgia: /생각나|좋았는데|그립|잘\s?지내|보고\s?싶|그때|미안했|다시/g,
    breakup: /헤어지|헤어져|그만하자|그만 만나|이별|끝내자/,
    question: /\?|뭐\s?해|어때|어디야|했어\?|먹었어/g,
  };
  const cnt = (s, re) => (s.match(re) || []).length;
  const median = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };
  const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

  function stats(list, all, who) {
    const mine = list.filter((m) => m.who === who);
    const replies = [];
    const starts = { me: 0, total: 0 };
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1], b = all[i];
      if (!list.includes(b)) continue;
      const gap = b.t - a.t;
      if (gap >= 6 * HOUR) { starts.total++; if (b.who === who) starts.me++; }
      else if (b.who === who && a.who !== who && gap <= 12 * HOUR) replies.push(gap / MIN);
    }
    const txt = mine.filter((m) => m.kind === "text");
    const n = mine.length || 1;
    const days = list.length ? Math.max(1, (list[list.length - 1].t - list[0].t) / DAY) : 1;
    return {
      count: mine.length,
      perDay: r1(mine.length / days),
      share: list.length ? Math.round((mine.length / list.length) * 100) : null,
      replyMin: r1(median(replies)),
      initRate: starts.total ? Math.round((starts.me / starts.total) * 100) : null,
      avgLen: r1(txt.reduce((s, m) => s + m.text.length, 0) / (txt.length || 1)),
      laugh: r1((mine.reduce((s, m) => s + cnt(m.text, WORDS.laugh), 0) / n) * 100),
      emoji: r1((mine.reduce((s, m) => s + cnt(m.text, WORDS.emoji) + (m.kind === "이모티콘" ? 1 : 0), 0) / n) * 100),
      affection: r1((mine.reduce((s, m) => s + cnt(m.text, WORDS.affection), 0) / n) * 100),
      conflict: r1((mine.reduce((s, m) => s + cnt(m.text, WORDS.conflict), 0) / n) * 100),
      question: r1((mine.reduce((s, m) => s + Math.min(1, cnt(m.text, WORDS.question)), 0) / n) * 100),
      night: mine.length ? Math.round((mine.filter((m) => { const h = m.t.getHours(); return h >= 23 || h < 4; }).length / mine.length) * 100) : null,
    };
  }

  function analyze(messages, opts = {}) {
    const msgs = messages;
    if (msgs.length < 5) return { error: "메시지가 너무 적어요. 최소 5개 이상의 대화가 필요해요." };
    const names = [...new Set(msgs.map((m) => m.who))];
    const me = opts.me || names[1], other = opts.other || names.find((n) => n !== me);
    const mode = opts.mode === "crush" || opts.mode === "dating" ? opts.mode : "breakup";
    // 이별 시점: 입력값 > 자동 감지(마지막 이별 단어)
    let breakAt = null;
    if (opts.breakupDate && mode === "breakup") { const d = new Date(opts.breakupDate); breakAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59); }
    let breakAuto = false;
    if (!breakAt && mode === "breakup") {
      for (let i = msgs.length - 1; i >= 0; i--) if (WORDS.breakup.test(msgs[i].text)) {
        // 이별 단어가 나온 대화 묶음이 끝나는 시점까지 (6시간 이상 끊기기 전)
        let j = i;
        while (j + 1 < msgs.length && msgs[j + 1].t - msgs[j].t < 6 * HOUR) j++;
        breakAt = msgs[j].t; breakAuto = true; break;
      }
    }
    const first = msgs[0].t, last = msgs[msgs.length - 1].t;
    const before = breakAt ? msgs.filter((m) => m.t <= breakAt) : msgs;
    const after = breakAt ? msgs.filter((m) => m.t > breakAt) : [];
    const bEnd = before.length ? before[before.length - 1].t : last;
    const early = before.filter((m) => m.t - first <= 30 * DAY);
    let late = before.filter((m) => bEnd - m.t <= 30 * DAY);
    // 짝사랑·연애중은 '최근'이 너무 적으면 마지막 100개로
    if (mode !== "breakup" && late.length < 100) late = before.slice(-100);

    const P = (list) => ({ me: stats(list, msgs, me), other: stats(list, msgs, other) });
    const phase = { early: P(early), late: P(late), after: P(after) };

    // 월별 대화 온도 (상대·나 각각, 자기 최댓값 대비 0~100)
    const byMonth = {};
    for (const m of msgs) {
      const k = `${m.t.getFullYear()}-${String(m.t.getMonth() + 1).padStart(2, "0")}`;
      (byMonth[k] = byMonth[k] || []).push(m);
    }
    const months = Object.keys(byMonth).sort();
    const raw = months.map((k) => ({ month: k, ...P(byMonth[k]) }));
    const temp = (who) => {
      const v = raw.map((r) => r[who]);
      const mx = (f) => Math.max(1e-9, ...v.map((x) => x[f] || 0));
      const mxR = Math.max(1, ...v.map((x) => Math.log1p(x.replyMin || 0)));
      return v.map((x) => {
        if (!x.count) return 0;
        const warm = (x.laugh || 0) + (x.emoji || 0) + 2 * (x.affection || 0);
        const warmMax = Math.max(1e-9, ...v.map((y) => (y.laugh || 0) + (y.emoji || 0) + 2 * (y.affection || 0)));
        const speed = x.replyMin == null ? 0.5 : 1 - Math.log1p(x.replyMin) / mxR;
        return Math.round(100 * (0.35 * (x.perDay / mx("perDay")) + 0.4 * (warm / warmMax) + 0.25 * speed));
      });
    };
    const monthly = raw.map((r, i) => ({ month: r.month, count: byMonth[r.month].length }));
    const tOther = temp("other"), tMe = temp("me");
    monthly.forEach((m, i) => { m.other = tOther[i]; m.me = tMe[i]; });

    if (mode !== "breakup") {
      const r = relationSignals(mode, phase, monthly);
      return { me, other, mode, format: opts.format, range: { first, last, total: msgs.length, days: Math.round((last - first) / DAY) + 1 }, breakup: null, phase, monthly, score: r.score, band: r.band, signals: r.signals };
    }
    // 신호와 점수 (규칙 기반, 보장 아님)
    const E = phase.early.other, L = phase.late.other, A = phase.after.other;
    const sig = [];
    let score = 45;
    const add = (pts, type, title, detail) => { score += pts; sig.push({ type, title, detail, pts }); };

    if (E.replyMin != null && L.replyMin != null) {
      const ratio = L.replyMin / Math.max(1, E.replyMin);
      if (ratio >= 5) add(-10, "neg", "답장이 크게 느려졌어요", `상대 답장 중간값이 연애 초반 ${fmtMin(E.replyMin)} → 이별 직전 ${fmtMin(L.replyMin)}`);
      else if (ratio >= 2) add(-5, "neg", "답장이 느려졌어요", `초반 ${fmtMin(E.replyMin)} → 직전 ${fmtMin(L.replyMin)}`);
      else add(5, "pos", "답장 속도는 크게 변하지 않았어요", `초반 ${fmtMin(E.replyMin)} → 직전 ${fmtMin(L.replyMin)}`);
    }
    if (E.initRate != null && L.initRate != null) {
      const d = E.initRate - L.initRate;
      if (d >= 25) add(-5, "neg", "상대가 먼저 말을 거는 일이 줄었어요", `상대 선톡 비율 ${E.initRate}% → ${L.initRate}%`);
      else if (d <= 0) add(5, "pos", "상대 선톡 비율이 유지됐어요", `${E.initRate}% → ${L.initRate}%`);
    }
    if (E.affection > 5 && L.affection <= E.affection * 0.25) add(-5, "neg", "애정 표현이 거의 사라졌어요", `메시지 100개당 ${E.affection} → ${L.affection}`);
    const conf = (phase.late.me.conflict + L.conflict) / 2;
    if (conf >= 15) add(-5, "neg", "이별 직전 갈등 표현이 많았어요", `서운·그만·지쳤 등 메시지 100개당 ${r1(conf)}`);

    const daysSince = breakAt ? Math.round((last - breakAt) / DAY) : null;
    if (breakAt) {
      const afterOther = after.filter((m) => m.who === other);
      const otherFirst = after.find((m, i) => m.who === other && (i === 0 || m.t - after[i - 1].t >= 6 * HOUR));
      if (otherFirst) add(15, "pos", "이별 후 상대가 먼저 연락했어요", `${fmtDate(otherFirst.t)} 「${clip(otherFirst.text)}」`);
      else if (after.length) add(3, "neu", "이별 후 대화가 있었어요", `이별 후 메시지 ${after.length}개`);
      const nost = afterOther.reduce((s, m) => s + cnt(m.text, WORDS.nostalgia), 0);
      if (nost) add(10, "pos", "상대가 지난 시간을 떠올리는 말을 했어요", `「생각나」 「좋았는데」 「잘 지내」 같은 표현 ${nost}번`);
      if (A.replyMin != null && L.replyMin != null && A.replyMin < L.replyMin) add(5, "pos", "이별 후 답장이 이별 직전보다 빨라요", `${fmtMin(L.replyMin)} → ${fmtMin(A.replyMin)}`);
      if (!after.length && daysSince >= 14) add(-10, "neg", "이별 후 연락이 없어요", `이별 후 ${daysSince}일`);
    }
    if (opts.whoEnded === "me") add(10, "pos", "내가 이별을 말했어요", "상대가 붙잡을 여지가 남아 있는 경우가 많아요");
    if (opts.whoEnded === "other") add(-5, "neg", "상대가 이별을 말했어요", "상대의 결심 이유를 이해하는 게 먼저예요");
    if (daysSince != null && daysSince > 365) add(-10, "neg", "이별 후 1년이 넘었어요", `${daysSince}일`);

    score = Math.max(5, Math.min(90, score));
    const band = bandOf("breakup", score);

    return {
      me, other, mode, format: opts.format,
      range: { first, last, total: msgs.length, days: Math.round((last - first) / DAY) + 1 },
      breakup: breakAt ? { at: breakAt, auto: breakAuto, daysSince } : null,
      phase, monthly, score, band,
      signals: sig.sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)),
    };
  }

  // 짝사랑·연애중: 최근 30일의 주고받음(짝사랑) 또는 초반 대비 최근 변화(연애중)
  const BANDS = {
    breakup: ["쉽지 않음", "조건부 가능", "가능성 있음"],
    crush: ["친구 쪽에 가까워요", "아직 알 수 없어요", "마음 있어 보여요"],
    dating: ["점검이 필요해요", "조금 식었어요", "따뜻해요"],
  };
  function bandOf(mode, score) {
    const L = BANDS[mode], k = score >= 62 ? 2 : score >= 38 ? 1 : 0;
    return { key: ["low", "mid", "high"][k], label: L[k], labels: L };
  }
  function relationSignals(mode, phase, monthly) {
    const E = phase.early.other, R = phase.late.other, Rm = phase.late.me, Em = phase.early.me;
    const sig = []; let score = 45;
    const add = (pts, type, title, detail) => { score += pts; sig.push({ type, title, detail, pts }); };
    const tr = monthly.length >= 2 ? monthly[monthly.length - 1].other - Math.max(...monthly.slice(0, -1).map((m) => m.other)) : null;
    if (mode === "crush") {
      if (R.initRate != null) {
        if (R.initRate >= 45) add(10, "pos", "상대도 먼저 말을 걸어요", `최근 대화 시작 중 상대가 ${R.initRate}%`);
        else if (R.initRate <= 20) add(-10, "neg", "대화는 주로 내가 시작해요", `최근 상대 선톡 비율 ${R.initRate}%`);
        else add(0, "neu", "선톡은 반반에 가까워요", `상대 ${R.initRate}%`);
      }
      if (R.replyMin != null && Rm.replyMin != null) {
        if (R.replyMin <= Rm.replyMin * 1.2) add(5, "pos", "상대 답장이 나만큼 빨라요", `상대 ${fmtMin(R.replyMin)} · 나 ${fmtMin(Rm.replyMin)}`);
        else if (R.replyMin >= Rm.replyMin * 3 && R.replyMin > 30) add(-5, "neg", "상대 답장이 나보다 많이 느려요", `상대 ${fmtMin(R.replyMin)} · 나 ${fmtMin(Rm.replyMin)}`);
      }
      if (Rm.avgLen) {
        if (R.avgLen >= Rm.avgLen * 0.8) add(5, "pos", "상대도 길게 답해요", `평균 길이 상대 ${R.avgLen}자 · 나 ${Rm.avgLen}자`);
        else if (R.avgLen <= Rm.avgLen * 0.5) add(-5, "neg", "상대 답이 짧은 편이에요", `평균 길이 상대 ${R.avgLen}자 · 나 ${Rm.avgLen}자`);
      }
      if (R.question >= 15) add(5, "pos", "상대가 나에 대해 자주 물어봐요", `질문이 담긴 메시지 100개당 ${R.question}`);
      if ((R.laugh || 0) + (R.emoji || 0) >= 30) add(5, "pos", "웃음과 이모티콘이 많아요", `100개당 웃음 ${R.laugh} · 이모티콘 ${R.emoji}`);
      if (R.night >= 20) add(5, "pos", "늦은 밤에도 대화가 이어져요", `상대 메시지의 ${R.night}%가 밤 11시~새벽 4시`);
      if (R.affection >= 3) add(5, "pos", "호감 표현이 보여요", `보고 싶다·좋아 같은 표현 100개당 ${R.affection}`);
    } else {
      if (E.replyMin != null && R.replyMin != null) {
        const ratio = R.replyMin / Math.max(1, E.replyMin);
        if (ratio >= 5) add(-10, "neg", "답장이 크게 느려졌어요", `연애 초반 ${fmtMin(E.replyMin)} → 최근 ${fmtMin(R.replyMin)}`);
        else if (ratio >= 2) add(-5, "neg", "답장이 느려졌어요", `초반 ${fmtMin(E.replyMin)} → 최근 ${fmtMin(R.replyMin)}`);
        else add(5, "pos", "답장 속도가 유지되고 있어요", `초반 ${fmtMin(E.replyMin)} → 최근 ${fmtMin(R.replyMin)}`);
      }
      if (E.initRate != null && R.initRate != null) {
        if (E.initRate - R.initRate >= 25) add(-5, "neg", "상대가 먼저 연락하는 일이 줄었어요", `상대 선톡 비율 ${E.initRate}% → ${R.initRate}%`);
        else if (R.initRate >= 40) add(5, "pos", "상대도 먼저 연락해요", `최근 상대 선톡 비율 ${R.initRate}%`);
      }
      if (E.affection > 5) {
        if (R.affection <= E.affection * 0.25) add(-5, "neg", "애정 표현이 많이 줄었어요", `100개당 ${E.affection} → ${R.affection}`);
        else if (R.affection >= E.affection * 0.6) add(5, "pos", "애정 표현이 유지되고 있어요", `100개당 ${E.affection} → ${R.affection}`);
      }
      const conf = ((Rm.conflict || 0) + (R.conflict || 0)) / 2;
      if (conf >= 15) add(-10, "neg", "최근 서운함·갈등 표현이 많아요", `서운·짜증·지쳤 등 100개당 ${r1(conf)}`);
      else if (conf <= 3) add(5, "pos", "최근 갈등 표현이 적어요", `100개당 ${r1(conf)}`);
      if (E.perDay && R.perDay <= E.perDay * 0.3) add(-5, "neg", "대화량이 많이 줄었어요", `하루 ${E.perDay}개 → ${R.perDay}개`);
    }
    if (tr != null) {
      if (tr >= 0) add(5, "pos", "대화 온도가 올라가고 있어요", "최근 달이 지난 달들보다 따뜻해요");
      else if (tr <= -30) add(-5, "neg", "대화 온도가 내려가고 있어요", "가장 따뜻했던 달보다 많이 식었어요");
    }
    score = Math.max(5, Math.min(90, score));
    return { score, band: bandOf(mode, score), signals: sig.sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)) };
  }

  function fmtMin(m) { if (m == null) return "-"; if (m < 1) return "1분 안"; if (m < 60) return `${Math.round(m)}분`; return `${r1(m / 60)}시간`; }
  function fmtDate(d) { return `${d.getMonth() + 1}월 ${d.getDate()}일`; }
  function clip(s, n = 24) { s = String(s).replace(/\n/g, " "); return s.length > n ? s.slice(0, n) + "…" : s; }

  // AI 해석에 보낼 요약: 지표 + 가린 발췌(직전 30일 일부 + 이별 후 전부, 최대 80줄)
  function aiPayload(messages, res) {
    const nm = { [res.me]: "나", [res.other]: "상대" };
    const bt = res.breakup ? res.breakup.at : null;
    const lateMsgs = messages.filter((m) => (!bt || m.t <= bt) && res.range.last - m.t <= (bt ? res.range.last - bt + 30 * DAY : 30 * DAY));
    const afterMsgs = bt ? messages.filter((m) => m.t > bt) : [];
    const pickLate = (res.mode && res.mode !== "breakup" ? messages : lateMsgs).filter((m) => m.kind === "text").slice(-50);
    const lines = [...pickLate, ...afterMsgs.slice(0, 30)]
      .filter((m, i, a) => a.indexOf(m) === i)
      .map((m) => `${m.t.getMonth() + 1}/${m.t.getDate()} ${String(m.t.getHours()).padStart(2, "0")}:${String(m.t.getMinutes()).padStart(2, "0")} ${nm[m.who] || "?"}: ${mask(m.text, nm)}`);
    const MODE = { breakup: "이별 후 재회를 원함", crush: "짝사랑 중", dating: "연애 중" };
    if (res.mode && res.mode !== "breakup") return {
      상태: MODE[res.mode], 기간: `${res.range.days}일, 메시지 ${res.range.total}개`,
      처음_상대: res.phase.early.other, 최근_상대: res.phase.late.other, 처음_나: res.phase.early.me, 최근_나: res.phase.late.me,
      규칙_신호: res.signals.map((s) => `${s.type === "pos" ? "+" : s.type === "neg" ? "-" : "·"} ${s.title}: ${s.detail}`),
      판단_구간: res.band.label, 발췌: lines,
    };
    return {
      상태: MODE.breakup, 기간: `${res.range.days}일, 메시지 ${res.range.total}개`,
      이별: res.breakup ? `${fmtDate(res.breakup.at)}${res.breakup.auto ? "(대화에서 자동 감지)" : ""}, 이후 ${res.breakup.daysSince}일` : "미확인",
      초반_상대: res.phase.early.other, 직전_상대: res.phase.late.other, 이별후_상대: res.phase.after.other,
      초반_나: res.phase.early.me, 직전_나: res.phase.late.me,
      규칙_신호: res.signals.map((s) => `${s.type === "pos" ? "+" : s.type === "neg" ? "-" : "·"} ${s.title}: ${s.detail}`),
      가능성_구간: res.band.label,
      발췌: lines,
    };
  }

  // 무료 맛보기: 최근 메시지 20개만으로 지금의 온도
  function quick(messages, opts = {}) {
    const all = messages, recent = all.slice(-20);
    const names = [...new Set(all.map((m) => m.who))];
    const me = opts.me || names[1], other = opts.other || names.find((n) => n !== me);
    const O = stats(recent, all, other), M = stats(recent, all, me);
    if (opts.noTime) { O.replyMin = null; M.replyMin = null; }
    const count = (who, re) => recent.filter((m) => m.who === who).reduce((s, m) => s + Math.min(1, cnt(m.text, re)), 0);
    const init = { me: 0, other: 0 };
    const before = all[all.length - recent.length - 1];
    recent.forEach((m, i) => {
      const prev = i ? recent[i - 1] : before;
      if (!prev || m.t - prev.t >= 3 * HOUR) { if (m.who === other) init.other++; else if (m.who === me) init.me++; }
    });
    const q = {
      n: recent.length, me, other, O, M, init,
      qO: count(other, WORDS.question), warmO: count(other, WORDS.laugh) + count(other, WORDS.emoji) + recent.filter((m) => m.who === other && m.kind === "이모티콘").length,
      affO: count(other, WORDS.affection),
    };
    // 말의 내용: 상대의 거절·그리움, 나의 매달림 (실제 문장을 인용하려고 첫 문장도 저장)
    const CUE = {
      rej: /헤어졌|이러지\s?말|그만\s?하|그만하자|연락\s?(하지|하지마|말아|안\s?했으면)|안\s?들어|끝났|끝내|정리\s?하|부담|싫어|차단|만나지\s?말|다시는|잊어|돌아갈\s?수\s?없|안\s?돼|못\s?해/,
      long: /보고\s?싶|그립|그리워|생각\s?(나|났|이\s?나)|미치겠|사랑해|좋아해|후회|꿈에|그때\s?좋았/,
      plead: /제발|부탁|돌아와|다시\s?만나|보러\s?와|만나\s?줘|힘들어|한\s?번만|기회/,
    };
    const hit = (who, re) => recent.filter((m) => m.who === who && m.kind === "text" && re.test(m.text));
    let rej = hit(other, CUE.rej);
    const lng = hit(other, CUE.long), pld = hit(me, CUE.plead);
    // 선을 그은 뒤에 상대가 3번 이상 더 말을 걸었으면 지난 일로 봄 (헤어진 뒤 다시 연락한 경우)
    if (rej.length) { const li = recent.lastIndexOf(rej[rej.length - 1]); if (recent.slice(li + 1).filter((m) => m.who === other).length >= 3) rej = []; }
    const quote = (arr) => (arr[0] ? arr[0].text.replace(/\s+/g, " ").slice(0, 24) : "");
    Object.assign(q, { noTime: !!opts.noTime, rejO: rej.length, longO: lng.length, pleadM: pld.length, rejQ: quote(rej), longQ: quote(lng), pleadQ: pld.slice(0, 2).map((m) => m.text.replace(/\s+/g, " ").slice(0, 14)) });
    let p = 0;
    if (O.replyMin != null) p += O.replyMin <= 10 ? 1 : O.replyMin >= 120 ? -1 : 0;
    if (O.share != null && !rej.length) p += O.share >= 45 ? 1 : O.share <= 30 ? -1 : 0;
    p -= Math.min(4, rej.length * 2);
    if (pld.length >= 2 && rej.length) p -= 1;
    if (q.qO > 0) p++;
    if (q.warmO > 0) p++;
    if (q.affO > 0) p++;
    if (init.other > 0) p++;
    q.points = p;
    q.temp = rej.length && lng.length ? "mixed" : p >= 3 ? "warm" : p >= 1 ? "mid" : "cool";
    return q;
  }

  const api = { parse, analyze, quick, mask, aiPayload, fmtMin };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KakaoAnalyzer = api;
})(typeof window !== "undefined" ? window : globalThis);
