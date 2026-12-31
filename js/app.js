/* 字里乾坤 v2 · 前端应用 */
(function () {
"use strict";

var KB = { chars: [], svg: {}, img: {}, volName: {}, volNameEn: {} };
var cur = null;          // 当前视图模型
var lang = "zh";
var chatHist = [];
var evoTimer = null;

var $ = function (s) { return document.querySelector(s); };
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
  });
}
function toast(msg, ms) {
  var t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add("hidden"); }, ms || 3200);
}

/* ================= i18n ================= */
var I18N = {
  zh: {
    "nav-work": "解码工作台", "nav-lib": "汉字库", "nav-quiz": "文化测验", "nav-about": "关于作品", "nav-key": "模型密钥",
    "hero-kicker": "一个字 · 一栋中国", "hero-h2": "把汉字里的<br>建筑基因讲给世界",
    "hero-sub": "从「栋」「梁」「檐」「户」出发，AI 解码字形演变与营造智慧——汉字如何造出屋宇，也如何丈量宇宙。为来华留学生与中外文化传播而建。",
    "hero-go": "解码", "stat1": "校订知识库", "stat2": "字形演变阶段", "stat3": "语言同步输出", "stat4": "任意汉字扩展",
    "wk-kicker": "DECODER", "wk-title": "解码工作台", "wk-sub": "知识库字符即时呈现 · 其余字符由大模型实时解码",
    "wk-empty": "在上方输入任意汉字，开始一次跨文化传播的解码之旅",
    "lib-kicker": "LIBRARY", "lib-title": "主题字簇 · 汉字库", "lib-sub": "按「自然 · 器物 · 伦理 · 营造 · 传播」五卷组织的校订知识库",
    "qz-kicker": "QUIZ", "qz-title": "汉字文化小测", "qz-sub": "题目全部来自字源典故——适合课堂与文化交流活动",
    "ab-kicker": "ABOUT", "ab-title": "关于作品",
    "ab-h1": "它解决什么问题", "ab-p1": "中国建筑的密码藏在汉字里，却没人把它讲出来：留学生会写「家」，看不懂屋顶为何叫「宇」；路过故宫，认不出「栋」「梁」「檐」正在他头顶工作。「认字」与「懂营造」的双重鸿沟，是文化国际传播最具体的痛点。",
    "ab-h2": "四层作品架构", "ab-p2": "① 校订知识库：42 字五卷（自然/器物/伦理/营造/传播），营造卷 12 字专讲建筑基因；② 知识图谱：字-部件-成语-典籍-营造技艺 300+ 关系（《营造法式》《考工记》、榫卯斗拱入图）；③ 解码流水线：分层提示驱动大模型九段结构化输出，含评测基准实证；④ 传播层：中外对照卡、拍照识字、双语伴学与素材导出。",
    "ab-h3": "为什么是「字×建筑」", "ab-p3": "汉字与建筑同构：都在「基」上立柱架梁，都在一个空间里安顿伦理与生活。「宇」从屋檐长成宇宙，「栋」从正梁长成人才——这条隐喻链中国独有。建筑又是官方文化系列的钦定主题：小切口、硬实证，可升华到人类栖居的共同问题。",
    "ab-h4": "参赛定位与适应性", "ab-p4": "系统平台 + 可换内容层是抗风险设计：汉学赛道逐年限定主题（第五系列古代物理、第六系列古代建筑），图谱与流水线可在数周内换装新内容包。当前以「字×建筑」应战，同时对话传智杯——一份作品、两赛通用。",
    "foot": "字筑乾坤 · 中外学生团队创作 · 字源参考《说文解字》《营造法式》及学界主流研究",
    "md-title": "模型接入设置", "md-note": "作品使用阿里云百炼（通义千问）兼容接口。密钥仅保存在你自己的浏览器 localStorage，解码请求经服务端代理转发、不落盘不缓存。",
    "md-model": "模型", "md-save": "保存", "md-clear": "清除", "md-get": "还没有 Key？去阿里云百炼免费获取 →",
    "tab-evo": "字形演变", "tab-comp": "构字理据", "tab-story": "文化解码", "tab-cc": "中外对照", "tab-chat": "AI 追问", "tab-quiz": "一字一测", "tab-graph": "关系图谱",
    "nav-net": "🕸 文明网络", "net-stat": "节点", "vl-ing": "AI 识字中…", "vl-fail": "未识别出汉字",
    "nav-ming": "甲骨名签", "nav-game": "营造工匠", "nav-photo": "营造实拍", "nav-mem": "消消乐",
    "mem-kicker": "MEMORY", "mem-title": "甲骨消消乐", "mem-sub": "翻开卡片，把甲骨真图和它的现代字配成对 · 6 对 12 张，步数越少越懂汉字", "mem-new": "重新开局",
    "cc-lang": "学习者母语", "cc-regen": "用此母语重做对照",
    "ph-kicker": "FIELD PHOTOS", "ph-title": "字·营造实拍", "ph-sub": "每一个字背后都站着一个真实的营造物 · 实拍图源 Wikimedia Commons（自由版权，署名见卡片）",
    "ming-kicker": "NAME SEAL", "ming-title": "甲骨文名签", "ming-sub": "输入你的名字（中文逐字生成），看看三千年前的你长什么样 · 一键导出分享", "ming-go": "生成名签", "ming-save": "保存名签卡 (PNG)",
    "gm-kicker": "GAME", "gm-title": "营造小工匠 · 部件拼字", "gm-sub": "汉字像房子一样是「搭」出来的：把散落的部件拖进梁架，拼回这个字",
    "src-kb": "知识库校订", "src-llm": "大模型解码", "src-cache": "缓存命中", "src-hybrid": "知识库＋AI增强",
    "btn-export": "生成传播卡片(PNG)", "btn-enhance": "AI 增强此字", "btn-replay": "重播演变动画",
    "nokey": "该字符不在知识库中，需要先在右上角「模型密钥」中填入 API Key 才能实时解码。",
    "cc-cn": "中国的意象", "cc-west": "海外的联想", "play": "播放",
    "qz-next": "下一题 →", "qz-retry": "重新开始", "qz-score": "得分"
  },
  en: {
    "nav-work": "Decoder", "nav-lib": "Library", "nav-quiz": "Quiz", "nav-about": "About", "nav-key": "API Key",
    "hero-kicker": "ONE GLYPH · ONE HOUSE OF CHINA", "hero-h2": "The Architectural DNA Inside Hanzi",
    "hero-sub": "From 栋 ridgepole to 户 door: AI decodes how Chinese characters encodes ancient building wisdom — and how one roof measured the universe.",
    "hero-go": "Decode", "stat1": "Curated entries", "stat2": "Evolution stages", "stat3": "Languages at once", "stat4": "Any Hanzi",
    "wk-kicker": "DECODER", "wk-title": "Decoding Studio", "wk-sub": "Curated characters instantly · all others decoded live by LLM",
    "wk-empty": "Type a character above to begin a cross-cultural journey",
    "lib-kicker": "LIBRARY", "lib-title": "Themed Character Library", "lib-sub": "Curated knowledge in five volumes: Nature · Artifacts · Virtues · Craft · Legacy",
    "qz-kicker": "QUIZ", "qz-title": "Hanzi Culture Quiz", "qz-sub": "Every question comes from real character etymology",
    "ab-kicker": "ABOUT", "ab-title": "About This Project",
    "ab-h1": "The Problem", "ab-p1": "China's building wisdom is encoded in its characters — but nobody says so: students can write 家 yet don't know a roof is called 宇; they walk past the Forbidden City without seeing 栋·梁·檐 working overhead. The double gap between 'reading Hanzi' and 'reading Chinese space' is the pain point.",
    "ab-h2": "Four-layer Architecture", "ab-p2": "1) Curated KB of 42 characters in five volumes, including a dedicated 'Craft' volume of 12 architectural glyphs. 2) Knowledge graph linking characters, components, idioms, classics (Yingzao Fashi) and crafts (mortise-tenon, dougong). 3) Decoding pipeline with an open evaluation benchmark. 4) Outreach: contrast cards, photo-to-character vision, bilingual tutoring.",
    "ab-h3": "Why Hanzi × Architecture", "ab-p3": "Character and house share one structure: both stand on a 基, raise beams, shelter life. 宇 grew from eave to universe; 栋 grew from ridgepole to 'pillar of the nation'. Small cut, hard evidence, universal theme — how humans dwell.",
    "ab-h4": "Positioning & Adaptability", "ab-p4": "Platform + swappable content layer: the Sinology track sets a yearly theme (2026: ancient architecture). Our graph and pipeline can be re-skinned within weeks for the next theme — currently built to fight with Hanzi × Architecture, valid for two contests at once.",
    "foot": "ZiZhu QianKun · by a Chinese-international student team · referencing Shuowen Jiezi, Yingzao Fashi and mainstream scholarship",
    "md-title": "Model Access", "md-note": "Uses the Alibaba Cloud Bailian (Qwen) compatible API. Your key stays in this browser's localStorage; decode requests are proxied server-side, never stored or cached.",
    "md-model": "Model", "md-save": "Save", "md-clear": "Clear", "md-get": "No key yet? Get one free on Alibaba Cloud Bailian →",
    "tab-evo": "Evolution", "tab-comp": "Structure", "tab-story": "Story", "tab-cc": "Contrast", "tab-chat": "Ask AI", "tab-quiz": "Quiz", "tab-graph": "Graph",
    "nav-net": "🕸 Web", "net-stat": "nodes", "vl-ing": "Recognizing…", "vl-fail": "Not recognized",
    "nav-ming": "Name Seal", "nav-game": "Builder", "nav-photo": "Photos", "nav-mem": "Match",
    "mem-kicker": "MEMORY", "mem-title": "Oracle Bone Match", "mem-sub": "Flip cards to pair real oracle-bone glyphs with modern characters · 6 pairs, fewer moves = better", "mem-new": "New round",
    "cc-lang": "Learner L1", "cc-regen": "Redo contrast in this language",
    "ph-kicker": "FIELD PHOTOS", "ph-title": "Hanzi & Heritage in Real Photos", "ph-sub": "Every glyph stands in front of a real monument · via Wikimedia Commons (free license, credits on cards)",
    "ming-kicker": "NAME SEAL", "ming-title": "Oracle Bone Name Seal", "ming-sub": "Type your Chinese name — see yourself 3,000 years ago. Export as PNG.", "ming-go": "Generate", "ming-save": "Save Card (PNG)",
    "gm-kicker": "GAME", "gm-title": "Little Builder · Assemble the Character", "gm-sub": "Characters are houses: drag parts into the frame and rebuild the glyph",
    "src-kb": "Curated KB", "src-llm": "LLM decoded", "src-cache": "Cached", "src-hybrid": "KB + AI enhanced",
    "btn-export": "Export Card (PNG)", "btn-enhance": "AI-enhance this char", "btn-replay": "Replay animation",
    "nokey": "This character is not in the curated KB. Add an API Key (top-right) for live decoding.",
    "cc-cn": "Chinese imagery", "cc-west": "Overseas association", "play": "Play",
    "qz-next": "Next →", "qz-retry": "Restart", "qz-score": "Score"
  }
};
function t(k) { return (I18N[lang] && I18N[lang][k]) || I18N.zh[k] || k; }
function applyLang() {
  document.querySelectorAll("[data-i]").forEach(function (el) {
    var k = el.getAttribute("data-i");
    if (I18N[lang][k]) el.innerHTML = I18N[lang][k];
  });
  renderVols(); renderGrid();
  if (cur) renderTabs();
}

/* ================= 视图模型 ================= */
function kbToVM(d) {
  return {
    char: d.c, pinyin: d.py, en: d.en, type: d.type, typeEn: d.typeEn, hsk: d.hsk, vol: d.vol,
    levels: (d.evo || []).map(function (e) { return { stage: e.s, meaning: e.d, note: "", svg: e.svg || null, big: e.big }; }),
    comps: (d.comp || []).map(function (c) { return { c: c.c, desc: c.d, color: c.col }; }),
    story: d.story, storyEn: d.storyEn,
    quotes: [], example: { zh: d.ex, en: d.exEn },
    contrast: null, teach: "", quiz: d.q, src: "kb"
  };
}
function llmToVM(j, kbHit) {
  var vm = {
    char: j.char, pinyin: j.pinyin, en: j.en, type: j.type, typeEn: j.typeEn, hsk: j.hsk,
    radical: j.radical, strokes: j.strokes, vol: (kbHit && kbHit.vol) || "spread",
    levels: Array.isArray(j.levels) ? j.levels : [],
    comps: Array.isArray(j.comps) ? j.comps : [],
    story: j.story, storyEn: j.storyEn,
    quotes: Array.isArray(j.quotes) ? j.quotes : [],
    example: j.example || {},
    contrast: j.contrast || null, teach: j.teach || "",
    quiz: (kbHit && kbHit.q) || null, src: "llm"
  };
  if (kbHit && j._kb) { vm.story = j._kb.story || vm.story; vm.storyEn = j._kb.storyEn || vm.storyEn; vm.levels = kbToVM(kbHit).levels; vm.src = "hybrid"; }
  return vm;
}
function kbEntry(c) { return KB.chars.find(function (d) { return d.c === c; }); }

/* ================= 解码主流程 ================= */
function getKey() { return (localStorage.getItem("zlqk_key") || "").trim(); }
function getModel() { return localStorage.getItem("zlqk_model") || "qwen-plus"; }
function refreshKeyBtn() {
  var b = $("#keyBtn");
  if (getKey()) { b.classList.add("on"); b.innerHTML = "✓ " + t("nav-key"); }
  else { b.classList.remove("on"); b.innerHTML = "⚙ " + t("nav-key"); }
}

function decode(char) {
  char = String(char || "").trim().charAt(0);
  if (!char) return;
  if (!/[\u3400-\u9FFF\uF900-\uFAFF]/.test(char)) { toast(lang === "zh" ? "请输入一个汉字" : "Please enter a Chinese character"); return; }
  var hit = kbEntry(char);
  if (hit) {
    cur = kbToVM(hit);
    renderWork();
    document.getElementById("work").scrollIntoView({ behavior: "smooth" });
    return;
  }
  if (window.__STATIC__) {
    cur = { char: char, pinyin: "?", en: "", levels: [], comps: [], quotes: [], example: {}, contrast: null, teach: "", src: "none",
      story: "离线静态版不含实时 AI 解码。完整体验（任意汉字解码 / 拍照识字 / 双语伴学 / 在线客服）请访问在线版：https://cew4jaez.qwenwork.host/",
      storyEn: "This offline build has no live AI. For full features visit https://cew4jaez.qwenwork.host/" };
    renderWork();
    document.getElementById("work").scrollIntoView({ behavior: "smooth" });
    return;
  }
  cur = { char: char, loading: true };
  renderWork();
  document.getElementById("work").scrollIntoView({ behavior: "smooth" });
  fetch("/api/decode", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ char: char, apiKey: getKey(), model: getModel(), l1: getL1() })
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j.ok) {
      cur = { char: char, story: "解码失败：" + (j.message || j.code || "未知错误"), storyEn: "", levels: [], comps: [], quotes: [], example: {}, contrast: null, teach: "", src: "none" };
      toast(j.code === "INVALID_KEY" ? (lang === "zh" ? "API Key 无效，请检查设置" : "Invalid API key") : (j.message || "decode failed"));
    } else {
      cur = llmToVM(j.data, kbEntry(j.data.char));
      cur.meta = { ms: j.ms, source: j.source, model: j.model };
      if (j.data.example && j.data.example.zh && !cur.example.zh) cur.example = j.data.example;
    }
    renderWork();
  }).catch(function (e) {
    cur = { char: char, story: "网络错误：" + e.message, storyEn: "", levels: [], comps: [], quotes: [], example: {}, contrast: null, teach: "", src: "none" };
    renderWork();
  });
}

/* ================= 工作台渲染 ================= */
var L1S = [["en", "英语 English"], ["th", "泰语 ไทย"], ["vi", "越南语 Tiếng Việt"], ["kh", "高棉语 ខ្មែរ"], ["hi", "印地语 हिन्दी"], ["sw", "斯瓦希里语 Kiswahili"], ["es", "西班牙语 Español"], ["fr", "法语 Français"], ["ar", "阿拉伯语 العربية"], ["ja", "日语 日本語"], ["ko", "韩语 한국어"], ["ru", "俄语 Русский"], ["de", "德语 Deutsch"]];
function getL1() { return localStorage.getItem("zlqk_l1") || "en"; }
function langSel() {
  var v = getL1();
  return '<div class="cc-langrow">' + t("cc-lang") + ' <select id="ccLang" onchange="ZLK.setL1(this.value)">' +
    L1S.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === v ? " selected" : "") + ">" + l[1] + "</option>"; }).join("") +
    "</select></div>";
}

var TABS = ["evo", "comp", "graph", "story", "cc", "chat", "quiz"];
var GRAPH = null;
var simRAF = 0;
var activeTab = "evo";

function renderWork() {
  if (!cur) return;
  var c = cur;
  var head =
    '<div class="wb-head"><div class="wb-char">' + esc(c.char) + '</div>' +
    '<div class="wb-meta"><div class="py">' + esc(c.pinyin || "") + (c.radical ? " · " + esc(c.radical) + "部" : "") + (c.strokes ? " · " + esc(c.strokes) + "画" : "") + '</div>' +
    '<div class="en">' + esc(c.en || "") + '</div>' +
    '<div class="wb-tags">' +
      (c.type ? '<span class="tag">' + esc(lang === "zh" ? c.type : (c.typeEn || c.type)) + "</span>" : "") +
      (c.hsk ? '<span class="tag">HSK ' + esc(c.hsk) + "</span>" : "") +
      '<span class="tag src ' + (c.src === "llm" ? "llm" : c.src === "cache" ? "cache" : "") + '">' +
        (c.src === "kb" ? t("src-kb") : c.src === "llm" ? t("src-llm") + " · " + esc((c.meta && c.meta.model) || "") + " · " + ((c.meta && c.meta.ms) || 0) + "ms" : c.src === "hybrid" ? t("src-hybrid") : "") +
      "</span>" +
    "</div></div>" +
    '<div class="wb-actions">' +
      '<button class="btn btn-primary btn-sm" onclick="ZLK.enhance()">' + t("btn-enhance") + "</button>" +
      '<button class="btn btn-ghost btn-sm" onclick="ZLK.exportCard()">' + t("btn-export") + "</button>" +
    "</div></div>";
  var tabsHtml = '<div class="tabs">' + TABS.map(function (k) {
    return '<button class="tab' + (activeTab === k ? " on" : "") + '" onclick="ZLK.tab(\'' + k + '\')">' + t("tab-" + k) + "</button>";
  }).join("") + "</div>";
  var body = cur.loading
    ? '<div class="panel"><span class="thinking">AI 解码中（' + esc(cur.char) + "）——正在梳理字形源流与中外对照…</span></div>"
    : panelHtml();
  $("#workbench").innerHTML = head + tabsHtml + body;
  if (!cur.loading && activeTab === "evo") startEvo();
  if (!cur.loading && activeTab === "chat") syncChatLog();
}
function syncChatLog() {
  var log = $("#chatLog");
  if (!log) return;
  log.innerHTML = chatHist.map(function (m) {
    return '<div class="msg ' + (m.role === "user" ? "user" : "ai") + '">' + esc(m.content) + "</div>";
  }).join("");
  log.scrollTop = log.scrollHeight;
}

function renderTabs() { if (cur) renderWork(); }

function panelHtml() {
  var c = cur;
  if (activeTab === "evo") {
    if (!c.levels || !c.levels.length) return emptyPanel();
    var stages = c.levels.slice(0, 5).map(function (lv, i) {
      var fig, rl = "";
      if (i === 0 && KB.real && KB.real[c.char]) { fig = '<img src="' + KB.real[c.char] + '" alt="oracle bone ' + esc(c.char) + '">'; rl = '<sup class="rl">真图</sup>'; }
      else if (i === 0 && KB.svg[lv.svg]) fig = KB.svg[lv.svg];
      else if (i === 0 && KB.img[c.char]) { fig = '<img src="' + KB.img[c.char] + '" alt="oracle bone ' + esc(c.char) + '">'; rl = '<sup class="rl ai">艺术示意</sup>'; }
      else if (i === c.levels.length - 1 || /楷/.test(lv.stage || "")) fig = '<span class="glyph big">' + esc(c.char) + "</span>";
      else if (/隶/.test(lv.stage || "")) fig = '<span class="glyph" style="font-family:KaiTi,STKaiti,serif">' + esc(c.char) + "</span>";
      else fig = '<span class="glyph" style="font-family:KaiTi,STKaiti,serif;opacity:.75">' + esc(c.char) + "</span>";
      return '<div class="evo-stage" data-i="' + i + '"><div class="evo-fig">' + fig + "</div>" +
        '<div class="st">' + esc(lv.stage || "") + rl + "</div>" +
        '<div class="md">' + esc(lv.meaning || "") + "</div>" +
        (lv.note ? '<div class="evo-note">' + esc(lv.note) + "</div>" : "") + "</div>";
    }).join("");
    var credit = (KB.real && KB.real[c.char]) ? '<div class="evo-credit">甲骨文字形为真图摹本 · 图源 oraclebone.org（CC BY-NC 4.0）</div>' : (c.levels[0] && (KB.img[c.char] || KB.svg[c.levels[0].svg]) ? '<div class="evo-credit">首帧字形为艺术示意；真图字源库已收录 ' + Object.keys(KB.real || {}).length + ' 字</div>' : "");
    return '<div class="panel"><div class="evo-line">' + stages + '</div><div class="evo-play"><button class="btn btn-ghost btn-sm" onclick="ZLK.playEvo()">' + t("btn-replay") + "</button></div>" + credit + "</div>";
  }
  if (activeTab === "comp") {
    if (!c.comps || !c.comps.length) return emptyPanel();
    return '<div class="panel"><div class="comps">' + c.comps.map(function (k) {
      return '<div class="comp"><div class="cc" style="border-color:' + esc(k.color || "#2f5d78") + '">' + esc(k.c) + "</div>" +
        '<div class="cd">' + esc(k.desc || "") + "</div></div>";
    }).join("") + "</div></div>";
  }
  if (activeTab === "graph") return graphPanel();
  if (activeTab === "story") {
    var h = '<div class="panel"><div class="story">' + esc(c.story || "") + "</div>";
    if (c.storyEn) h += '<div class="story-en">' + esc(c.storyEn) + "</div>";
    if (c.quotes && c.quotes.length) h += '<div class="quotes">' + c.quotes.map(function (q) {
      return '<div class="quote">' + esc(q.zh) + "<small>" + esc(q.src) + "</small></div>";
    }).join("") + "</div>";
    if (c.example && c.example.zh) h += '<div class="ex"><b>例：</b>' + esc(c.example.zh) + (c.example.en ? ' <span style="color:var(--ink2);font-family:var(--sans);font-size:13px">/ ' + esc(c.example.en) + "</span>" : "") + "</div>";
    if (c.teach) h += '<div class="teach">🎓 ' + esc(c.teach) + "</div>";
    return h + "</div>";
  }
  if (activeTab === "cc") {
    if (!c.contrast) {
      return '<div class="panel" style="text-align:center"><p style="color:var(--ink2);font-family:var(--sans);margin-bottom:14px">' +
        (lang === "zh" ? "中外文化意象对照卡由大模型实时生成" : "The contrast card is generated live by the LLM") +
        '</p>' + langSel() + '<button class="btn btn-primary btn-sm" onclick="ZLK.enhance()">' + t("btn-enhance") + "</button></div>";
    }
    return '<div class="panel">' + langSel() + '<div class="cc-wrap">' +
      '<div class="cc-side cn"><h4>' + esc(c.char) + " · " + t("cc-cn") + "</h4><p>" + esc(c.contrast.cn || "") + "</p></div>" +
      '<div class="cc-side west"><h4>' + (lang === "zh" ? "世界 · " : "World · ") + t("cc-west") + "</h4><p>" + esc(c.contrast.west || "") + "</p></div>" +
      '<div class="cc-insight">💡 ' + esc(c.contrast.insight || "") + "</div>" +
      '</div><div class="cc-actions"><button class="btn btn-primary btn-sm" onclick="ZLK.exportCard()">' + t("btn-export") + "</button></div></div>";
  }
  if (activeTab === "chat") {
    var sugs = lang === "zh"
      ? [c.char + "字还有哪些引申义？", "用简单的话给留学生讲讲" + c.char, c.char + "在名字里常用吗？", c.char + "和哪些字容易混淆？"]
      : ["More meanings of " + c.char + "?", "Explain " + c.char + " simply", "Is " + c.char + " used in names?", "Characters confused with " + c.char + "?"];
    return '<div class="panel"><div class="chat-log" id="chatLog"></div>' +
      '<div class="chat-sugs">' + sugs.map(function (s) { return "<span onclick=\"ZLK.ask('" + esc(s) + "')\">" + esc(s) + "</span>"; }).join("") + "</div>" +
      '<div class="chat-row"><input id="chatIn" placeholder="' + (lang === "zh" ? "继续追问这个字…" : "Ask about this character…") + '" onkeydown="ZLK.keyAsk(event)"><button class="btn btn-primary btn-sm" onclick="ZLK.ask()">→</button></div></div>';
  }
  if (activeTab === "quiz") {
    if (!c.quiz) return '<div class="panel" style="text-align:center;color:var(--ink2);font-family:var(--sans)">' + (lang === "zh" ? "这个字暂无配套题目" : "No quiz for this character yet") + "</div>";
    var q = c.quiz;
    return '<div class="panel"><div class="qz-title">' + esc(q.a) + '</div><div id="qzOpts">' + q.o.map(function (o, i) {
      return '<button class="qz-opt" onclick="ZLK.ansQ(' + i + ',this)">' + esc(o) + "</button>";
    }).join("") + '</div><div class="qz-exp" id="qzExp"></div></div>';
  }
  return emptyPanel();
}
function emptyPanel() {
  return '<div class="panel" style="text-align:center;color:var(--ink2);font-family:var(--sans)">' + (lang === "zh" ? "暂无数据，试试「AI 增强此字」" : "No data — try AI-enhance") + "</div>";
}

/* ================= 演变动画 ================= */
function startEvo() {
  var stages = document.querySelectorAll(".evo-stage");
  if (!stages.length) return;
  var i = 0;
  clearInterval(evoTimer);
  stages.forEach(function (s) { s.classList.remove("hot"); });
  evoTimer = setInterval(function () {
    if (i > 0) stages[i - 1].classList.remove("hot");
    if (i >= stages.length) { clearInterval(evoTimer); return; }
    stages[i].classList.add("hot");
    i++;
  }, 900);
}

/* ================= AI 增强 / 追问 ================= */
function staticAI() { toast((lang === "zh" ? "离线版无 AI 实时功能，完整体验：" : "Offline build has no live AI: ") + "https://cew4jaez.qwenwork.host/", 5200); }
function enhance() {
  if (!cur) return;
  if (window.__STATIC__) return staticAI();
  var char = cur.char;
  var hit = kbEntry(char);
  cur = { char: char, loading: true }; renderWork();
  fetch("/api/decode", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ char: char, apiKey: getKey(), model: getModel(), l1: getL1() })
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (j.ok) {
      cur = llmToVM(j.data, hit);
      cur.meta = { ms: j.ms, source: j.source, model: j.model };
      if (hit && cur.src === "kb") cur.src = "hybrid";
      activeTab = "cc";
    } else toast(j.message || "failed");
    renderWork();
  }).catch(function (e) { toast("network error: " + e.message); renderWork(); });
}

function ask(preset) {
  var input = $("#chatIn");
  var text = preset || (input && input.value.trim());
  if (!text) return;
  if (input) input.value = "";
  if (window.__STATIC__) return staticAI();
  var log = $("#chatLog");
  log.insertAdjacentHTML("beforeend", '<div class="msg user">' + esc(text) + "</div>");
  var th = document.createElement("div"); th.className = "msg ai thinking"; th.textContent = "…";
  log.appendChild(th); log.scrollTop = log.scrollHeight;
  chatHist.push({ role: "user", content: text });
  var ctx = cur ? JSON.stringify({ 字: cur.char, 拼音: cur.pinyin, 造字法: cur.type, 演变: cur.levels, 理据: cur.comps, 故事: cur.story, 对照: cur.contrast }) : "";
  fetch("/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: getKey(), model: getModel(), messages: chatHist, context: ctx })
  }).then(function (r) { return r.json(); }).then(function (j) {
    th.classList.remove("thinking");
    var reply = j.ok ? j.reply : ("⚠ " + (j.message || j.code || "error"));
    th.textContent = reply;
    if (j.ok) chatHist.push({ role: "assistant", content: j.reply });
    log.scrollTop = log.scrollHeight;
  }).catch(function (e) { th.classList.remove("thinking"); th.textContent = "⚠ " + e.message; });
}

/* ================= 在线客服 ================= */
var csHist = [], csOpened = false;
function csMsg(role, text) {
  var log = $("#csLog");
  log.insertAdjacentHTML("beforeend", '<div class="msg ' + (role === "user" ? "user" : "ai") + '">' + esc(text) + "</div>");
  log.scrollTop = log.scrollHeight;
}
function csSend(preset) {
  var input = $("#csIn");
  var text = preset || (input && input.value.trim());
  if (!text) return;
  if (input) input.value = "";
  csMsg("user", text);
  if (window.__STATIC__) {
    csMsg("ai", "这里是 GitHub Pages 离线演示，AI 客服未启用。完整在线版（实时解码/拍照识字/双语伴学/在线客服）：https://cew4jaez.qwenwork.host/");
    return;
  }
  csHist.push({ role: "user", content: text });
  var log = $("#csLog");
  var th = document.createElement("div"); th.className = "msg ai thinking"; th.textContent = "字小乾正在输入…";
  log.appendChild(th); log.scrollTop = log.scrollHeight;
  fetch("/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cs: true, messages: csHist })
  }).then(function (r) { return r.json(); }).then(function (j) {
    th.classList.remove("thinking");
    var reply = j.ok ? j.reply : ("⚠ " + (j.message || j.code || "服务繁忙，请稍后再试"));
    th.textContent = reply;
    if (j.ok) csHist.push({ role: "assistant", content: j.reply });
    log.scrollTop = log.scrollHeight;
  }).catch(function (e) { th.classList.remove("thinking"); th.textContent = "⚠ 网络错误：" + e.message; });
}
function csInit() {
  $("#csFab").addEventListener("click", function () {
    csOpened = !csOpened;
    $("#csWin").classList.toggle("hidden", !csOpened);
    if (csOpened) {
      var badge = document.querySelector("#csFab .cs-badge");
      if (badge) badge.remove();
      if (!csHist.length) {
        csMsg("ai", lang === "zh"
          ? "您好！我是「字小乾」🏮 本站在线客服。想解码汉字：直接在页面顶部输入即可。也可以问我网站用法、汉字文化或这个作品本身～"
          : "Hi, I'm ZiXiaoQian 🏮 the site assistant. Type a character above to decode it, or ask me anything about Hanzi culture and this project.");
        var sugs = lang === "zh"
          ? ["这个网站怎么用？", "帮我讲讲「龙」字", "这个作品是参加什么比赛的？"]
          : ["How to use this site?", "Tell me about 龙", "What contest is this project for?"];
        $("#csSugs").innerHTML = sugs.map(function (s) {
          return '<span onclick="ZLK.csAsk(\'' + esc(s) + '\')">' + esc(s) + "</span>";
        }).join("");
      }
    }
  });
  $("#csMin").addEventListener("click", function () { csOpened = false; $("#csWin").classList.add("hidden"); });
  $("#csSend").addEventListener("click", function () { csSend(); });
  $("#csIn").addEventListener("keydown", function (e) { if (e.key === "Enter") csSend(); });
}

/* ================= 传播卡片导出 ================= */
function exportCard() {
  if (!cur || !cur.char) return;
  var cv = document.createElement("canvas");
  cv.width = 900; cv.height = 600;
  var g = cv.getContext("2d");
  g.fillStyle = "#f6f1e3"; g.fillRect(0, 0, 900, 600);
  g.strokeStyle = "rgba(42,38,34,.25)"; g.lineWidth = 2; g.strokeRect(20, 20, 860, 560);
  g.fillStyle = "#a63a2a"; g.font = "200px 'Songti SC','SimSun',serif"; g.textAlign = "center";
  g.fillText(cur.char, 160, 320);
  g.fillStyle = "#2a2622"; g.font = "30px sans-serif";
  g.fillText((cur.pinyin || "") + "  " + (cur.en || ""), 520, 130);
  g.font = "18px sans-serif"; g.fillStyle = "#5a5248";
  wrap(g, cur.contrast ? "中国意象：" + cur.contrast.cn : (cur.story || "").slice(0, 60), 300, 720, 190, 30);
  if (cur.contrast) {
    g.fillStyle = "#2f5d78";
    wrap(g, "海外联想：" + cur.contrast.west, 300, 720, 260, 30);
    g.fillStyle = "#b08a3e";
    wrap(g, "文明逻辑：" + cur.contrast.insight, 300, 720, 340, 30);
  }
  g.fillStyle = "#a63a2a"; g.font = "bold 22px serif"; g.textAlign = "left";
  g.fillText("字里乾坤 · AI汉字文化解码智能体", 40, 560);
  g.textAlign = "right"; g.fillStyle = "#5a5248"; g.font = "16px sans-serif";
  g.fillText("ZiLi QianKun", 860, 560);
  function wrap(ctx2, text, x0, x1, y, lh) {
    var line = "", yy = y;
    for (var i2 = 0; i2 < text.length; i2++) {
      line += text[i2];
      if (ctx2.measureText(line).width > x1 - x0) { ctx2.fillText(line.slice(0, -1), x0, yy); line = text[i2]; yy += lh; }
    }
    if (line) ctx2.fillText(line, x0, yy);
  }
  var a = document.createElement("a");
  a.download = "字里乾坤-" + cur.char + ".png";
  a.href = cv.toDataURL("image/png");
  a.click();
  toast(lang === "zh" ? "传播卡片已生成" : "Card exported");
}

/* ================= 知识图谱 ================= */
var NTYPE = {
  char: { c: "#a63a2a", r: 17 }, rad: { c: "#2f5d78", r: 12 },
  idiom: { c: "#b08a3e", r: 10 }, book: { c: "#3a6b35", r: 10 }, cult: { c: "#7a5aa0", r: 10 }
};
function egoGraph(char, depth) {
  if (!GRAPH) return null;
  var byId = {}; GRAPH.nodes.forEach(function (n) { byId[n.id] = n; });
  var adj = {};
  GRAPH.links.forEach(function (l) { (adj[l.s] = adj[l.s] || []).push(l.t); (adj[l.t] = adj[l.t] || []).push(l.s); });
  var root = byId[char] || byId["rad:" + char];
  if (!root) return null;
  var keep = {}, q = [[root.id, 0]];
  keep[root.id] = 0;
  while (q.length) {
    var cur2 = q.shift(), id = cur2[0], d = cur2[1];
    if (d >= depth) continue;
    (adj[id] || []).forEach(function (nb) {
      if (!(nb in keep)) { keep[nb] = d + 1; q.push([nb, d + 1]); }
    });
  }
  var ids = Object.keys(keep);
  var nodes = ids.map(function (i2) { return byId[i2]; });
  var links = GRAPH.links.filter(function (l) { return keep[l.s] !== undefined && keep[l.t] !== undefined; });
  return { nodes: nodes, links: links };
}
function runForce(cv, g, onPick) {
  var ctx = cv.getContext("2d");
  var W = cv.width = cv.clientWidth * 2, H = cv.height = cv.clientHeight * 2;
  var byId = {};
  g.nodes.forEach(function (n, i2) {
    byId[n.id] = n;
    var a = (i2 / g.nodes.length) * Math.PI * 2;
    n.x = n.x || W / 2 + Math.cos(a) * (n.type === "char" ? 120 : 260) + (Math.random() - .5) * 40;
    n.y = n.y || H / 2 + Math.sin(a) * (n.type === "char" ? 120 : 260) + (Math.random() - .5) * 40;
    n.vx = 0; n.vy = 0;
  });
  var deg = {};
  g.links.forEach(function (l) { deg[l.s] = (deg[l.s] || 0) + 1; deg[l.t] = (deg[l.t] || 0) + 1; });
  var frame = 0;
  cancelAnimationFrame(simRAF);
  function tick() {
    frame++;
    var alpha = Math.max(.02, 1 - frame / 180);
    for (var i2 = 0; i2 < g.nodes.length; i2++) {
      var a2 = g.nodes[i2];
      for (var j = i2 + 1; j < g.nodes.length; j++) {
        var b = g.nodes[j], dx = b.x - a2.x, dy = b.y - a2.y;
        var d2 = dx * dx + dy * dy || 1;
        var f = 2600 / d2 * alpha;
        var d3 = Math.sqrt(d2);
        a2.vx -= dx / d3 * f; a2.vy -= dy / d3 * f;
        b.vx += dx / d3 * f; b.vy += dy / d3 * f;
      }
    }
    g.links.forEach(function (l) {
      var a3 = byId[l.s], b3 = byId[l.t];
      if (!a3 || !b3) return;
      var dx = b3.x - a3.x, dy = b3.y - a3.y;
      var d4 = Math.sqrt(dx * dx + dy * dy) || 1;
      var rest = (a3.type === "char" && b3.type === "char") ? 210 : 130;
      var f2 = (d4 - rest) * 0.012 * alpha;
      a3.vx += dx / d4 * f2; a3.vy += dy / d4 * f2;
      b3.vx -= dx / d4 * f2; b3.vy -= dy / d4 * f2;
    });
    g.nodes.forEach(function (n) {
      n.vx += (W / 2 - n.x) * 0.002 * alpha; n.vy += (H / 2 - n.y) * 0.002 * alpha;
      if (n.fx != null) { n.x = n.fx; n.y = n.fy; n.vx = n.vy = 0; return; }
      n.x += n.vx *= 0.86; n.y += n.vy *= 0.86;
      n.x = Math.max(30, Math.min(W - 30, n.x)); n.y = Math.max(30, Math.min(H - 30, n.y));
    });
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(42,38,34,.22)"; ctx.lineWidth = 2;
    g.links.forEach(function (l) {
      var a4 = byId[l.s], b4 = byId[l.t];
      if (!a4 || !b4) return;
      ctx.beginPath(); ctx.moveTo(a4.x, a4.y); ctx.lineTo(b4.x, b4.y); ctx.stroke();
    });
    g.nodes.forEach(function (n) {
      var st = NTYPE[n.type] || NTYPE.cult;
      var r = st.r + (deg[n.id] || 0) * 1.4;
      n._r = r;
      ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, 7);
      ctx.fillStyle = n.type === "char" ? st.c : "#fffdf7";
      ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = st.c; ctx.stroke();
      ctx.fillStyle = n.type === "char" ? "#fff" : st.c;
      var label = n.label.length > 5 ? n.label.slice(0, 5) : n.label;
      ctx.font = (n.type === "char" ? "700 " + (r * 1.05) : "20px") + "px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(label, n.x, n.y);
      if (n.type !== "char" && n.label.length > 5) {
        ctx.fillStyle = "rgba(42,38,34,.65)"; ctx.font = "19px sans-serif";
        ctx.fillText(n.label, n.x, n.y + r + 16);
      }
    });
    if (frame < 320) simRAF = requestAnimationFrame(tick);
  }
  tick();
  function pick(ev) {
    var rect = cv.getBoundingClientRect();
    var x = (ev.clientX - rect.left) * (W / rect.width), y = (ev.clientY - rect.top) * (H / rect.height);
    for (var i2 = g.nodes.length - 1; i2 >= 0; i2--) {
      var n = g.nodes[i2];
      if ((n.x - x) * (n.x - x) + (n.y - y) * (n.y - y) < (n._r + 8) * (n._r + 8)) return n;
    }
    return null;
  }
  var drag = null;
  cv.onmousedown = function (e) { var n = pick(e); if (n) { drag = n; n.fx = n.x; n.fy = n.y; } };
  cv.onmousemove = function (e) { if (drag) { var rect = cv.getBoundingClientRect(); drag.fx = (e.clientX - rect.left) * (W / rect.width); drag.fy = (e.clientY - rect.top) * (H / rect.height); frame = 0; } };
  cv.onmouseup = function (e) {
    if (drag) {
      var rect2 = cv.getBoundingClientRect();
      var x2 = (e.clientX - rect2.left) * (W / rect2.width), y2 = (e.clientY - rect2.top) * (H / rect2.height);
      var moved = Math.abs(x2 - drag.fx) + Math.abs(y2 - drag.fy) > 6;
      var n2 = drag; drag = null; n2.fx = null; n2.fy = null;
      if (!moved && onPick) onPick(n2);
    }
  };
  cv.onclick = function (e) { if (!drag && onPick) { var n3 = pick(e); if (n3) onPick(n3); } };
}
function graphPanel() {
  if (!cur || !GRAPH) return emptyPanel();
  var g = egoGraph(cur.char, 2);
  if (!g || g.nodes.length < 3) return emptyPanel();
  setTimeout(function () {
    var cv = document.getElementById("egoCanvas");
    if (!cv) return;
    runForce(cv, g, function (n) {
      if (n.type === "char") decode(n.id);
      else toast(n.label + "：" + (n.desc || "").slice(0, 60), 4200);
    });
  }, 30);
  return '<div class="panel" style="padding:10px"><canvas id="egoCanvas" style="width:100%;height:420px;display:block;border-radius:8px;background:#fbf7ec"></canvas>' +
    '<div style="font-size:12px;color:var(--ink2);font-family:var(--sans);padding:8px 6px 2px">红=汉字 · 蓝=部件 · 金=成语 · 绿=典籍 · 紫=文化载体 —— 点击红色节点跳转解码，点击其他节点查看说明</div></div>';
}
function openNet() {
  if (!GRAPH) return toast("图谱加载中…");
  $("#netMask").classList.remove("hidden");
  $("#netWin").classList.remove("hidden");
  $("#netStat").textContent = GRAPH.nodes.length + " " + t("net-stat") + " · " + GRAPH.links.length + " links";
  setTimeout(function () {
    var cv = document.getElementById("netCanvas");
    cv.style.height = ($("#netWin").clientHeight - 110) + "px";
    runForce(cv, { nodes: GRAPH.nodes, links: GRAPH.links }, function (n) {
      closeNet();
      if (n.type === "char") decode(n.id);
      else toast(n.label + "：" + (n.desc || "").slice(0, 70), 4200);
    });
  }, 40);
}
function closeNet() { $("#netMask").classList.add("hidden"); $("#netWin").classList.add("hidden"); }

/* ================= 拍照识字 ================= */
function visionPick() { $("#camFile").click(); }
function compressImage(file, cb) {
  var rd = new FileReader();
  rd.onload = function () {
    var im = new Image();
    im.onload = function () {
      var scale = Math.min(1, 1024 / Math.max(im.width, im.height));
      var cv = document.createElement("canvas");
      cv.width = Math.round(im.width * scale); cv.height = Math.round(im.height * scale);
      var g = cv.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(im, 0, 0, cv.width, cv.height);
      cb(cv.toDataURL("image/jpeg", 0.88));
    };
    im.onerror = function () { cb(rd.result); };
    im.src = rd.result;
  };
  rd.readAsDataURL(file);
}
function visionSubmit(dataUrl, tag) {
  var flash = document.createElement("div");
  flash.className = "vl-flash";
  flash.innerHTML = '<div class="vl-card"><div class="big">🔍</div><p>' + t("vl-ing") + "</p><p style=\"font-size:12px\">" + esc(tag || "") + "</p></div>";
  document.body.appendChild(flash);
  fetch("/api/vision", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: dataUrl })
  }).then(function (r) { return r.json(); }).then(function (j) {
    flash.remove();
    if (j.ok) {
      var card = document.createElement("div");
      card.className = "vl-flash";
      card.innerHTML = '<div class="vl-card"><div class="big">' + esc(j.char) + '</div>' +
        "<p>" + esc(j.era || "今字") + " · 置信度 " + Math.round((j.confidence || 0) * 100) + "%</p>" +
        "<p style=\"font-size:12.5px\">" + esc(j.reason || "") + "</p>" +
        '<div style="margin-top:14px"><button class="btn btn-primary btn-sm" id="vlGo">解码这个字 →</button> <button class="btn btn-ghost btn-sm" id="vlNo">取消</button></div></div>';
      document.body.appendChild(card);
      card.querySelector("#vlGo").onclick = function () { card.remove(); decode(j.char); };
      card.querySelector("#vlNo").onclick = function () { card.remove(); };
    } else toast("⚠ " + (j.message || t("vl-fail")), 4200);
  }).catch(function (e) { flash.remove(); toast("⚠ " + e.message); });
}
function visionRun(file) {
  if (!file) return;
  if (window.__STATIC__) return staticAI();
  compressImage(file, function (dataUrl) { visionSubmit(dataUrl, file.name); });
}

/* ---------- 手写识字 ---------- */
var handOn = false, drawing = false, drewAny = false;
function handOpen() {
  if (window.__STATIC__) return staticAI();
  handOn = true;
  $("#handMask").classList.remove("hidden");
  $("#handWin").classList.remove("hidden");
  handSetup();
}
function handClose() { handOn = false; $("#handMask").classList.add("hidden"); $("#handWin").classList.add("hidden"); }
function handSetup() {
  var cv = $("#handCanvas");
  if (cv._ready) return;
  cv._ready = true;
  var g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
  g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = 9; g.strokeStyle = "#1c1a17";
  function pos(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) }; }
  cv.addEventListener("pointerdown", function (e) { drawing = true; drewAny = true; var p = pos(e); g.beginPath(); g.moveTo(p.x, p.y); });
  cv.addEventListener("pointermove", function (e) { if (!drawing) return; var p = pos(e); g.lineTo(p.x, p.y); g.stroke(); });
  window.addEventListener("pointerup", function () { drawing = false; });
}
function handClear() {
  var cv = $("#handCanvas"), g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
  drewAny = false;
}
function handGo() {
  if (!drewAny) return toast("先画一个字 ✍");
  var dataUrl = $("#handCanvas").toDataURL("image/png");
  handClose();
  visionSubmit(dataUrl, "手写输入");
}

/* ---------- 甲骨消消乐 ---------- */
var MEM = null;
function newMem() {
  if (!KB.chars || !KB.chars.length) return;
  var pool = KB.chars.filter(function (d) { return KB.real[d.c] && d.comp && d.comp.length >= 2; });
  if (pool.length < 6) pool = KB.chars.filter(function (d) { return KB.real[d.c]; });
  pool = pool.slice();
  for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tp = pool[i]; pool[i] = pool[j]; pool[j] = tp; }
  var six = pool.slice(0, 6);
  var cards = [];
  six.forEach(function (d) {
    cards.push({ ch: d.c, kind: "glyph", img: KB.real[d.c] });
    cards.push({ ch: d.c, kind: "modern" });
  });
  for (var k = cards.length - 1; k > 0; k--) { var m = Math.floor(Math.random() * (k + 1)); var tc = cards[k]; cards[k] = cards[m]; cards[m] = tc; }
  MEM = { cards: cards, open: [], matched: {}, moves: 0, lock: false };
  renderMem();
}
function flipMem(idx) {
  if (!MEM || MEM.lock) return;
  var c = MEM.cards[idx];
  if (MEM.matched[idx] || MEM.open.indexOf(idx) >= 0) return;
  MEM.open.push(idx);
  var el = document.querySelector('.mcard[data-i="' + idx + '"]');
  if (el) el.classList.add("flip");
  if (MEM.open.length === 2) {
    MEM.moves++; MEM.lock = true;
    var a = MEM.open[0], b = MEM.open[1];
    if (MEM.cards[a].ch === MEM.cards[b].ch) {
      MEM.matched[a] = MEM.matched[b] = true;
      setTimeout(function () {
        [a, b].forEach(function (i2) { var e2 = document.querySelector('.mcard[data-i="' + i2 + '"]'); if (e2) e2.classList.add("done"); });
        MEM.open = []; MEM.lock = false; renderMem();
      }, 500);
    } else {
      setTimeout(function () {
        [a, b].forEach(function (i2) { var e2 = document.querySelector('.mcard[data-i="' + i2 + '"]'); if (e2) e2.classList.remove("flip"); });
        MEM.open = []; MEM.lock = false; renderMem();
      }, 800);
    }
  }
}
function renderMem() {
  if (!MEM) return;
  var pairs = Object.keys(MEM.matched).length / 2;
  var info = $("#memInfo");
  info.innerHTML = "步数 <b>" + MEM.moves + "</b> · 配对 <b>" + pairs + " / 6</b>" +
    (pairs === 6 ? ' · <span style="color:var(--green);font-weight:700">全部配对！甲骨已是你的老朋友 🏮</span>' : "");
  $("#memGrid").innerHTML = MEM.cards.map(function (c, i) {
    var flipped = MEM.open.indexOf(i) >= 0 || MEM.matched[i];
    var face = c.kind === "glyph" ? '<img src="' + c.img + '" alt="oracle">' : '<span class="mg">' + esc(c.ch) + "</span>";
    return '<div class="mcard' + (flipped ? " flip" : "") + (MEM.matched[i] ? " done" : "") + '" data-i="' + i + '" onclick="ZLK.flip(' + i + ')">' +
      '<div class="in"><div class="mface back">字</div><div class="mface front">' + face + "</div></div></div>";
  }).join("");
}

/* ================= 汉字库 ================= */
var curVol = "all";
function renderVols() {
  var vols = [["all", lang === "zh" ? "全部" : "All"], ["nature", volZh("nature")], ["artifact", volZh("artifact")], ["ethics", volZh("ethics")], ["arch", volZh("arch")], ["spread", volZh("spread")]];
  $("#vols").innerHTML = vols.map(function (v) {
    return '<button class="volbtn' + (curVol === v[0] ? " on" : "") + '" onclick="ZLK.setVol(\'' + v[0] + '\')">' + esc(v[1]) + "</button>";
  }).join("");
}
function volZh(k) { return lang === "zh" ? KB.volName[k] : KB.volNameEn[k]; }
function renderGrid() {
  var list = KB.chars.filter(function (d) { return curVol === "all" || d.vol === curVol; });
  $("#libGrid").innerHTML = list.map(function (d) {
    return '<div class="card" onclick="ZLK.go(\'' + d.c + '\')">' +
      '<span class="vol">' + esc(volZh(d.vol) || "") + "</span>" +
      '<div class="ch">' + esc(d.c) + '</div><div class="py">' + esc(d.py) + '</div><div class="tp">' + esc(lang === "zh" ? d.type : d.typeEn) + "</div></div>";
  }).join("");
}

/* ================= 每日一字打卡 ================= */
function initDaily() {
  if (!KB.chars.length) return;
  var today = new Date().toISOString().slice(0, 10);
  var seed = 0;
  for (var i = 0; i < today.length; i++) seed = (seed * 31 + today.charCodeAt(i)) >>> 0;
  var d = KB.chars[seed % KB.chars.length];
  var st = {};
  try { st = JSON.parse(localStorage.getItem("zlqk_daily") || "{}"); } catch (e) {}
  if (st.last !== today) {
    var y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    st.n = (st.last === y ? (st.n || 0) : 0) + 1;
    st.last = today;
    try { localStorage.setItem("zlqk_daily", JSON.stringify(st)); } catch (e) {}
  }
  $("#dailyBar").innerHTML = '<span class="dl-char">' + esc(d.c) + "</span>" +
    '<div class="dl-info"><b>' + esc(d.py) + "</b> · " + esc(d.en) +
    '<div class="dl-streak">今日打卡 · 已连续 ' + (st.n || 1) + " 天</div></div>" +
    '<button class="btn btn-primary btn-sm" onclick="ZLK.go(\'' + d.c + '\')">解码今日字 →</button>';
}

/* ================= 甲骨名签 ================= */
var MING = null;
function genMing() {
  if (!KB.chars.length) return toast("知识库加载中，请稍候");
  var v = $("#mingInput").value.trim();
  var chars = [];
  for (var _i = 0; _i < v.length && chars.length < 6; _i++) {
    var c = v[_i];
    if (/[\u3400-\u9FFF\uF900-\uFAFF]/.test(c) && chars.indexOf(c) < 0) chars.push(c);
  }
  if (!chars.length) return toast(lang === "zh" ? "请输入中文名字（取前 6 个不重复汉字）" : "Please enter Chinese characters");
  MING = chars.map(function (c) {
    var real = KB.real && KB.real[c];
    var ai = KB.img && KB.img[c];
    var src = real || ai || null;
    return { c: c, img: src, kind: real ? "真图" : ai ? "艺术示意" : "未收·现代字占位" };
  });
  $("#mingTiles").innerHTML = MING.map(function (m) {
    return '<div class="mtile">' +
      (m.img ? '<img src="' + m.img + '" alt="' + esc(m.c) + '">' : '<div class="mfallback">' + esc(m.c) + "</div>") +
      '<div class="mchar">' + esc(m.c) + (m.kind ? ' <sup class="mtag ' + (m.kind === "真图" ? "real" : m.kind === "艺术示意" ? "ai" : "none") + '">' + m.kind + "</sup>" : "") + "</div></div>";
  }).join("");
  $("#mingOut").classList.remove("hidden");
}
function mingSave() {
  if (!MING) return;
  var cv = document.createElement("canvas");
  var n = MING.length, tw = 170, W = n * tw + 120, H = 420;
  cv.width = W; cv.height = H;
  var g = cv.getContext("2d");
  g.fillStyle = "#f6f1e3"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(42,38,34,.3)"; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);
  g.fillStyle = "#a63a2a"; g.font = "bold 34px serif"; g.textAlign = "center";
  g.fillText("甲骨文名签", W / 2, 68);
  g.fillStyle = "#5a5248"; g.font = "16px sans-serif";
  g.fillText("字筑乾坤 · " + new Date().toISOString().slice(0, 10), W / 2, 96);
  function drawAll() {
    MING.forEach(function (m, i) {
      var cx = 60 + i * tw + tw / 2 - 60 + tw / 2;
      cx = 60 + (i + 0.5) * tw;
      if (m._imgEl && m._ok) g.drawImage(m._imgEl, cx - 62, 130, 124, 150);
      else { g.fillStyle = "#2a2622"; g.font = "96px 'Songti SC',serif"; g.fillText(m.c, cx, 235); g.fillStyle = "#5a5248"; }
      g.fillStyle = "#2a2622"; g.font = "bold 40px serif";
      g.fillText(m.c, cx, 340);
    });
    g.fillStyle = "#5a5248"; g.font = "13px sans-serif";
    g.fillText("字形参考 oraclebone.org 摹本（CC BY-NC）· 缺字为现代字示意", W / 2, 392);
    var a = document.createElement("a");
    a.download = "甲骨文名签.png"; a.href = cv.toDataURL("image/png"); a.click();
    toast("名签卡已保存");
  }
  var pend = MING.filter(function (m) { return m.img; });
  if (!pend.length) return drawAll();
  var done = 0;
  pend.forEach(function (m) {
    var im = new Image();
    im.onload = function () { m._imgEl = im; m._ok = true; if (++done === pend.length) drawAll(); };
    im.onerror = function () { if (++done === pend.length) drawAll(); };
    im.src = m.img;
  });
}

/* ================= 营造小工匠 · 拼字游戏 ================= */
var GM = null;
function gamePool() {
  return KB.chars.filter(function (d) { return (d.comp || []).length >= 2 && d.comp.length <= 3; });
}
function newGame() {
  if (!KB.chars.length) return;
  var pool = gamePool();
  if (!pool.length) return;
  var t = pool[Math.floor(Math.random() * pool.length)];
  var okSet = t.comp.map(function (c) { return c.c; });
  var decoys = [];
  var guard = 0;
  while (decoys.length < 3 && guard++ < 200) {
    var r = KB.chars[Math.floor(Math.random() * KB.chars.length)];
    if (r.c === t.c) continue;
    var p = (r.comp || [])[0]; if (!p) continue;
    if (okSet.indexOf(p.c) >= 0 || decoys.indexOf(p.c) >= 0) continue;
    if (p.c.length > 2) continue;
    decoys.push(p.c);
  }
  var parts = t.comp.map(function (c) { return { c: c.c, d: c.d, ok: true }; })
    .concat(decoys.map(function (c) { return { c: c, d: "", ok: false }; }));
  parts.sort(function () { return Math.random() - .5; });
  GM = { target: t, parts: parts, placed: [], wrong: 0, won: false };
  renderGame();
}
function placePart(idx) {
  if (!GM || GM.won) return;
  var p = GM.parts[idx];
  if (!p || p.used) return;
  if (!p.ok) {
    p.used = true; GM.wrong++;
    renderGame();
    toast("「" + p.c + "」不是这个字的部件——再看看提示（误 " + GM.wrong + " 次）");
    return;
  }
  p.used = true; GM.placed.push(p);
  if (GM.placed.length === GM.target.comp.length) {
    GM.won = true;
    renderGame();
    setTimeout(function () { toast("营造成功！屋顶落柱、部件归位 🏮 正在进入「" + GM.target.c + "」的演变动画…", 2600); decode(GM.target.c); }, 900);
    return;
  }
  renderGame();
}
function renderGame() {
  if (!GM) return;
  var t = GM.target;
  var hintPy = t.py, hintEn = t.en;
  var storyMasked = (t.story || "").split(t.c).join("□");
  var slots = t.comp.map(function (c) {
    var got = GM.placed.filter(function (p) { return p.c === c.c; })[0];
    return '<div class="slot' + (got ? " filled" : "") + '">' + (got ? esc(got.c) : "＿") + "</div>";
  }).join('<span class="slotplus">+</span>');
  var tray = GM.parts.map(function (p, i) {
    return '<button class="chip' + (p.used ? (p.ok ? " used" : " dead") : "") + '" onclick="ZLK.place(' + i + ')">' + esc(p.c) + "</button>";
  }).join("");
  $("#gameBox").innerHTML =
    '<div class="gm-grid">' +
      '<div class="gm-card">' +
        '<div class="gm-title">工程图纸 · 第 ' + (GM.round || 1) + " 期</div>" +
        '<div class="gm-hint">读音 <b>' + esc(hintPy) + "</b> · 本义 <b>" + esc(hintEn) + "</b></div>" +
        '<p class="gm-story">' + esc(storyMasked.slice(0, 110)) + "…</p>" +
        '<div class="gm-frame">' + slots + '</div><div class="gm-frame-label">↑ 把部件放进梁架：顺序不限，放对自动归位</div>' +
        '<div class="gm-tray">' + tray + '</div>' +
        '<div class="gm-foot"><span>失误 ' + GM.wrong + " 次</span>" +
          (GM.won ? '<span class="gm-won">大师傅！✦</span>' : "") +
          '<button class="btn btn-ghost btn-sm" onclick="ZLK.newGame()">换一字 🔨</button></div>' +
      "</div></div>";
}

/* ================= 营造实拍 ================= */
var PHOTOS = null;
function renderPhotos() {
  if (!PHOTOS) return;
  $("#phGrid").innerHTML = Object.keys(PHOTOS).map(function (k) {
    var p = PHOTOS[k];
    return '<div class="ph-card">' +
      '<img src="' + p.file + '" alt="' + esc(p.label) + '" loading="lazy">' +
      '<div class="ph-body">' +
        '<div class="ph-label"><span class="ph-ch">' + esc(p.ch) + "</span>" + esc(p.label) + "</div>" +
        '<div class="ph-actions"><button class="btn btn-primary btn-sm" onclick="ZLK.go(\'' + esc(p.ch) + '\')">解码此字</button>' +
        '<a class="ph-src" href="' + p.page + '" target="_blank" rel="noopener">图源</a></div>' +
      "</div>" +
      '<div class="ph-credit">' + esc(p.artist || "—") + " · " + esc(p.license) + " · Wikimedia Commons</div>" +
      "</div>";
  }).join("");
}

/* ================= 测验 ================= */
var QUIZ = [], qi = 0, qScore = 0;
function pickQuiz() {
  var arr = KB.chars.map(function (d) { return d.q; }).filter(Boolean);
  for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t2 = arr[i]; arr[i] = arr[j]; arr[j] = t2; }
  QUIZ = arr.slice(0, 10); qi = 0; qScore = 0;
  renderQuiz();
}
function renderQuiz() {
  if (!QUIZ.length) return;
  if (qi >= QUIZ.length) {
    $("#quizBox").innerHTML = '<div style="text-align:center"><div style="font-size:40px;color:var(--cinnabar)">' + qScore + " / " + QUIZ.length + '</div><p style="font-family:var(--sans);color:var(--ink2);margin:10px 0 18px">' + (lang === "zh" ? "答对了" : "Correct:") + " " + qScore + '</p><button class="btn btn-primary btn-sm" onclick="ZLK.retryQuiz()">' + t("qz-retry") + "</button></div>";
    return;
  }
  var q = QUIZ[qi];
  $("#quizBox").innerHTML = '<div class="qz-head"><span>' + (qi + 1) + " / " + QUIZ.length + '</span><span>' + t("qz-score") + ": " + qScore + "</span></div>" +
    '<div class="qz-title">' + esc(q.a) + '</div><div>' + q.o.map(function (o, i) {
      return '<button class="qz-opt" onclick="ZLK.ans(' + i + ',this)">' + esc(o) + "</button>";
    }).join("") + '</div><div class="qz-exp" id="qzExp2"></div>';
}
function ans(i, el) {
  var q = QUIZ[qi];
  var opts = el.parentNode.querySelectorAll(".qz-opt");
  opts.forEach(function (o) { o.disabled = true; });
  opts[q.r].classList.add("right");
  if (i === q.r) { qScore++; }
  else { el.classList.add("wrong"); }
  $("#qzExp2").innerHTML = esc(q.exp) + ' <button class="btn btn-ghost btn-sm" style="margin-left:10px" onclick="ZLK.nextQ()">' + t("qz-next") + "</button>";
}

/* ================= 密钥弹窗 ================= */
function openModal() {
  $("#keyInput").value = getKey();
  $("#modelSel").value = getModel();
  $("#mask").classList.remove("hidden");
  $("#modal").classList.remove("hidden");
}
function closeModal() { $("#mask").classList.add("hidden"); $("#modal").classList.add("hidden"); }

/* ================= 轮播 ================= */
function heroRotate() {
  if (!KB.chars.length) return;
  var i = 0;
  var order = ["栋", "桥", "宇", "庭", "亭", "檐", "户", "家"];
  setInterval(function () {
    if (document.hidden) return;
    var pick = KB.chars.find(function (d) { return d.c === order[i % order.length]; }) || KB.chars[i % KB.chars.length];
    i++;
    var el = $("#heroChar");
    el.style.opacity = 0;
    setTimeout(function () {
      el.textContent = pick.c;
      $("#heroPi").textContent = pick.py;
      $("#heroEn").textContent = pick.en;
      el.style.opacity = 1;
    }, 350);
  }, 2800);
}

/* ================= 启动 ================= */
function init() {
  if (window.__STATIC_DATA__) {
    var sd = window.__STATIC_DATA__;
    if (sd.kb && sd.kb.chars) {
      KB = sd.kb;
      $("#statKb").textContent = KB.chars.length;
      renderVols(); renderGrid(); pickQuiz(); heroRotate(); initDaily(); newGame(); newMem();
    }
    if (sd.graph) GRAPH = sd.graph;
    if (sd.photos) { PHOTOS = sd.photos; renderPhotos(); }
  } else fetch("/api/kb").then(function (r) { return r.json(); }).then(function (j) {
    if (j.ok) {
      KB = j.kb;
      $("#statKb").textContent = KB.chars.length;
      renderVols(); renderGrid(); pickQuiz(); heroRotate(); initDaily(); newGame(); newMem();
    }
  }).catch(function () { toast("知识库加载失败"); });
  if (!window.__STATIC_DATA__) fetch("/api/photos").then(function (r) { return r.json(); }).then(function (j) { if (j.ok) { PHOTOS = j.photos; renderPhotos(); } }).catch(function () {});
  $("#mingGo").addEventListener("click", genMing);
  $("#mingInput").addEventListener("keydown", function (e) { if (e.key === "Enter") genMing(); });
  $("#mingSave").addEventListener("click", mingSave);

  $("#heroGo").addEventListener("click", function () { decode($("#heroInput").value); });
  $("#heroInput").addEventListener("keydown", function (e) { if (e.key === "Enter") decode(e.target.value); });
  var quick = ["栋", "桥", "宇", "亭", "门"];
  $("#heroQuick").innerHTML = (lang === "zh" ? "试试：" : "Try: ") + quick.map(function (c) {
    return "<span onclick=\"ZLK.go('" + c + "')\">" + c + "</span>";
  }).join("");
  $("#langBtn").addEventListener("click", function () { lang = lang === "zh" ? "en" : "zh"; applyLang(); refreshKeyBtn(); });
  $("#keyBtn").addEventListener("click", openModal);
  $("#mdClose").addEventListener("click", closeModal);
  $("#mask").addEventListener("click", closeModal);
  $("#keySave").addEventListener("click", function () {
    var v = $("#keyInput").value.trim();
    if (v) localStorage.setItem("zlqk_key", v); else localStorage.removeItem("zlqk_key");
    localStorage.setItem("zlqk_model", $("#modelSel").value);
    refreshKeyBtn(); closeModal();
    toast(lang === "zh" ? "已保存到本地浏览器" : "Saved in this browser");
  });
  $("#keyClear").addEventListener("click", function () {
    localStorage.removeItem("zlqk_key"); $("#keyInput").value = ""; refreshKeyBtn();
    toast(lang === "zh" ? "已清除" : "Cleared");
  });
  refreshKeyBtn();
  csInit();
  if (!window.__STATIC_DATA__) fetch("/api/graph").then(function (r) { return r.json(); }).then(function (j) { if (j.ok) GRAPH = j; }).catch(function () {});
  $("#netBtn").addEventListener("click", openNet);
  $("#netClose").addEventListener("click", closeNet);
  $("#netMask").addEventListener("click", closeNet);
  $("#camBtn").addEventListener("click", visionPick);
  $("#camFile").addEventListener("change", function (e) { visionRun(e.target.files[0]); e.target.value = ""; });
  $("#handBtn").addEventListener("click", handOpen);
  $("#handX").addEventListener("click", handClose);
  $("#handMask").addEventListener("click", handClose);
  $("#handClear").addEventListener("click", handClear);
  $("#handGo").addEventListener("click", handGo);
  $("#memNew").addEventListener("click", newMem);
}

window.ZLK = {
  go: function (c) { decode(c); },
  tab: function (k) { activeTab = k; if (k !== "chat") chatHist = []; renderTabs(); },
  setVol: function (v) { curVol = v; renderVols(); renderGrid(); },
  enhance: enhance, ask: ask, exportCard: exportCard,
  keyAsk: function (e) { if (e.key === "Enter") ask(); },
  csAsk: function (s) { csSend(s); },
  place: placePart, newGame: newGame, genMing: genMing, mingSave: mingSave,
  setL1: function (v) { localStorage.setItem("zlqk_l1", v); if (cur) renderTabs(); },
  flip: flipMem, newMem: newMem,
  ans: ans, nextQ: function () { qi++; renderQuiz(); }, retryQuiz: pickQuiz,
  ansQ: function (i, el) {
    var q = cur && cur.quiz; if (!q) return;
    var opts = el.parentNode.querySelectorAll(".qz-opt");
    opts.forEach(function (o) { o.disabled = true; });
    opts[q.r].classList.add("right");
    if (i !== q.r) el.classList.add("wrong");
    $("#qzExp").textContent = q.exp || "";
  }
};

document.addEventListener("DOMContentLoaded", init);
})();
