#!/usr/bin/env node
// 面向源码的检查：把 .hmoca 交给运行时的 --check（只读入与编译，不执行）。
//
// 用法：node tools/check.mjs <文件.hmoca | 目录> [...]
//
// 目录里的 .hmoca 会递归找出来（跳过 .git/），按路径排序后逐个检查。
// 只用 --check 而不执行：一个会真正跑程序的「检查」在别人的机器上会做别人的事。
// 运行时怎么找写在 tools/runtime.mjs；找不到就退出 2 并列出找过的地方。
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { 找运行时 } from "./runtime.mjs";

const 收集 = (目标) => {
  const 绝对 = path.resolve(目标);
  const 结果 = [];
  const 走 = (目录) => {
    let 项;
    try { 项 = fs.readdirSync(目录, { withFileTypes: true }); } catch { return; }
    项.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of 项) {
      const 路 = path.join(目录, e.name);
      if (e.isDirectory()) {
        if (e.name === ".git") continue;
        走(路);
      } else if (e.isFile() && e.name.endsWith(".hmoca")) {
        结果.push(路);
      }
    }
  };
  let 态;
  try { 态 = fs.statSync(绝对); } catch { return null; }
  if (态.isFile()) {
    if (绝对.endsWith(".hmoca")) 结果.push(绝对);
  } else if (态.isDirectory()) {
    走(绝对);
  } else {
    return null;
  }
  return 结果;
};

const 运行时 = 找运行时();
if (!运行时.found) {
  console.error("check: no HMYR runtime found");
  console.error("       " + 运行时.hint);
  for (const t of 运行时.tried) console.error("       tried " + t);
  process.exit(2);
}

const 目标 = process.argv.slice(2);
if (目标.length === 0) {
  console.error("用法: node tools/check.mjs <文件.hmoca | 目录> [...]");
  process.exit(2);
}
const 文件 = [];
for (const t of 目标) {
  const 得 = 收集(t);
  if (得 === null) {
    console.error("FAIL  not a file or directory: " + t);
    process.exit(2);
  }
  文件.push(...得);
}
if (文件.length === 0) {
  console.error("FAIL  no .hmoca files found");
  process.exit(2);
}
文件.sort();

let 坏 = 0;
for (const f of 文件) {
  const 显示 = path.relative(process.cwd(), f).split(path.sep).join("/") || f;
  const 果 = spawnSync(运行时.command, [...运行时.args, "--check", f], { encoding: "utf8" });
  if (果.status === 0) {
    console.log("pass  " + 显示);
  } else {
    坏++;
    console.log("FAIL  " + 显示 + "  (exit " + 果.status + ")");
    const 话 = (String(果.stderr || "") + String(果.stdout || "")).trim();
    if (话) for (const 行 of 话.split(/\r?\n/).slice(0, 8)) console.error("      " + 行);
  }
}
process.exit(坏 === 0 ? 0 : 1);
