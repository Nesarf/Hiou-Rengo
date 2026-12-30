// 本地模型建议探针的判据：一行文本 → 意图与槽位候选；只建议不执行，缺席会降级。
//
// 覆盖：
//   一、--help 给出用法并以 0 退出；没给文本时给出用法并以 2 退出；
//   二、正常建议：模型行带摘要/参数/量化，建议行与槽位正确，说明写明未执行；
//       请求里 format=json、stream=false、temperature=0、用户文本原样，且只碰了 tags 与 chat；
//   三、注册表与零模型侧一致：意图表与 lib/nl_core.hmoca 的 NL_命令 逐对一致；
//       意图=测试 被采纳，意图=检查 被拒；
//   四、不合约定时不采纳并降级：非 JSON、注册表外命令、意图与命令不对应；
//   五、模型不在清单里（不发 chat）与服务没在跑：不可用、降级、退出 0；
//   六、经开发机 Myon 宿主接入（借不到运行时跳过）：已识别的寒暄不问模型；未识别时先打印
//       建议再打印零模型未识别块（建议不执行）；模型缺席不拦应答；不传 --模型 不请求；
//   另：本机 Ollama 若在跑且默认模型在清单里，多打一行 live 读数（不算判据）。
//
// 为什么要异步起子进程：假服务就住在这一趟里。spawnSync 会把事件循环堵住，
// 子进程来请求时服务答不上，于是每一趟都等到 120 秒超时（实测撞过一次）。
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 工具 = path.join(ROOT, "tools", "model-suggest.mjs");
const 宿主工具 = path.join(ROOT, "tools", "myon.mjs");
const 运行时入口 = path.join(ROOT, "tools", "hmyr.mjs");
const 零模型注册表 = path.join(ROOT, "lib", "nl_core.hmoca");
const 探针 = await import(pathToFileURL(工具).href);
const 默认模型 = 探针.默认模型;
const 默认宿主 = 探针.默认宿主;

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("  通过  " + label); }
  else { failed++; console.log("  不通过  " + label + (detail ? "  " + detail : "")); }
};
const 跑 = (args) => new Promise((resolve) => {
  const p = spawn(process.execPath, [工具, ...args], {
    cwd: ROOT, stdio: ["ignore", "pipe", "pipe"],
  });
  let 出 = "", 错 = "";
  p.stdout.on("data", (d) => { 出 += String(d); });
  p.stderr.on("data", (d) => { 错 += String(d); });
  const 钟 = setTimeout(() => { try { p.kill(); } catch { /* 已经退了 */ } }, 120000);
  p.on("close", (status) => { clearTimeout(钟); resolve({ status, stdout: 出, stderr: 错 }); });
});
// 宿主接入这一节要把 stdin 喂进去。同样起异步子进程：假服务就在这一趟里，
// 用 spawnSync 会堵住事件循环，宿主来请求假服务时没人应答。
const 跑宿主 = (args, 输入) => new Promise((resolve) => {
  const p = spawn(process.execPath, [宿主工具, ...args], {
    cwd: ROOT, stdio: ["pipe", "pipe", "pipe"],
  });
  let 出 = "", 错 = "";
  p.stdout.on("data", (d) => { 出 += String(d); });
  p.stderr.on("data", (d) => { 错 += String(d); });
  const 钟 = setTimeout(() => { try { p.kill(); } catch { /* 已经退了 */ } }, 120000);
  p.on("close", (status) => { clearTimeout(钟); resolve({ status, stdout: 出, stderr: 错 }); });
  p.stdin.end(String(输入));
});

let 模式 = "ok";
let 请求们 = [];
// 模型信息与建议们都是假服务的夹具：清单响应与模型输出是编好的，只用来量工具
// 怎么解释。摘要照本机 qwen2.5:7b 实测清单写，方便对照输出格式；live 段不吃它。
const 模型信息 = {
  name: 默认模型, model: 默认模型,
  digest: "845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e",
  details: { format: "gguf", parameter_size: "7.6B", quantization_level: "Q4_K_M", context_length: 32768 },
};
const 建议们 = {
  ok: { 意图: "列目录", 命令: "list", 槽位: { 路径: "lib" }, 把握: "高" },
  测试意图: { 意图: "测试", 命令: "test", 槽位: { 路径: "lib" }, 把握: "中" },
  错意图: { 意图: "检查", 命令: "test", 槽位: { 路径: "lib" }, 把握: "高" },
  badcmd: { 意图: "删除", 命令: "rm -rf", 槽位: { 路径: "/" }, 把握: "高" },
  mismatch: { 意图: "寒暄", 命令: "delete", 槽位: {}, 把握: "高" },
};
const 服务 = http.createServer((req, res) => {
  let 体 = "";
  req.on("data", (c) => { 体 += c; });
  req.on("end", () => {
    请求们.push({ method: req.method, url: req.url, body: 体 });
    const 回 = (码, 对象) => {
      res.writeHead(码, { "content-type": "application/json" });
      res.end(JSON.stringify(对象));
    };
    if (req.method === "GET" && req.url === "/api/tags") {
      const 册 = 模式 === "missingmodel" ? [{ name: "qwen3:8b", model: "qwen3:8b", digest: "x", details: {} }] : [模型信息];
      回(200, { models: 册 });
      return;
    }
    if (req.method === "POST" && req.url === "/api/chat") {
      let 内容;
      if (模式 === "garbage") 内容 = "这不是约定 JSON，也不带花括号";
      else if (模式 === "badcmd") 内容 = JSON.stringify(建议们.badcmd);
      else if (模式 === "mismatch") 内容 = JSON.stringify(建议们.mismatch);
      else if (模式 === "testintent") 内容 = JSON.stringify(建议们.测试意图);
      else if (模式 === "badintent") 内容 = JSON.stringify(建议们.错意图);
      else 内容 = JSON.stringify(建议们.ok);
      回(200, { model: 默认模型, message: { role: "assistant", content: 内容 }, done: true });
      return;
    }
    回(404, {});
  });
});
await new Promise((r) => 服务.listen(0, "127.0.0.1", r));
const 端口 = 服务.address().port;
const 宿主 = "http://127.0.0.1:" + 端口;

console.log("一、用法与参数");
{
  const 帮 = await 跑(["--help"]);
  const 帮出 = String(帮.stdout || "") + String(帮.stderr || "");
  ok("--help 给出用法并以 0 退出", 帮.status === 0 && 帮出.includes("用法") && 帮出.includes("model-suggest"), 帮出.slice(0, 160));
  const 空 = await 跑([]);
  const 空出 = String(空.stdout || "") + String(空.stderr || "");
  ok("没给文本时给出用法并以 2 退出", 空.status === 2 && 空出.includes("没给文本") && 空出.includes("用法"), "退出 " + 空.status + " " + 空出.slice(0, 120));
}

console.log("二、正常建议：结构化行与请求约定");
{
  模式 = "ok"; 请求们 = [];
  const 果 = await 跑(["--host", 宿主, "--text", "列出 lib 目录"]);
  const 出 = String(果.stdout || "");
  ok("模型行带摘要、参数与量化",
    果.status === 0
      && 出.includes("模型 " + 默认模型)
      && 出.includes("摘要=845dbda0ea48")
      && 出.includes("参数=7.6B")
      && 出.includes("量化=Q4_K_M")
      && 出.includes("格式=gguf"),
    "退出 " + 果.status + " " + 出.slice(0, 220));
  ok("建议行给出意图、命令、把握与槽位",
    出.includes("模型建议 意图=列目录 命令=list 把握=高")
      && 出.includes("模型槽位 路径=lib"),
    出.slice(0, 220));
  ok("说明写明未执行、执行归零模型路径",
    出.includes("说明 候选解释，未执行")
      && 出.includes("零模型注册表"),
    出.slice(-160));
  ok("只请求了 tags 与 chat 两处",
    请求们.length === 2
      && 请求们.some((r) => r.method === "GET" && r.url === "/api/tags")
      && 请求们.some((r) => r.method === "POST" && r.url === "/api/chat"),
    JSON.stringify(请求们.map((r) => r.method + " " + r.url)));
  const 聊 = 请求们.find((r) => r.url === "/api/chat");
  let 体 = null;
  try { 体 = JSON.parse(聊.body); } catch { /* 留给下面判红 */ }
  ok("请求约定：format=json、stream=false、temperature=0、文本原样",
    聊 && 体 && 体.format === "json" && 体.stream === false
      && 体.options && 体.options.temperature === 0
      && Array.isArray(体.messages)
      && 体.messages.some((m) => m.role === "user" && m.content === "列出 lib 目录"),
    聊 ? String(聊.body).slice(0, 200) : "没有 chat 请求");
}

console.log("三、注册表与零模型侧一致");
{
  const 源 = fs.readFileSync(零模型注册表, "utf8");
  const 对子 = [...源.matchAll(/若 意图 == "([^"]+)" \{ 返回 "([^"]+)" \}/g)].map((m) => [m[1], m[2]]);
  const 零模型表 = Object.fromEntries(对子);
  // 「未识别 → 未登记」是零模型 NL_命令 的兜底（最后 return "未登记"），不是显式一支；
  // 所以七对比七对，兜底单独验。
  const 探针键 = Object.keys(探针.意图命令).filter((k) => k !== "未识别").sort();
  const 零模型键 = Object.keys(零模型表).sort();
  ok("七个意图与命令逐对一致",
     对子.length === 7
      && JSON.stringify(探针键) === JSON.stringify(零模型键)
      && 探针键.every((k) => 探针.意图命令[k] === 零模型表[k])
      && 探针.意图命令["未识别"] === "未登记"
      && 源.includes('返回 "未登记"'),
     "nl_core " + JSON.stringify(零模型表) + " / 探针 " + JSON.stringify(探针.意图命令));

  模式 = "testintent"; 请求们 = [];
  const 测 = await 跑(["--host", 宿主, "--text", "测试 lib 目录"]);
  const 测出 = String(测.stdout || "");
  ok("意图=测试 被采纳且命令为 test",
     测.status === 0 && 测出.includes("模型建议 意图=测试 命令=test 把握=中") && 测出.includes("模型槽位 路径=lib"),
     测出.slice(0, 220));

  模式 = "badintent"; 请求们 = [];
  const 错 = await 跑(["--host", 宿主, "--text", "检查 lib 目录"]);
  const 错出 = String(错.stdout || "");
  ok("意图=检查 不在注册表里，被拒并降级",
     错.status === 0 && 错出.includes("意图不在注册表里") && 错出.includes("降级 零模型路径照常"),
     错出.slice(-220));
}

console.log("四、不合约定时不采纳并降级");
{
  模式 = "garbage"; 请求们 = [];
  const 果 = await 跑(["--host", 宿主, "--text", "列一下"]);
  const 出 = String(果.stdout || "");
  ok("不是约定 JSON：不采纳、降级、退出 0",
    果.status === 0 && 出.includes("模型建议 不采纳") && 出.includes("降级 零模型路径照常"), 出.slice(-220));

  模式 = "badcmd"; 请求们 = [];
  const 坏 = await 跑(["--host", 宿主, "--text", "删掉根目录"]);
  const 坏出 = String(坏.stdout || "");
  ok("注册表外的命令：不采纳、降级、退出 0",
    坏.status === 0 && 坏出.includes("命令不在注册表里") && 坏出.includes("降级 零模型路径照常"), 坏出.slice(-220));

  模式 = "mismatch"; 请求们 = [];
  const 错 = await 跑(["--host", 宿主, "--text", "早啊~"]);
  const 错出 = String(错.stdout || "");
  ok("意图与命令不对应：不采纳、降级、退出 0",
    错.status === 0 && 错出.includes("意图与命令不对应") && 错出.includes("降级 零模型路径照常"), 错出.slice(-220));
}

console.log("五、经开发机 Myon 宿主接入（运行时借不到就跳过）");
{
  const 查 = spawnSync(process.execPath, [运行时入口, "--where"], { cwd: ROOT, encoding: "utf8" });
  const 就位 = 查.status === 0 && /runtime\s+/.test(String(查.stdout || ""));
  if (!就位) {
    console.log("  跳过  借不到 HMYR 运行时（tools/hmyr.mjs --where 不成立），宿主接入这一节不判");
  } else {
    const 宿主参数 = ["--时", "8", "--年", "2026", "--月", "12", "--日", "28", "--源", "kbd-1"];
    const 带模 = [...宿主参数, "--模型", 默认模型, "--模型宿主", 宿主];

    模式 = "ok"; 请求们 = [];
    const 寒 = await 跑宿主(带模, "早啊~\n");
    const 寒出 = String(寒.stdout || "");
    ok("已识别的寒暄不问模型，零模型块照常",
       寒.status === 0
         && 寒出.includes("意图 寒暄")
         && 寒出.includes("命令 greet")
         && !寒出.includes("模型建议")
         && !寒出.includes("模型 " + 默认模型)
         && 请求们.length === 0,
       "退出 " + 寒.status + " 请求数 " + 请求们.length + " " + 寒出.slice(0, 200));

    模式 = "ok"; 请求们 = [];
    const 未 = await 跑宿主(带模, "echo hello world\n");
    const 未出 = String(未.stdout || "");
    const 议位 = 未出.indexOf("模型建议 意图=列目录 命令=list 把握=高");
    const 块位 = 未出.indexOf("意图 未识别");
    ok("未识别：先打印模型建议候选再打印零模型块，建议未执行",
       未.status === 0
         && 议位 >= 0 && 块位 > 议位
         && 未出.includes("模型槽位 路径=lib")
         && 未出.includes("说明 候选解释，未执行")
         && 未出.includes("命令 未登记")
         && 未出.includes("myon> echo hello world")
         && 请求们.length === 2
         && 请求们.some((r) => r.url === "/api/chat"),
       "退出 " + 未.status + " 请求数 " + 请求们.length + " " + 未出.slice(0, 260));

    模式 = "missingmodel"; 请求们 = [];
    const 失 = await 跑宿主(带模, "echo hello world\n");
    const 失出 = String(失.stdout || "");
    const 警位 = 失出.indexOf("模型建议 不可用");
    const 失块位 = 失出.indexOf("意图 未识别");
    ok("模型缺席：只多一行不可用与降级，未识别块照常",
       失.status === 0
         && 警位 >= 0 && 失块位 > 警位
         && 失出.includes("降级 零模型路径照常")
         && 失出.includes("命令 未登记")
         && !请求们.some((r) => r.url === "/api/chat"),
       "退出 " + 失.status + " " + 失出.slice(0, 260));

    模式 = "ok"; 请求们 = [];
    const 关 = await 跑宿主(宿主参数, "echo hello world\n");
    const 关出 = String(关.stdout || "");
    ok("不传 --模型 时不请求模型，默认关闭",
       关.status === 0
         && !关出.includes("模型建议")
         && 关出.includes("意图 未识别")
         && 请求们.length === 0,
       "退出 " + 关.status + " 请求数 " + 请求们.length + " " + 关出.slice(0, 200));
  }
}

console.log("六、模型缺席与服务不在");
{
  模式 = "missingmodel"; 请求们 = [];
  const 缺 = await 跑(["--host", 宿主, "--text", "列出 lib 目录"]);
  const 缺出 = String(缺.stdout || "");
  ok("模型不在清单里：不可用、降级、退出 0，且没发 chat",
    缺.status === 0 && 缺出.includes("模型建议 不可用") && 缺出.includes("降级 零模型路径照常")
      && !请求们.some((r) => r.url === "/api/chat"),
    缺出.slice(-220));

  await new Promise((r) => 服务.close(r));
  const 断 = await 跑(["--host", 宿主, "--text", "列出 lib 目录"]);
  const 断出 = String(断.stdout || "");
  ok("服务没在跑：不可用、降级、退出 0",
    断.status === 0 && 断出.includes("模型建议 不可用") && 断出.includes("连不上") && 断出.includes("降级 零模型路径照常"),
    断出.slice(-220));
}

console.log("七、live（可选：本机 Ollama 在跑且默认模型在清单里才跑）");
{
  let 在跑 = false;
  try {
    const r = await fetch(默认宿主 + "/api/tags", { signal: AbortSignal.timeout(1500) });
    if (r.ok) {
      const j = await r.json();
      在跑 = Array.isArray(j.models) && j.models.some((m) => m && (m.name === 默认模型 || m.model === 默认模型 || m.name === 默认模型 + ":latest"));
    }
  } catch { /* 没在跑就跳过 */ }
  if (!在跑) {
    console.log("  跳过  本机 Ollama 没在跑或清单里没有 " + 默认模型 + "（先起本机服务后重跑即可）");
  } else {
    const 真 = await 跑(["--text", "列出 lib 目录"]);
    const 真出 = String(真.stdout || "").trim().split("\n").slice(0, 4).join(" / ");
    console.log("  live  " + 真出);
  }
}

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
