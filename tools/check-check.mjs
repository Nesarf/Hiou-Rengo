#!/usr/bin/env node
// 源码检查的判据：好程序过、坏程序红、目录递归找 .hmoca、不执行程序。
// 借不到运行时按这一侧的老规矩 skip 并以 0 退出。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { 找运行时 } from "./runtime.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 入口 = path.join(ROOT, "tools", "check.mjs");
const 临 = path.join(os.tmpdir(), "hiren-check-" + process.pid);
const 项目 = path.join(临, "project");
fs.rmSync(临, { recursive: true, force: true });
fs.mkdirSync(path.join(项目, "sub"), { recursive: true });

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("pass  " + label); }
  else { failed++; console.log("FAIL  " + label + (detail ? "  " + detail : "")); }
};
const 跑 = (args) => spawnSync(process.execPath, [入口, ...args], { encoding: "utf8", cwd: 临 });

const 运行时 = 找运行时();
if (!运行时.found) {
  console.log("skip  no HMYR runtime found, so this judge cannot run here");
  for (const t of 运行时.tried) console.log("      tried " + t);
  console.log("      " + 运行时.hint);
  process.exit(0);
}

const 好 = path.join(项目, "good.hmoca");
const 坏 = path.join(项目, "sub", "bad.hmoca");
fs.writeFileSync(好, 'fn main() -> Int {\n  print("不应执行" + chr(10))\n  return 0\n}\n');
fs.writeFileSync(坏, "fn main() -> Int {\n  return (1 + \n}\n");

{
  const r = 跑([好]);
  ok("好文件检查通过（退出 0）", r.status === 0 && /pass/.test(String(r.stdout || "")),
     "status=" + r.status + " out=" + JSON.stringify(String(r.stdout || "").slice(0, 160)) + " err=" + JSON.stringify(String(r.stderr || "").slice(0, 160)));
  ok("检查不执行程序（没有那句 print）", !String(r.stdout || "").includes("不应执行") && !String(r.stderr || "").includes("不应执行"),
     JSON.stringify(String(r.stdout || "").slice(0, 160)));
}
{
  const r = 跑([坏]);
  ok("坏文件检查不通过（退出 1）", r.status === 1 && /FAIL/.test(String(r.stdout || "")),
     "status=" + r.status + " out=" + JSON.stringify(String(r.stdout || "").slice(0, 160)));
  ok("并给出诊断编号", /HMYR-/.test(String(r.stderr || "") + String(r.stdout || "")),
     JSON.stringify(String(r.stderr || "").slice(0, 160)));
}
{
  const r = 跑([项目]);
  const 文 = String(r.stdout || "");
  ok("目录递归找到两个 .hmoca（一个过一个不过）且退出 1",
     r.status === 1 && /pass\s+\S*good\.hmoca/.test(文) && /FAIL\s+\S*bad\.hmoca/.test(文),
     "status=" + r.status + " out=" + JSON.stringify(文.slice(0, 240)));
}
{
  const 无 = 跑([]);
  ok("不带参数退出 2 并给用法", 无.status === 2 && /用法/.test(String(无.stderr || "")), "status=" + 无.status);
  const 缺 = 跑([path.join(临, "nope.hmoca")]);
  ok("不存在的路径退出 2", 缺.status === 2, "status=" + 缺.status);
}

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
