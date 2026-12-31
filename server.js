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
const UPSTREAM = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const MAX_BODY = 64 * 1024;
const cache = new Map(); // char+model -> decoded result（只缓存解码结果，绝不缓存密钥）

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
  "5) 所有中文简体；英文地道简洁，不用中式直译。"
].join("\n");

const L2_CHAT = [
  "你是「字里乾坤」中外传播伴学智能体，服务对象是来华留学生与中文学习者。",
  "基于所给汉字的解码上下文回答追问：准确、友善、有文化深度。",
  "默认中文回答；若用户用英文提问则英文回答；可适当双语对照。",
  "涉及字源时说明依据，不确定就坦承不确定。回答 200 字以内，可用轻量 markdown。"
].join("\n");

function decodeMessages(char, kbHit) {
  return [
    { role: "system", content: L1_SYSTEM },
    {
      role: "user",
      content: kbHit
        ? "请解码汉字：「" + char + "」。注意：该字在内置知识库中已有校订条目，请结合学术共识生成结构化 JSON，若与常识冲突以可靠字源为准。"
        : "请解码汉字：「" + char + "」。"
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

async function callLLM(apiKey, model, messages, temperature) {
  const t0 = Date.now();
  const r = await fetch(UPSTREAM, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey },
    body: JSON.stringify({ model: model, messages: messages, temperature: temperature, max_tokens: 4000 }),
    signal: AbortSignal.timeout(90000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error((j.error && j.error.message) || ("UPSTREAM_" + r.status));
    err.status = r.status === 401 ? 401 : 502;
    err.code = r.status === 401 ? "INVALID_KEY" : "UPSTREAM_ERROR";
    throw err;
  }
  const content = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  return { content, usage: j.usage || null, ms: Date.now() - t0 };
}

/* ---------- API ---------- */
async function apiDecode(req, res) {
  const body = await readBody(req);
  const char = String(body.char || "").trim();
  if (!char || char.length !== 1 || !/[\u3400-\u9FFF]/.test(char)) {
    return json(res, 400, { ok: false, code: "BAD_CHAR", message: "请输入单个汉字（也支持扩展区生僻字）" });
  }
  const apiKey = String(body.apiKey || "").trim();
  if (!apiKey) return json(res, 400, { ok: false, code: "NO_KEY", message: "请在设置中填入模型 API Key" });
  const model = ["qwen-plus", "qwen-max", "qwen-turbo"].includes(body.model) ? body.model : "qwen-plus";

  const kb = loadKB();
  const kbHit = kb.chars.find((d) => d.c === char);
  const cacheKey = model + ":" + char;
  const cached = cache.get(cacheKey);
  if (cached) return json(res, 200, { ok: true, source: "cache", model, ms: 0, usage: null, data: cached, kbHit: !!kbHit });

  const first = await callLLM(apiKey, model, decodeMessages(char, kbHit), 0.4);
  let data;
  try { data = JSON.parse(stripFences(first.content)); }
  catch (e) {
    const second = await callLLM(apiKey, model, [
      ...decodeMessages(char, kbHit),
      { role: "assistant", content: first.content },
      { role: "user", content: "输出不是合法 JSON。请只重新输出严格 JSON，无代码块、无解释。" }
    ], 0.1);
    try { data = JSON.parse(stripFences(second.content)); }
    catch (e2) { return json(res, 502, { ok: false, code: "BAD_MODEL_JSON", message: "模型输出解析失败，请重试" }); }
  }
  data.char = char;
  if (kbHit) data._kb = { evo: kbHit.evo, story: kbHit.story, storyEn: kbHit.storyEn, q: kbHit.q };
  cache.set(cacheKey, data);
  json(res, 200, { ok: true, source: "llm", model, ms: first.ms, usage: first.usage, data, kbHit: !!kbHit });
}

async function apiChat(req, res) {
  const body = await readBody(req);
  const apiKey = String(body.apiKey || "").trim();
  if (!apiKey) return json(res, 400, { ok: false, code: "NO_KEY", message: "请在设置中填入模型 API Key" });
  const model = ["qwen-plus", "qwen-max", "qwen-turbo"].includes(body.model) ? body.model : "qwen-plus";
  const msgs = Array.isArray(body.messages) ? body.messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-10) : [];
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") {
    return json(res, 400, { ok: false, code: "BAD_MESSAGES", message: "缺少有效消息" });
  }
  const context = String(body.context || "").slice(0, 3000);
  const out = await callLLM(apiKey, model, [
    { role: "system", content: L2_CHAT + (context ? "\n\n【当前汉字解码上下文】\n" + context : "") },
    ...msgs
  ], 0.6);
  json(res, 200, { ok: true, reply: out.content, ms: out.ms, usage: out.usage });
}

/* ---------- 静态服务 ---------- */
let kbCache = null;
function loadKB() {
  if (!kbCache) kbCache = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "kb.json"), "utf8"));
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
