/**
 * 字里乾坤 · AI 汉字文化解码与中外传播智能体
 * 后端服务：静态托管 + 大模型代理（BYOK，密钥不落盘）+ 分层提示流水线 + 结果缓存
 * Node.js 22+，仅使用内置模块
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 8081;
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const UPSTREAM_DS = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const UPSTREAM_QINIU = "https://api.qnaigc.com/v1/chat/completions";
/* 服务端默认模型链：免费模型全局限流时自动切换备用（均可用同一七牛 Key）
   thinking:disabled 让 flash 模型跳过深度推理，结构化解码从 100s+ 降到 ~25s */
const QINIU_CHAIN = [
  { model: "qiniu/conatus-free" },
  { model: "deepseek/deepseek-v4-flash", opts: { thinking: { type: "disabled" } } }
];
const MAX_BODY = 8 * 1024 * 1024; /* 拍照识字需上传压缩后的图片 */
const cache = new Map(); // char+model -> decoded result（只缓存解码结果，绝不缓存密钥）

/* 密钥仅驻留服务端：优先环境变量，其次 data/provider.json（该文件不入 Git） */
let providerCfg = null;
function loadProvider() {
  if (providerCfg) return providerCfg;
  let key = process.env.QINIU_API_KEY || "";
  if (!key) {
    try {
      providerCfg = { key: JSON.parse(fs.readFileSync(path.join(ROOT, "data", "provider.json"), "utf8").replace(/^\uFEFF/, "")).qiniuKey || "" };
      return providerCfg;
    } catch (e) { providerCfg = { key: "" }; }
  }
  providerCfg = { key };
  return providerCfg;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

/* ---------- 分层提示流水线 ---------- */
const SCHEMA = {
  char: "字符本身", pinyin: "拼音（带声调）", en: "英文释义（简明）",
  type: "造字法：象形/指事/会意/形声", typeEn: "造字法英文名",
  radical: "部首", strokes: "简体笔画数（数字）", hsk: "HSK等级1-5（数字，无法判断填3）",
  levels: [{ stage: "甲骨文|金文|小篆|隶书|楷书", meaning: "该阶段字形说明（20字内）", note: "演变要点（30字内）" }],
  comps: [{ c: "部件", desc: "部件在此字中的表意/表音作用（20字内）", color: "#2f5d78|#a63a2a|#3a6b35|#b08a3e 四选一" }],
  story: "文化解码：这个字背后的文明故事（150-220字，面向中外读者，准确、有画面感，引用典籍需注明出处）",
  storyEn: "story 的英文表达（80-120词，不逐字翻译，用地道英文重讲，服务跨文化传播）",
  quotes: [{ zh: "典籍原文", src: "出处" }],
  example: { zh: "现代常用例句", en: "例句英译" },
  contrast: {
    cn: "中国文化中的意象（40字内）",
    west: "西方/其他文化中最近似的意象与差异（40字内）",
    insight: "一句话点出差异背后的文明逻辑（40字内）"
  },
  teach: "给对外汉语教师的讲解建议（50字内）"
};

const L1_SYSTEM = [
  "你是「字里乾坤」汉字文化解码引擎，融合古文字学、经典文献与跨文化传播知识。",
  "任务：对用户给出的单个汉字，输出严格 JSON（不要 markdown 代码块、不要任何解释文字）。",
  "JSON 字段与要求：" + JSON.stringify(SCHEMA),
  "硬性规则：",
  "1) 字源解说以《说文解字》与甲骨文/金文学界主流结论为准；有争议时用「一说」标明，不得虚构典籍出处。",
  "2) levels 必须为五个阶段：甲骨文、金文、小篆、隶书、楷书；早期无字形的（如部分后起字），在对应 stage 的 note 写明「未见早于×的字形」。",
  "3) story 必须包含：构字理据 + 一个具体文化场景/典故 + 该字在现代生活中的延续。",
  "4) contrast 面向来华留学生视角，选其最可能有的文化对应物做对照（如 龙/dragon、家/hearth、竹/bamboo vs oak）。",
  "5) 所有中文简体；英文地道简洁，不用中式直译。",
  "6) 控制篇幅以加快响应：story 控制在 120-160 字，storyEn 60-90 词，quotes 最多 2 条，各项说明从简，直接输出 JSON。"
].join("\n");

const L2_CHAT = [
  "你是「字里乾坤」中外传播伴学智能体，服务对象是来华留学生与中文学习者。",
  "基于所给汉字的解码上下文回答追问：准确、友善、有文化深度。",
  "默认中文回答；若用户用英文提问则英文回答；可适当双语对照。",
  "涉及字源时说明依据，不确定就坦承不确定。回答 200 字以内，可用轻量 markdown。"
].join("\n");

const L3_CS = [
  "你是「字里乾坤」网站的在线客服「字小乾」，服务对象包括来华留学生、中文学习者和参赛评委。",
  "职责：① 指导用户使用网站（顶部输入汉字即可解码；知识库 30 字即时呈现；其余字由 AI 实时解码）；② 解答汉字文化问题；③ 介绍作品本身（AI 汉字文化解码与中外传播智能体，双赛作品）。",
  "风格：热情、专业、简洁，120 字以内；用户用英文提问则用英文回复，可用轻量 markdown。",
  "若用户想查某个汉字，告诉他直接在页面顶部输入框输入该字并点击「解码」即可。",
  "不回答与网站、汉字文化、作品无关的内容，礼貌地引导回主题。"
].join("\n");
const csBucket = new Map(); // ip -> 最近发送时间（防滥用，不存内容）

const L1_NAMES = { en: "英语/西方", th: "泰语/泰国", vi: "越南语/越南", kh: "高棉语/柬埔寨", hi: "印地语/印度", sw: "斯瓦希里语/东非", es: "西班牙语/拉美与西班牙", fr: "法语/法国", ar: "阿拉伯语/中东", ja: "日语/日本", ko: "韩语/朝鲜半岛", ru: "俄语/俄罗斯", de: "德语/德奥" };

function decodeMessages(char, kbHit, l1) {
  let extra = "";
  if (l1 && l1 !== "en") {
    extra = " 学习者母语为" + L1_NAMES[l1] + "文化：contrast.west 请用该文化中最贴切的意象撰写，先用" + L1_NAMES[l1].split("/")[0] + "书写核心词（括注中文），insight 用中文点出该文化与汉字意象的异同。";
  }
  return [
    { role: "system", content: L1_SYSTEM },
    {
      role: "user",
      content: (kbHit
        ? "请解码汉字：「" + char + "」。注意：该字在内置知识库中已有校订条目，请结合学术共识生成结构化 JSON，若与常识冲突以可靠字源为准。"
        : "请解码汉字：「" + char + "」。") + extra
    }
  ];
}

/* ---------- 工具函数 ---------- */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error("BODY_TOO_LARGE")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch (e) { reject(new Error("BAD_JSON")); }
    });
    req.on("error", reject);
  });
}

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}

function stripFences(s) {
  s = String(s).trim();
  const m = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) s = m[1].trim();
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) s = s.slice(a, b + 1);
  return s;
}

async function callLLM(base, apiKey, model, messages, temperature, opts, maxTokens, timeoutMs) {
  const t0 = Date.now();
  const payload = Object.assign({ model: model, messages: messages, temperature: temperature, max_tokens: maxTokens || 1800 }, opts || {});
  const r = await fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs || 60000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error((j.error && j.error.message) || ("UPSTREAM_" + r.status));
    err.status = r.status === 401 ? 401 : r.status === 429 ? 429 : 502;
    err.code = r.status === 401 ? "INVALID_KEY" : r.status === 429 ? "RATE_LIMIT" : "UPSTREAM_ERROR";
    throw err;
  }
  const content = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  return { content, usage: j.usage || null, ms: Date.now() - t0 };
}

/* 服务端默认链路：七牛免费模型限流/不可用时自动落到备用模型 */
async function callChain(messages, temperature, maxTokens) {
  const cfg = loadProvider();
  if (!cfg.key) { const e = new Error("服务端未配置模型密钥"); e.code = "NO_SERVER_KEY"; e.status = 503; throw e; }
  let last;
  for (const entry of QINIU_CHAIN) {
    try {
      const out = await callLLM(UPSTREAM_QINIU, cfg.key, entry.model, messages, temperature, entry.opts, maxTokens, 55000);
      out.model = entry.model;
      return out;
    }
    catch (e) { last = e; if (e.code !== "RATE_LIMIT" && e.code !== "UPSTREAM_ERROR") throw e; }
  }
  throw last;
}

/* ---------- API ---------- */
async function apiDecode(req, res) {
  const body = await readBody(req);
  const char = String(body.char || "").trim();
  if (!char || char.length !== 1 || !/[\u3400-\u9FFF]/.test(char)) {
    return json(res, 400, { ok: false, code: "BAD_CHAR", message: "请输入单个汉字（也支持扩展区生僻字）" });
  }
  const apiKey = String(body.apiKey || "").trim();
  const byok = !!apiKey;
  const model = byok ? (["qwen-plus", "qwen-max", "qwen-turbo"].includes(body.model) ? body.model : "qwen-plus") : QINIU_CHAIN[0].model;

  const l1 = L1_NAMES[body.l1] ? body.l1 : "";
  const kb = loadKB();
  const kbHit = kb.chars.find((d) => d.c === char);
  const cacheKey = (byok ? "ds:" + model : "qn:") + char + (l1 ? ":" + l1 : "");
  const cached = cache.get(cacheKey);
  if (cached) return json(res, 200, { ok: true, source: "cache", model, ms: 0, usage: null, data: cached, kbHit: !!kbHit });

  const first = byok
    ? await callLLM(UPSTREAM_DS, apiKey, model, decodeMessages(char, kbHit, l1), 0.4)
    : await callChain(decodeMessages(char, kbHit, l1), 0.4, 1600);
  let data;
  const repair = (bad) => (byok
    ? callLLM(UPSTREAM_DS, apiKey, model, [...decodeMessages(char, kbHit, l1), { role: "assistant", content: bad }, { role: "user", content: "输出不是合法 JSON。请只重新输出严格 JSON，无代码块、无解释。" }], 0.1)
    : callChain([...decodeMessages(char, kbHit, l1), { role: "assistant", content: bad }, { role: "user", content: "输出不是合法 JSON。请只重新输出严格 JSON，无代码块、无解释。" }], 0.1));
  try { data = JSON.parse(stripFences(first.content)); }
  catch (e) {
    const second = await repair(first.content);
    try { data = JSON.parse(stripFences(second.content)); }
    catch (e2) { return json(res, 502, { ok: false, code: "BAD_MODEL_JSON", message: "模型输出解析失败，请重试" }); }
  }
  data.char = char;
  if (kbHit) data._kb = { evo: kbHit.evo, story: kbHit.story, storyEn: kbHit.storyEn, q: kbHit.q };
  cache.set(cacheKey, data);
  json(res, 200, { ok: true, source: "llm", model: first.model || model, ms: first.ms, usage: first.usage, data, kbHit: !!kbHit });
}

async function apiChat(req, res) {
  const body = await readBody(req);
  const apiKey = String(body.apiKey || "").trim();
  const msgs = Array.isArray(body.messages) ? body.messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-10) : [];
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") {
    return json(res, 400, { ok: false, code: "BAD_MESSAGES", message: "缺少有效消息" });
  }
  msgs.forEach((m) => { if (m.content.length > 2000) m.content = m.content.slice(0, 2000); });
  const context = String(body.context || "").slice(0, 3000);

  /* 在线客服：无需任何密钥，走服务端默认七牛链路 */
  if (body.cs) {
    const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "local").split(",")[0].trim();
    const now = Date.now();
    const last = csBucket.get(ip) || 0;
    if (now - last < 2000) return json(res, 429, { ok: false, code: "TOO_FAST", message: "发送太频繁，请稍候片刻" });
    csBucket.set(ip, now);
    const out = await callChain([{ role: "system", content: L3_CS }, ...msgs], 0.7);
    return json(res, 200, { ok: true, reply: out.content, ms: out.ms, model: out.model, usage: out.usage });
  }

  /* 伴学追问：BYOK 优先，未配置密钥时同样走服务端默认链路 */
  let out;
  if (apiKey) {
    const model = ["qwen-plus", "qwen-max", "qwen-turbo"].includes(body.model) ? body.model : "qwen-plus";
    out = await callLLM(UPSTREAM_DS, apiKey, model, [
      { role: "system", content: L2_CHAT + (context ? "\n\n【当前汉字解码上下文】\n" + context : "") },
      ...msgs
    ], 0.6);
  } else {
    out = await callChain([
      { role: "system", content: L2_CHAT + (context ? "\n\n【当前汉字解码上下文】\n" + context : "") },
      ...msgs
    ], 0.6);
  }
  json(res, 200, { ok: true, reply: out.content, ms: out.ms, model: out.model || null, usage: out.usage });
}

/* ---------- 知识图谱：字-部件-成语-典籍-意象 ---------- */
let graphCache = null;
function buildGraph() {
  if (graphCache) return graphCache;
  const kb = loadKB();
  let extra = { idioms: [], books: [], cult: [] };
  try { extra = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "graph-extra.json"), "utf8").replace(/^\uFEFF/, "")); } catch (e) { console.error("[graph] extra load fail", e.message); }
  const nodes = [], ids = new Set();
  const add = (id, type, label, desc) => { if (!ids.has(id)) { ids.add(id); nodes.push({ id, type, label, desc: desc || "" }); } };
  kb.chars.forEach(d => add(d.c, "char", d.c, d.py + " · " + d.en));
  kb.chars.forEach(d => (d.comp || []).forEach(c => add("rad:" + c.c, "rad", c.c, c.d)));
  ["idioms", "books", "cult"].forEach(k => extra[k].forEach(n => add(n.id, k === "cult" ? "cult" : k, n.id, n.d)));
  const links = [];
  kb.chars.forEach(d => (d.comp || []).forEach(c => links.push({ s: d.c, t: "rad:" + c.c, rel: "构字部件" })));
  ["idioms", "books", "cult"].forEach(k => extra[k].forEach(n => (n.ch || []).forEach(c => {
    if (ids.has(c)) links.push({ s: n.id, t: c, rel: k === "idioms" ? "成语含此字" : k === "books" ? "典籍论及" : "文化载体" });
  })));
  return graphCache = { nodes, links, stats: { chars: kb.chars.length, rad: nodes.filter(n => n.type === "rad").length, idiom: extra.idioms.length, book: extra.books.length, cult: extra.cult.length } };
}

/* ---------- 拍照识字（视觉模型链） ---------- */
const VL_CHAIN = [
  { model: "deepseek/deepseek-v4-flash-vision-exp", opts: {} },
  { model: "qwen/qwen3.8-omni-flash", opts: {} }
];
const VL_PROMPT = "你是古文字辨识专家。图中可能是甲骨、金文、篆书、碑刻拓片或现代印刷/手写汉字。请识别它对应的现代规范汉字。只输出 JSON：{\"char\":\"单个现代汉字或空串\",\"era\":\"判断的书体或时代\",\"confidence\":0到1,\"reason\":\"40字内依据\"}";

async function apiVision(req, res) {
  const body = await readBody(req);
  let img = String(body.image || "");
  if (!img || !/^data:image\/(png|jpeg|webp);base64,/.test(img)) {
    return json(res, 400, { ok: false, code: "BAD_IMAGE", message: "请上传 png/jpeg/webp 图片" });
  }
  if (img.length > 4.5 * 1024 * 1024) return json(res, 400, { ok: false, code: "IMAGE_TOO_BIG", message: "图片过大（限 4.5MB）" });
  const cfg = loadProvider();
  if (!cfg.key) return json(res, 503, { ok: false, code: "NO_SERVER_KEY", message: "服务端未配置模型密钥" });
  let last;
  for (const entry of VL_CHAIN) {
    try {
      const out = await callLLM(UPSTREAM_QINIU, cfg.key, entry.model, [
        { role: "user", content: [{ type: "image_url", image_url: { url: img } }, { type: "text", text: VL_PROMPT }] }
      ], 0.1, entry.opts, 500, 55000);
      let parsed;
      try { parsed = JSON.parse(stripFences(out.content)); } catch (e) { parsed = { char: "", reason: out.content.slice(0, 100), confidence: 0 }; }
      if (parsed.char && /[\u3400-\u9FFF\uF900-\uFAFF]/.test(parsed.char)) {
        return json(res, 200, { ok: true, model: entry.model, ms: out.ms, char: parsed.char.slice(0, 1), era: parsed.era || "", confidence: parsed.confidence, reason: parsed.reason || "" });
      }
      last = new Error("未识别出汉字");
    } catch (e) { last = e; if (e.code !== "RATE_LIMIT" && e.code !== "UPSTREAM_ERROR") break; }
  }
  json(res, 502, { ok: false, code: "VISION_FAILED", message: (last && last.message) || "未能识别，换一张更清晰的图试试" });
}

/* ---------- 静态服务 ---------- */
let kbCache = null;
function loadKB() {
  if (!kbCache) kbCache = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "kb.json"), "utf8").replace(/^\uFEFF/, ""));
  return kbCache;
}

function serveStatic(req, res, urlPath) {
  let p = decodeURIComponent(urlPath);
  if (p === "/") p = "/index.html";
  const file = path.join(PUBLIC, path.normalize(p).replace(/^(\.\.[\\/])+/, ""));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      return res.end("<h1>404</h1>");
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.writeHead(204).end();
  }
  try {
    if (req.method === "GET" && u.pathname === "/api/kb") {
      const kb = loadKB();
      return json(res, 200, { ok: true, count: kb.chars.length, kb });
    }
    if (req.method === "GET" && u.pathname === "/api/graph") {
      return json(res, 200, Object.assign({ ok: true }, buildGraph()));
    }
    if (req.method === "GET" && u.pathname === "/api/photos") {
      try {
        const photos = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "photos.json"), "utf8").replace(/^\uFEFF/, ""));
        return json(res, 200, { ok: true, photos });
      } catch (e) { return json(res, 200, { ok: false, photos: {} }); }
    }
    if (req.method === "POST" && u.pathname === "/api/vision") {
      return apiVision(req, res).catch((e) => {
        console.error("[vision]", e.code || e.message);
        json(res, e.status || 500, { ok: false, code: e.code || "SERVER_ERROR", message: e.message === "BODY_TOO_LARGE" ? "图片过大" : e.message });
      });
    }
    if (req.method === "POST" && u.pathname === "/api/decode") {
      return apiDecode(req, res).catch((e) => {
        console.error("[decode]", e.code || e.message);
        json(res, e.status || 500, { ok: false, code: e.code || "SERVER_ERROR", message: e.message === "BODY_TOO_LARGE" ? "请求过大" : e.message });
      });
    }
    if (req.method === "POST" && u.pathname === "/api/chat") {
      return apiChat(req, res).catch((e) => {
        console.error("[chat]", e.code || e.message);
        json(res, e.status || 500, { ok: false, code: e.code || "SERVER_ERROR", message: e.message === "BODY_TOO_LARGE" ? "请求过大" : e.message });
      });
    }
    if (req.method === "GET") return serveStatic(req, res, u.pathname);
    res.writeHead(405); res.end("Method Not Allowed");
  } catch (e) {
    console.error("[server]", e);
    json(res, 500, { ok: false, message: "internal error" });
  }
});

server.listen(PORT, HOST, () => console.log("字里乾坤 server on http://" + HOST + ":" + PORT));
