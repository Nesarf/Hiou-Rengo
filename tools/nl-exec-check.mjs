// 模型候选受控执行的判据：候选必须过注册表、效果与权限三关才执行。
//
// 覆盖：
//   一、政策表与零模型注册表、HIREN 入口的效果声明对得上；
//   二、直接调 候选转执行：效果不足、权限不足、槽位缺失/多余/换行/空白、未登记命令、
//       意图命令不对应、槽位里夹触发词（探针抓出来）都拒绝且不落盘；
//   三、经开发机 Myon 宿主 + 假模型服务：--模型执行 时只读命令真执行、结果块替换原句
//       未识别块；写/删要 --允许；不带 --模型执行 时仍只建议不执行；--允许 只认 写/删。
//
// 假服务住在本进程，所以子进程一律异步起（spawnSync 会堵住事件循环，模型请求就没人答了）。
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 宿主工具 = path.join(ROOT, "tools", "myon.mjs");
const 政策模块 = await import(pathToFileURL(path.join(ROOT, "tools", "nl-candidate.mjs")).href);
const { 候选转执行, 命令政策 } = 政策模块;

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("  通过  " + label); }
  else { failed++; console.log("  不通过  " + label + (detail ? "  " + detail : "")); }
};

const 临 = fs.mkdtempSync(path.join(os.tmpdir(), "hmyr-nlexec-"));
fs.mkdirSync(path.join(临, "sample"));
fs.writeFileSync(path.join(临, "note.txt"), "hello\nworld", "utf8");
fs.writeFileSync(path.join(临, "sample", "alpha.txt"), "a", "utf8");
fs.writeFileSync(path.join(临, "sample", "beta.txt"), "b", "utf8");
const 读 = (名) => (fs.existsSync(path.join(临, 名)) ? fs.readFileSync(path.join(临, 名), "utf8") : null);
const 在 = (名) => fs.existsSync(path.join(临, 名));

console.log("一、政策表与零模型注册表、效果声明");
{
  const 源 = fs.readFileSync(path.join(ROOT, "lib", "nl_core.hmoca"), "utf8");
  const 对子 = [...源.matchAll(/若 意图 == "([^"]+)" \{ 返回 "([^"]+)" \}/g)].map((m) => [m[1], m[2]]);
  const 零模型表 = Object.fromEntries(对子);
  const 政策意图 = Object.fromEntries(Object.entries(命令政策).map(([k, v]) => [k, v.意图]));
  const 零模型命令到意图 = Object.fromEntries(Object.entries(零模型表).map(([a, b]) => [b, a]));
  ok("七条命令与 NL_命令 逐对一致",
      Object.keys(命令政策).length === 7
        && JSON.stringify(对象排序(政策意图)) === JSON.stringify(对象排序(零模型命令到意图)),
     JSON.stringify(政策意图) + " / " + JSON.stringify(零模型命令到意图));
  ok("效果与权限政策：只读五条、写要写、删要删",
      命令政策.greet.效果 === "无" && 命令政策.greet.权限 === "只读"
        && 命令政策.plot.效果 === "无" && 命令政策.plot.权限 === "只读"
        && 命令政策.list.效果 === "file" && 命令政策.list.权限 === "只读"
        && 命令政策.read.效果 === "file" && 命令政策.read.权限 === "只读"
        && 命令政策.test.效果 === "file" && 命令政策.test.权限 === "只读"
        && 命令政策.write.效果 === "file" && 命令政策.write.权限 === "写"
        && 命令政策.delete.效果 === "file" && 命令政策.delete.权限 === "删");
  const nl = fs.readFileSync(path.join(ROOT, "lib", "nl.hmoca"), "utf8");
  const 壳 = fs.readFileSync(path.join(ROOT, "lib", "myon.hmoca"), "utf8");
  ok("效果声明仍在：NL_处理 与两个入口都声明 file",
      源.includes("公开 函数 NL_处理(") && 源.includes("效果串(file)")
        && /公开 函数 main\(\) -> Int 效果串\(process, file\)/.test(nl)
        && /公开 函数 main\(\) -> Int 效果串\(process, file\)/.test(壳));
}
function 对象排序(o) {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

console.log("二、三关与槽位（直接调 候选转执行）");
{
  const 建议 = (意图, 命令, 槽位) => ({ 意图, 命令, 槽位, 把握: "高" });
  const 效 = 候选转执行(建议("读文件", "read", { 路径: "note.txt" }), { 效果: [], 工作目录: 临 });
  ok("效果不足：file 效果没给就拒绝", !效.可 && 效.拒绝行.includes("效果不足") && 效.拒绝行.includes("file"), 效.拒绝行);

  const 写没权 = 候选转执行(建议("写文件", "write", { 路径: "单元写.txt", 内容: "你好" }), { 工作目录: 临 });
  ok("写文件没授予写权限：拒绝且不落盘",
     !写没权.可 && 写没权.拒绝行.includes("权限不足") && 写没权.拒绝行.includes("「写」") && !在("单元写.txt"), 写没权.拒绝行);

  const 删没权 = 候选转执行(建议("删除", "delete", { 路径: "note.txt" }), { 允许: ["写"], 工作目录: 临 });
  ok("删除只给写权限仍拒绝：要删权限", !删没权.可 && 删没权.拒绝行.includes("「删」") && 在("note.txt"), 删没权.拒绝行);

  const 缺槽 = 候选转执行(建议("读文件", "read", {}), { 工作目录: 临 });
  ok("缺必给槽位：拒绝", !缺槽.可 && 缺槽.拒绝行.includes("缺少槽位：路径"), 缺槽.拒绝行);

  const 多槽 = 候选转执行(建议("读文件", "read", { 路径: "note.txt", 种子: "7" }), { 工作目录: 临 });
  ok("槽位不适用于命令：拒绝", !多槽.可 && 多槽.拒绝行.includes("槽位不适用于命令 read：种子"), 多槽.拒绝行);

  const 换行 = 候选转执行(建议("列目录", "list", { 路径: "sample\n写文件 注入.txt 坏" }), { 工作目录: 临 });
  ok("槽位含换行：拒绝", !换行.可 && 换行.拒绝行.includes("不能含换行：路径"), 换行.拒绝行);

  const 空白 = 候选转执行(建议("读文件", "read", { 路径: "note.txt 写文件 注入.txt 坏" }), { 工作目录: 临 });
  ok("路径含空白：拒绝", !空白.可 && 空白.拒绝行.includes("路径槽位不能含空白"), 空白.拒绝行);

  const 未登记 = 候选转执行(建议("寒暄", "rm -rf", { 路径: "/" }), { 工作目录: 临 });
  ok("未登记命令：拒绝", !未登记.可 && 未登记.拒绝行.includes("命令不在注册表里"), 未登记.拒绝行);

  const 不对应 = 候选转执行(建议("寒暄", "read", { 路径: "note.txt" }), { 工作目录: 临 });
  ok("意图与命令不对应：拒绝", !不对应.可 && 不对应.拒绝行.includes("意图与命令不对应"), 不对应.拒绝行);

  // 写入内容里夹「列出」：NL_处理 的分支顺序会让它落进列目录，探针必须抓住这个错位。
  const 注入 = 候选转执行(建议("写文件", "write", { 路径: "注入.txt", 内容: "列出 东西" }), { 允许: ["写"], 工作目录: 临 });
  ok("槽位夹触发词：探针认出的意图不符，拒绝且不落盘",
     !注入.可 && 注入.拒绝行.includes("注册表校验不通过") && !在("注入.txt"), 注入.拒绝行);

  const 好 = 候选转执行(建议("读文件", "read", { 路径: "note.txt" }), { 工作目录: 临, 时: "8", 年: "2026", 月: "12", 日: "28" });
  ok("只读命令过三关后执行，结果块带原句该有的内容",
     好.可 && 好.检查行.includes("意图=读文件 命令=read 效果=file 权限=只读（默认）")
       && 好.输入 === "读文件 note.txt" && 好.码 === 0
       && 好.文.includes("意图 读文件") && 好.文.includes("命令 read") && 好.文.includes("内容") && 好.文.includes("hello"),
     好.可 ? 好.检查行 + " / " + 好.输入 : 好.拒绝行);
}

// 假模型服务：按用户文本回一份编好的候选，供宿主那一节用。
const 模型信息 = {
  name: "qwen2.5:7b", model: "qwen2.5:7b",
  digest: "845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e",
  details: { format: "gguf", parameter_size: "7.6B", quantization_level: "Q4_K_M" },
};
const 建议表 = {
  "echo list-sample": { 意图: "列目录", 命令: "list", 槽位: { 路径: "sample" }, 把握: "高" },
  "echo read-note": { 意图: "读文件", 命令: "read", 槽位: { 路径: "note.txt" }, 把握: "高" },
  "echo test-note": { 意图: "测试", 命令: "test", 槽位: { 路径: "note.txt" }, 把握: "中" },
  "echo plot-line": { 意图: "绘图", 命令: "plot", 槽位: { 表达式: "x+1" }, 把握: "中" },
  "echo say-hi": { 意图: "寒暄", 命令: "greet", 槽位: {}, 把握: "高" },
  "echo write-out": { 意图: "写文件", 命令: "write", 槽位: { 路径: "out.txt", 内容: "你好" }, 把握: "高" },
  "echo write-existing": { 意图: "写文件", 命令: "write", 槽位: { 路径: "note.txt", 内容: "改掉" }, 把握: "中" },
  "echo delete-out": { 意图: "删除", 命令: "delete", 槽位: { 路径: "out.txt" }, 把握: "高" },
  "echo inject-write": { 意图: "写文件", 命令: "write", 槽位: { 路径: "注入.txt", 内容: "列出 东西" }, 把握: "中" },
  "echo path-guard": { 意图: "读文件", 命令: "read", 槽位: { 路径: "../secret.txt" }, 把握: "中" },
  "echo missing-slot": { 意图: "读文件", 命令: "read", 槽位: {}, 把握: "低" },
  "echo extra-slot": { 意图: "读文件", 命令: "read", 槽位: { 路径: "note.txt", 种子: "7" }, 把握: "低" },
};
let 请求们 = [];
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
      回(200, { models: [模型信息] });
      return;
    }
    if (req.method === "POST" && req.url === "/api/chat") {
      let 用户 = "";
      try {
        const 请 = JSON.parse(体);
        const 消 = (请.messages || []).filter((m) => m.role === "user");
        用户 = 消.length ? String(消[消.length - 1].content) : "";
      } catch { /* 下面按表外处理 */ }
      const 议 = 建议表[用户] || { 意图: "未识别", 命令: "未登记", 槽位: {}, 把握: "低" };
      回(200, { model: "qwen2.5:7b", message: { role: "assistant", content: JSON.stringify(议) }, done: true });
      return;
    }
    回(404, {});
  });
});
await new Promise((r) => 服务.listen(0, "127.0.0.1", r));
const 宿主 = "http://127.0.0.1:" + 服务.address().port;

const 跑宿主 = (args, 输入, cwd = 临) => new Promise((resolve) => {
  const p = spawn(process.execPath, [宿主工具, ...args], {
    cwd, stdio: ["pipe", "pipe", "pipe"],
  });
  let 出 = "", 错 = "";
  p.stdout.on("data", (d) => { 出 += String(d); });
  p.stderr.on("data", (d) => { 错 += String(d); });
  const 钟 = setTimeout(() => { try { p.kill(); } catch { /* 已经退了 */ } }, 180000);
  p.on("close", (status) => { clearTimeout(钟); resolve({ status, stdout: 出, stderr: 错 }); });
  p.stdin.end(String(输入));
});
const 段 = (出, 输入) => {
  const 标 = "myon> " + 输入 + "\n";
  const i = 出.indexOf(标);
  if (i < 0) return "";
  const 余 = 出.slice(i + 标.length);
  const j = 余.indexOf("\nmyon> ");
  return j < 0 ? 余 : 余.slice(0, j);
};
const 公共参 = ["--时", "8", "--年", "2026", "--月", "12", "--日", "28", "--源", "kbd-1",
  "--模型", "qwen2.5:7b", "--模型宿主", 宿主];

console.log("三、经开发机 Myon 宿主：只读命令真执行");
{
  const 行们 = ["echo list-sample", "echo read-note", "echo test-note", "echo plot-line", "echo say-hi"];
  const 果 = await 跑宿主([...公共参, "--模型执行"], 行们.join("\n") + "\n");
  const 出 = String(果.stdout || "");
  ok("整趟退出 0，五行都收到回答", 果.status === 0, "退出 " + 果.status + " " + String(果.stderr || "").slice(0, 160));
  const 列 = 段(出, "echo list-sample");
  ok("list：过三关后执行出 sample 的两项（不再是未识别块）",
     列.includes("模型建议 意图=列目录 命令=list 把握=高")
       && 列.includes("执行检查 通过 意图=列目录 命令=list 效果=file 权限=只读（默认）")
       && 列.includes("执行输入 列出 sample 目录")
       && 列.includes("意图 列目录") && 列.includes("数量 2")
       && 列.includes("条目 alpha.txt 文件") && 列.includes("条目 beta.txt 文件")
       && !列.includes("意图 未识别"),
     列.slice(0, 360));
  const 读行 = 段(出, "echo read-note");
  ok("read：执行后给出文件内容",
     读行.includes("执行检查 通过 意图=读文件 命令=read 效果=file 权限=只读（默认）")
       && 读行.includes("执行输入 读文件 note.txt")
       && 读行.includes("意图 读文件") && 读行.includes("行数 2") && 读行.includes("hello") && 读行.includes("world")
       && !读行.includes("意图 未识别"),
     读行.slice(0, 360));
  const 测行 = 段(出, "echo test-note");
  ok("test：执行后给出类型与字节",
     测行.includes("执行输入 测试 note.txt") && 测行.includes("意图 测试") && 测行.includes("类型 文件")
       && 测行.includes("字节 11") && !测行.includes("意图 未识别"),
     测行.slice(0, 320));
  const 图行 = 段(出, "echo plot-line");
  ok("plot：执行后给出表达式与图",
     图行.includes("执行输入 渲染一个x+1的图像") && 图行.includes("意图 绘图") && 图行.includes("表达式 x+1")
       && 图行.includes("采样 61") && !图行.includes("意图 未识别"),
     图行.slice(0, 320));
  const 寒行 = 段(出, "echo say-hi");
  ok("greet：执行后给出寒暄块",
     寒行.includes("执行输入 早啊~") && 寒行.includes("意图 寒暄") && 寒行.includes("命令 greet")
       && 寒行.includes("Kohane ") && !寒行.includes("意图 未识别"),
     寒行.slice(0, 320));
  ok("五条只读命令各问模型一次（tags 与 chat，共 10 请求）",
     请求们.length === 10, "请求数 " + 请求们.length);
}

console.log("四、写与删：权限没给就拒绝，给了才执行");
{
  // 先准备一份 out.txt 给后面删；只给「写」权限，删除应当仍被拒。
  请求们 = [];
  const 写行们 = ["echo write-out", "echo write-existing", "echo delete-out", "echo inject-write"];
  const 写果 = await 跑宿主([...公共参, "--模型执行", "--允许", "写"], 写行们.join("\n") + "\n");
  const 写出 = String(写果.stdout || "");
  ok("带 --允许 写 整趟退出 0", 写果.status === 0, "退出 " + 写果.status);

  const 新写 = 段(写出, "echo write-out");
  ok("write：给了写权限后执行并落盘",
     新写.includes("执行检查 通过 意图=写文件 命令=write 效果=file 权限=写（--允许 写）")
       && 新写.includes("执行输入 写文件 out.txt 你好")
       && 新写.includes("意图 写文件") && 新写.includes("模式 新建") && 新写.includes("字数 2")
       && !新写.includes("意图 未识别") && 读("out.txt") === "你好",
     新写.slice(0, 320) + " / 盘上 " + JSON.stringify(读("out.txt")));

  const 旧写 = 段(写出, "echo write-existing");
  ok("write 只新建不覆盖：已有文件时零模型入口报错，原文件不动",
     旧写.includes("模式 新建") && 旧写.includes("错误 ") && 读("note.txt") === "hello\nworld",
     旧写.slice(-260) + " / 盘上 " + JSON.stringify(读("note.txt")));

  const 删没 = 段(写出, "echo delete-out");
  ok("delete：只给写权限仍拒绝，文件还在",
     删没.includes("拒绝 权限不足：命令 delete 需要「删」权限") && 删没.includes("说明 候选未执行")
       && 删没.includes("意图 未识别") && 在("out.txt"),
     删没.slice(0, 300));

  const 注 = 段(写出, "echo inject-write");
  ok("注入候选被探针拒绝：不执行、不落盘、原句未识别块照常",
     注.includes("拒绝 注册表校验不通过") && 注.includes("说明 候选未执行")
       && 注.includes("意图 未识别") && !在("注入.txt"),
     注.slice(0, 320));

  // 给「写,删」两个权限，再跑删与路径守卫。
  请求们 = [];
  const 删行们 = ["echo delete-out", "echo path-guard", "echo missing-slot", "echo extra-slot"];
  const 删果 = await 跑宿主([...公共参, "--模型执行", "--允许", "写,删"], 删行们.join("\n") + "\n");
  const 删出 = String(删果.stdout || "");
  const 删真 = 段(删出, "echo delete-out");
  ok("delete：给了删权限后执行并删掉文件",
     删真.includes("执行检查 通过 意图=删除 命令=delete 效果=file 权限=删（--允许 删）")
       && 删真.includes("执行输入 删除 out.txt")
       && 删真.includes("意图 删除") && 删真.includes("Kohane 删掉啦") && !在("out.txt"),
     删真.slice(0, 300));

  const 守 = 段(删出, "echo path-guard");
  ok("路径越界（../）：过探针后仍被零模型入口的路径守卫拒绝，不读内容",
     守.includes("意图 读文件") && 守.includes("错误 ") && !守.includes("内容") && !守.includes("意图 未识别"),
     守.slice(0, 320));

  const 缺 = 段(删出, "echo missing-slot");
  ok("候选缺槽位：宿主拒绝、不执行", 缺.includes("拒绝 缺少槽位：路径") && 缺.includes("意图 未识别"), 缺.slice(0, 260));

  const 多 = 段(删出, "echo extra-slot");
  ok("候选多给槽位：宿主拒绝、不执行", 多.includes("拒绝 槽位不适用于命令 read：种子") && 多.includes("意图 未识别"), 多.slice(0, 260));
}

console.log("五、默认仍只建议；参数与帮助");
{
  // 不写 --模型执行：建议照旧只显示，不执行、不落盘。
  const 果 = await 跑宿主([...公共参], "echo write-out\n");
  const 出 = String(果.stdout || "");
  ok("不传 --模型执行：只打印候选与未执行说明，不落盘",
     果.status === 0 && 出.includes("说明 候选解释，未执行") && 出.includes("意图 未识别")
       && !出.includes("执行检查") && !在("out2.txt") && !在("out.txt"),
     出.slice(0, 340));

  const 坏 = await 跑宿主([...公共参, "--模型执行", "--允许", "删库"], "echo say-hi\n");
  ok("--允许 只认 写 与 删，别的以 2 退出", 坏.status === 2 && String(坏.stderr || "").includes("--允许 只认 写 与 删"),
     "退出 " + 坏.status + " " + String(坏.stderr || "").slice(0, 160));

  const 帮 = spawnSync(process.execPath, [宿主工具, "--help"], { cwd: ROOT, encoding: "utf8" });
  const 帮出 = String(帮.stdout || "");
  ok("--help 列出 --模型执行 与 --允许",
     帮.status === 0 && 帮出.includes("--模型执行") && 帮出.includes("--允许"), 帮出.slice(0, 240));
}

try { fs.rmSync(临, { recursive: true, force: true }); } catch { /* 删不掉就留着 */ }
服务.close();
console.log("");
console.log(passed + " passed, " + failed + " failed");
if (failed) process.exit(1);
