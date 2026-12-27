#!/usr/bin/env node
// 工具链第一件的尺子：tools/hmyr.mjs 能不能不靠「站在语言仓库里」就把 hello.hmoca 跑对。
//
// 这一份量的是「脱开仓库路径」那半句，不是整个 tooling 目标：工具链还有打包、清单、
// 发布、检查一整批没搬，那些的尺子以后各自立。借不到运行时按这一侧的老规矩 skip 并以
// 0 退出 —— 一个红了几天就没人看的判据等于没有（见 tools/first-program.mjs）。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { 找运行时 } from "./runtime.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 入口 = path.join(ROOT, "tools", "hmyr.mjs");
const 程序 = path.join(ROOT, "hello.hmoca");
const 想要 = "緋凰·恋語 ready: 14";
const 临 = path.join(os.tmpdir(), "hiren-tooling-" + process.pid);
fs.rmSync(临, { recursive: true, force: true });
fs.mkdirSync(临, { recursive: true });

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("pass  " + label); }
  else { failed++; console.log("FAIL  " + label + (detail ? "  " + detail : "")); }
};
const 跑 = (args, env = process.env) => spawnSync(process.execPath, [入口, ...args], { encoding: "utf8", cwd: 临, env });

const 找到 = 找运行时();
if (!找到.found) {
  console.log("skip  no HMYR runtime found, so this judge cannot run here");
  for (const t of 找到.tried) console.log("      tried " + t);
  console.log("      " + 找到.hint);
  process.exit(0);
}

// --where：找到哪一份、从哪一条路找到的。cwd 是临时目录，证明它不靠当前目录。
{
  const r = 跑(["--where"]);
  const 文 = String(r.stdout || "");
  ok("--where 退出 0", r.status === 0, "status=" + r.status + " stderr=" + JSON.stringify(String(r.stderr || "").slice(0, 200)));
  ok("--where 列出 runtime 一行", /^runtime  \S/m.test(文), JSON.stringify(文));
  ok("--where 写明来源", /^source   \S/m.test(文) && 文.includes(找到.source), JSON.stringify(文));
}

// 解释那一条：从临时目录出发，hello.hmoca 用绝对路径传进去。
{
  const r = 跑([程序]);
  const 行 = String(r.stdout || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  ok("从仓库外的 cwd 跑 hello.hmoca 退出 0", r.status === 0, "status=" + r.status + " stderr=" + JSON.stringify(String(r.stderr || "").slice(0, 200)));
  ok("第一行是 hello.hmoca 要打的那句", 行[0] === 想要, JSON.stringify(行.slice(0, 3)));
  ok("解释那条路带回返回值 0", 行[1] === "0", JSON.stringify(行.slice(0, 3)));
}

// 编译那一条：只打那一句。
{
  const r = 跑(["--compile", 程序]);
  ok("--compile 退出 0", r.status === 0, "status=" + r.status + " stderr=" + JSON.stringify(String(r.stderr || "").slice(0, 200)));
  ok("--compile 只打那一句", String(r.stdout || "").trim() === 想要, JSON.stringify(String(r.stdout || "").trim()));
}

// HMYR_RUNTIME 是显式的：给对了就走它，给错了就该说错，不能悄悄落回别的候选。
{
  const 对 = 找到.kind === "node" ? 找到.args[0] : 找到.command;
  const r = 跑(["--where"], { ...process.env, HMYR_RUNTIME: 对 });
  ok("HMYR_RUNTIME 给对了就写在 source 里", r.status === 0 && /^source   HMYR_RUNTIME/m.test(String(r.stdout || "")),
     "status=" + r.status + " out=" + JSON.stringify(String(r.stdout || "")));

  const 错 = 跑(["--where"], { ...process.env, HMYR_RUNTIME: path.join(临, "不存在.mjs") });
  ok("HMYR_RUNTIME 给错了退出 2 并说文件不在", 错.status === 2 && /does not exist/.test(String(错.stderr || "")),
     "status=" + 错.status + " err=" + JSON.stringify(String(错.stderr || "").slice(0, 200)));
}

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
