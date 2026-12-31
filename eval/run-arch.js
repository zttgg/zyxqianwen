/* 评测扩展：营造卷 12 字自动建金标准并复跑双轨，结果合并进 results.json */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const KEY = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "provider.json"), "utf8").replace(/^\uFEFF/, "")).qiniuKey;
const BASE = "https://api.qnaigc.com/v1/chat/completions";
const MODEL = "deepseek/deepseek-v4-flash";
const OPTS = { thinking: { type: "disabled" } };
const kb = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "kb.json"), "utf8"));
const arch = kb.chars.filter((d) => d.vol === "arch");
const GOLD = arch.map((d) => ({
  char: d.c, type: d.type,
  comps: (d.comp || []).map((c) => c.c).filter((x) => /^[\u4e00-\u9fff]{1,2}$/.test(x)).slice(0, 3)
}));

/* 与 run.js 同源的流水线提示词 */
const PIPE_SYSTEM = [
  "你是「字筑乾坤」汉字文化解码引擎，融合古文字学、经典文献、中国古代建筑营造与跨文化传播知识。",
  "任务：对用户给出的单个汉字，输出严格 JSON（不要 markdown 代码块、不要任何解释文字）。",
  "JSON 字段与要求：" + JSON.stringify({
    char: "字符本身", pinyin: "拼音（带声调）", en: "英文释义（简明）",
    type: "造字法：象形/指事/会意/形声", typeEn: "造字法英文名",
    radical: "部首", strokes: "简体笔画数（数字）", hsk: "HSK等级1-5（数字，无法判断填3）",
    levels: [{ stage: "甲骨文|金文|小篆|隶书|楷书", meaning: "该阶段字形说明（20字内）", note: "演变要点（30字内）" }],
    comps: [{ c: "部件", desc: "部件在此字中的表意/表音作用（20字内）", color: "四选一" }],
    story: "文化解码：字背后的文明故事，建筑相关字须关联营造智慧（120-160字，准确，注明典籍）",
    storyEn: "story 的地道英文重讲（60-90词）",
    quotes: [{ zh: "典籍原文", src: "出处" }],
    example: { zh: "现代常用例句", en: "例句英译" },
    contrast: { cn: "中国文化意象（40字内）", west: "海外最近似意象与差异（40字内）", insight: "差异背后的文明逻辑（40字内）" },
    teach: "给对外汉语教师的讲解建议（50字内）"
  }),
  "硬性规则：1) 字源以《说文解字》与学界主流为准，争议用「一说」；2) 造字法四选一必须唯一且审慎（象形=描画实物，指事=抽象符号，会意=部件意义合成，形声=一声一形）；3) levels 五阶段，无早字形须注明；4) 控制篇幅，直接输出 JSON。"
].join("\n");
const BARE_PROMPT = (c) => "请解释汉字「" + c + "」：它的造字法（象形/指事/会意/形声之一）、构成部件（列出）、字义来源与演变，300字以内。";

function stripFences(s) { s = String(s).trim(); const m = s.match(/```(?:json)?\s*([\s\S]*?)```/); if (m) s = m[1].trim(); const a = s.indexOf("{"), b = s.lastIndexOf("}"); if (a >= 0 && b > a) s = s.slice(a, b + 1); return s; }
async function call(messages, maxTok) {
  const t0 = Date.now();
  const r = await fetch(BASE, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + KEY },
    body: JSON.stringify(Object.assign({ model: MODEL, messages, temperature: 0.2, max_tokens: maxTok }, OPTS)),
    signal: AbortSignal.timeout(70000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || "HTTP " + r.status), { status: r.status });
  return { content: (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "", ms: Date.now() - t0 };
}
const TYPES = ["象形", "指事", "会意", "形声"];
const judgeType = (t, g) => { const h = TYPES.filter((x) => t.includes(x)); return h.length === 1 && h[0] === g; };

const only = process.argv.slice(2);
(async () => {
  const rows = [];
  for (const item of (only.length ? GOLD.filter((x) => only.includes(x.char)) : GOLD)) {
    const row = { char: item.char, type: item.type };
    try { const b = await call([{ role: "user", content: BARE_PROMPT(item.char) }], 700);
      row.bare = { ms: b.ms, type_ok: judgeType(b.content, item.type), comp_rate: item.comps.length ? item.comps.filter((c) => b.content.includes(c)).length / item.comps.length : null, has_en: false };
    } catch (e) { row.bare = { err: e.message.slice(0, 60) }; }
    try { const p = await call([{ role: "system", content: PIPE_SYSTEM }, { role: "user", content: "请解码汉字：「" + item.char + "」。" }], 1600);
      let d = null; try { d = JSON.parse(stripFences(p.content)); } catch (e) { }
      row.pipe = { ms: p.ms, json_ok: !!d, type_ok: d ? d.type === item.type : false, comp_rate: d ? (item.comps.length ? item.comps.filter((c) => JSON.stringify(d.comps).includes(c) || (d.radical || "").includes(c)).length / item.comps.length : null) : 0, has_en: !!(d && d.storyEn && d.storyEn.length > 40) };
    } catch (e) { row.pipe = { err: e.message.slice(0, 60) }; }
    rows.push(row);
    console.log(JSON.stringify(row));
    await new Promise((r) => setTimeout(r, 500));
  }
  /* 合并 results.json */
  const RF = path.join(__dirname, "results.json");
  const old = fs.existsSync(RF) ? JSON.parse(fs.readFileSync(RF, "utf8")) : { rows: [] };
  const merged = old.rows.slice();
  rows.forEach((n) => {
    const i = merged.findIndex((o) => o.char === n.char);
    if (i < 0) { merged.push(n); return; }
    ["bare", "pipe"].forEach((arm) => { if (n[arm] && !n[arm].err) merged[i][arm] = n[arm]; });
  });
  const stat = (k) => { const s = merged.filter((r) => r[k] && !r[k].err); const avg = (f) => s.reduce((a, r) => a + f(r[k]), 0) / (s.length || 1);
    return { n: s.length, type_acc: avg((x) => (x.type_ok ? 1 : 0)), comp_hit: avg((x) => (x.comp_rate == null ? (x.json_ok ? 1 : 0) : x.comp_rate)), json_ok: k === "pipe" ? avg((x) => (x.json_ok ? 1 : 0)) : null, bilingual: avg((x) => (x.has_en ? 1 : 0)), ms_avg: Math.round(avg((x) => x.ms || 0)) }; };
  const summary = { bare: stat("bare"), pipe: stat("pipe") };
  fs.writeFileSync(RF, JSON.stringify({ model: MODEL, date: new Date().toISOString().slice(0, 10), n: merged.length, summary, rows: merged }, null, 1));
  console.log("\n===== MERGED SUMMARY (" + merged.length + " chars) =====");
  console.log(JSON.stringify(summary, null, 1));
})().catch((e) => { console.error("FATAL", e); process.exit(1); });
