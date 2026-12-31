/**
 * 评测基准：裸模型 vs 分层提示流水线（同一底座模型，公平对照）
 * 用法：node eval/run.js            —— 全量 15 字试点
 * 指标：造字法准确率 / 部件命中率 / JSON 合法率 / 双语输出率 / 平均时延
 * 说明：流水线提示词与服务端 L1_SYSTEM 保持一致（修改服务端时需同步）
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const KEY = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "provider.json"), "utf8").replace(/^\uFEFF/, "")).qiniuKey;
const BASE = "https://api.qnaigc.com/v1/chat/completions";
const MODEL = "deepseek/deepseek-v4-flash";
const OPTS = { thinking: { type: "disabled" } };
const GOLD = JSON.parse(fs.readFileSync(path.join(ROOT, "eval", "gold.json"), "utf8")).items;

/* 与 server.js L1_SYSTEM 同源 */
const PIPE_SYSTEM = [
  "你是「字里乾坤」汉字文化解码引擎，融合古文字学、经典文献与跨文化传播知识。",
  "任务：对用户给出的单个汉字，输出严格 JSON（不要 markdown 代码块、不要任何解释文字）。",
  "JSON 字段与要求：" + JSON.stringify({
    char: "字符本身", pinyin: "拼音（带声调）", en: "英文释义（简明）",
    type: "造字法：象形/指事/会意/形声", typeEn: "造字法英文名",
    radical: "部首", strokes: "简体笔画数（数字）", hsk: "HSK等级1-5（数字，无法判断填3）",
    levels: [{ stage: "甲骨文|金文|小篆|隶书|楷书", meaning: "该阶段字形说明（20字内）", note: "演变要点（30字内）" }],
    comps: [{ c: "部件", desc: "部件在此字中的表意/表音作用（20字内）", color: "#2f5d78|#a63a2a|#3a6b35|#b08a3e 四选一" }],
    story: "文化解码：这个字背后的文明故事（150-220字，面向中外读者，准确、有画面感，引用典籍需注明出处）",
    storyEn: "story 的英文表达（80-120词，不逐字翻译，用地道英文重讲，服务跨文化传播）",
    quotes: [{ zh: "典籍原文", src: "出处" }],
    example: { zh: "现代常用例句", en: "例句英译" },
    contrast: { cn: "中国文化中的意象（40字内）", west: "西方/其他文化中最近似的意象与差异（40字内）", insight: "一句话点出差异背后的文明逻辑（40字内）" },
    teach: "给对外汉语教师的讲解建议（50字内）"
  }),
  "硬性规则：",
  "1) 字源解说以《说文解字》与甲骨文/金文学界主流结论为准；有争议时用「一说」标明，不得虚构典籍出处。",
  "2) levels 必须为五个阶段：甲骨文、金文、小篆、隶书、楷书；早期无字形的（如部分后起字），在对应 stage 的 note 写明「未见早于×的字形」。",
  "3) story 必须包含：构字理据 + 一个具体文化场景/典故 + 该字在现代生活中的延续。",
  "4) contrast 面向来华留学生视角，选其最可能有的文化对应物做对照（如 龙/dragon、家/hearth、竹/bamboo vs oak）。",
  "5) 所有中文简体；英文地道简洁，不用中式直译。",
  "6) 控制篇幅以加快响应：story 控制在 120-160 字，storyEn 60-90 词，quotes 最多 2 条，各项说明从简，直接输出 JSON。"
].join("\n");

const BARE_PROMPT = (c) => "请解释汉字「" + c + "」：它的造字法（象形/指事/会意/形声之一）、构成部件（列出）、字义来源与演变，300字以内。";

function stripFences(s) {
  s = String(s).trim();
  const m = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) s = m[1].trim();
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) s = s.slice(a, b + 1);
  return s;
}

async function call(messages, maxTok) {
  const t0 = Date.now();
  const r = await fetch(BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + KEY },
    body: JSON.stringify(Object.assign({ model: MODEL, messages, temperature: 0.2, max_tokens: maxTok }, OPTS)),
    signal: AbortSignal.timeout(70000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || "HTTP " + r.status), { status: r.status });
  return { content: (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "", ms: Date.now() - t0 };
}

const TYPES = ["象形", "指事", "会意", "形声"];
function judgeType(text, gold) {
  const hits = TYPES.filter((tp) => text.includes(tp));
  return hits.length === 1 && hits[0] === gold;
}
function judgeComps(text, comps) {
  if (!comps.length) return null;
  return comps.filter((c) => text.includes(c)).length / comps.length;
}

async function main() {
  const rows = [];
  for (const item of GOLD) {
    const row = { char: item.char, type: item.type };
    /* 裸模型 */
    try {
      const bare = await call([{ role: "user", content: BARE_PROMPT(item.char) }], 700);
      row.bare = { ms: bare.ms, type_ok: judgeType(bare.content, item.type), comp_rate: judgeComps(bare.content, item.comps), has_en: /[a-zA-Z]{4,}\s[a-zA-Z]{4,}/.test(bare.content) };
    } catch (e) { row.bare = { err: e.message.slice(0, 80) }; }
    /* 流水线 */
    try {
      const pipe = await call([{ role: "system", content: PIPE_SYSTEM }, { role: "user", content: "请解码汉字：「" + item.char + "」。" }], 1600);
      let d = null; try { d = JSON.parse(stripFences(pipe.content)); } catch (e) { }
      const txt = d ? (d.type + JSON.stringify(d.comps) + d.story + d.storyEn) : pipe.content;
      row.pipe = { ms: pipe.ms, json_ok: !!d, type_ok: d ? d.type === item.type : false, comp_rate: d ? judgeComps(JSON.stringify(d.comps) + (d.radical || ""), item.comps) : 0, has_en: !!(d && d.storyEn && d.storyEn.length > 40) };
    } catch (e) { row.pipe = { err: e.message.slice(0, 80) }; }
    rows.push(row);
    console.log(JSON.stringify(row));
    await new Promise((r) => setTimeout(r, 800));
  }
  const ok = (k, f) => rows.filter((r) => r[k] && !r[k].err);
  const avg = (list) => (list.reduce((a, b) => a + b, 0) / (list.length || 1));
  const summary = {};
  for (const k of ["bare", "pipe"]) {
    const s = ok(k);
    summary[k] = {
      n: s.length,
      type_acc: avg(s.map((r) => (r[k].type_ok ? 1 : 0))),
      comp_hit: avg(s.map((r) => (r[k].comp_rate == null ? (k === "pipe" ? (r[k].json_ok ? 1 : 0) : 0) : r[k].comp_rate))),
      json_ok: k === "pipe" ? avg(s.map((r) => (r[k].json_ok ? 1 : 0))) : null,
      bilingual: avg(s.map((r) => (r[k].has_en ? 1 : 0))),
      ms_avg: Math.round(avg(s.map((r) => r[k].ms || 0)))
    };
  }
  console.log("\n===== SUMMARY =====");
  console.log(JSON.stringify(summary, null, 1));
  fs.writeFileSync(path.join(__dirname, "results.json"), JSON.stringify({ model: MODEL, date: new Date().toISOString().slice(0, 10), summary, rows }, null, 1));
}
main().catch((e) => { console.error("FATAL", e); process.exit(1); });
