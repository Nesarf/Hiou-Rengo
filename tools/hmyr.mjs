#!/usr/bin/env node
// 緋凰·恋語 的入口。用法：
//
//   node tools/hmyr.mjs <file.hmoca> [参数...]
//   node tools/hmyr.mjs --where
//
// 运行时从哪儿来找，写在 tools/runtime.mjs 的文件头，那里也是唯一一处写它的地方。
// 这里只做三件事：找不到时说清找过哪里；--where 把找到的那一份摆出来；其余参数原样交给它。
// 参数用数组传，不拼命令行字符串 —— 这个仓库的名字里带空格，拼字符串就会拆错。
import { spawnSync } from "node:child_process";
import { 找运行时 } from "./runtime.mjs";

const args = process.argv.slice(2);
const 运行时 = 找运行时();

if (!运行时.found) {
  console.error("hmyr: no HMYR runtime found");
  console.error("      " + 运行时.hint);
  for (const t of 运行时.tried) console.error("      tried " + t);
  process.exit(2);
}

if (args[0] === "--where") {
  console.log("runtime  " + 运行时.command);
  console.log("kind     " + 运行时.kind);
  console.log("source   " + 运行时.source);
  if (运行时.args.length > 0) console.log("args     " + 运行时.args.join(" "));
  process.exit(0);
}

if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
  console.log("用法: node tools/hmyr.mjs <file.hmoca> [参数...]");
  console.log("      node tools/hmyr.mjs --where");
  console.log("");
  console.log("参数原样交给 HMYR 运行时，例如 --compile、--host-eval。");
  console.log("找运行时的方式见 tools/runtime.mjs 的文件头。");
  process.exit(args.length === 0 ? 2 : 0);
}

const 果 = spawnSync(运行时.command, [...运行时.args, ...args], { stdio: "inherit" });
if (果.error) {
  console.error("hmyr: cannot start " + 运行时.command + ": " + 果.error.message);
  process.exit(2);
}
process.exit(果.status === null ? 1 : 果.status);
