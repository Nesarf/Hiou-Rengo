#!/usr/bin/env node
// 一个程序目录的清单：目录里有哪些文件、各有多大、sha256 是多少。
//
// 用法：
//   node tools/manifest.mjs <目录>                        清单写到 stdout
//   node tools/manifest.mjs <目录> --out <文件>            清单写到文件
//   node tools/manifest.mjs --check <清单文件> [--root <目录>]
//                                                        核对目录与清单是否一致
//
// 清单格式（format 字段钉住它）：
//   { "format": "hmyr-manifest-1",
//     "files": [ { "path": "hello.hmoca", "size": 16, "sha256": "…" }, … ] }
// path 一律用 "/" 分隔、按字典序排；同一份目录两次生成的结果逐字节相同。
// 不收录：.git/ 里的东西、符号链接、以及清单自己的输出文件（--out 的那一份）。
// 核对是双向的：缺文件、变了大小或哈希、盘上多出清单外的文件，三样都算不一致。
// 这是打包之前的那一步：先知道包里有什么、各是什么，才谈得上把包做出来。
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const 格式 = "hmyr-manifest-1";

const 是普通文件 = (p) => {
  try { return fs.lstatSync(p).isFile(); } catch { return false; }
};

const 走一遍 = (根, 跳过) => {
  const 结果 = [];
  const 递归 = (目录, 前缀) => {
    let 项;
    try { 项 = fs.readdirSync(目录, { withFileTypes: true }); } catch { return; }
    项.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of 项) {
      const 绝对 = path.join(目录, e.name);
      const 相对 = 前缀 ? 前缀 + "/" + e.name : e.name;
      if (e.isDirectory()) {
        if (e.name === ".git") continue;
        递归(绝对, 相对);
      } else if (e.isFile()) {
        if (跳过 && path.resolve(绝对) === 跳过) continue;
        结果.push({ 相对, 绝对 });
      }
      // 符号链接与其它类型不收录：它们在不同机器上指向的东西可能不一样。
    }
  };
  递归(根, "");
  return 结果;
};

const 算 = (p) => {
  const 字节 = fs.readFileSync(p);
  return {
    size: 字节.length,
    sha256: crypto.createHash("sha256").update(字节).digest("hex"),
  };
};

export function 生成清单(根, 跳过文件 = null) {
  const 全 = path.resolve(根);
  const 跳过 = 跳过文件 ? path.resolve(跳过文件) : null;
  const 文件 = 走一遍(全, 跳过)
    .map(({ 相对, 绝对 }) => ({ path: 相对, ...算(绝对) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { format: 格式, files: 文件 };
}

export function 核对清单(清单路径, 根目录 = null) {
  const 清单全 = path.resolve(清单路径);
  const 根 = path.resolve(根目录 || path.dirname(清单全));
  const 原文 = fs.readFileSync(清单全, "utf8");
  let 清单;
  try { 清单 = JSON.parse(原文); } catch (e) {
    return { ok: false, 数: 0, 问题: [{ 类: "bad-json", 路径: "", 说: e.message }] };
  }
  if (!清单 || 清单.format !== 格式 || !Array.isArray(清单.files)) {
    return { ok: false, 数: 0, 问题: [{ 类: "bad-format", 路径: "", 说: "expected format " + 格式 }] };
  }
  const 问题 = [];
  const 见过 = new Set();
  for (const 项 of 清单.files) {
    const 相对 = String(项 && 项.path || "");
    if (!相对 || 相对.includes("\\") || path.isAbsolute(相对) || 相对.split("/").includes("..")) {
      问题.push({ 类: "unsafe-path", 路径: 相对, 说: "manifest path must be relative and stay inside the root" });
      continue;
    }
    if (见过.has(相对)) {
      问题.push({ 类: "duplicate", 路径: 相对, 说: "listed twice" });
      continue;
    }
    见过.add(相对);
    const 绝对 = path.join(根, ...相对.split("/"));
    if (!是普通文件(绝对)) {
      问题.push({ 类: "missing", 路径: 相对, 说: "listed in the manifest but not on disk" });
      continue;
    }
    const 实 = 算(绝对);
    if (实.size !== 项.size || 实.sha256 !== String(项.sha256 || "").toLowerCase()) {
      问题.push({
        类: "changed", 路径: 相对,
        说: "size " + 项.size + " -> " + 实.size + ", sha256 " + String(项.sha256 || "").slice(0, 12) + "… -> " + 实.sha256.slice(0, 12) + "…",
      });
    }
  }
  for (const { 相对 } of 走一遍(根, 清单全)) {
    if (!见过.has(相对)) {
      问题.push({ 类: "extra", 路径: 相对, 说: "on disk but not in the manifest" });
    }
  }
  return { ok: 问题.length === 0, 数: 见过.size, 问题 };
}

const 主 = () => {
  const 参数 = process.argv.slice(2);
  const 取选项 = (名) => {
    const i = 参数.indexOf(名);
    return i >= 0 ? 参数[i + 1] : null;
  };
  const 去选项 = () => {
    const 留 = [];
    for (let i = 0; i < 参数.length; i++) {
      if (参数[i] === "--check" || 参数[i] === "--root" || 参数[i] === "--out") { i++; continue; }
      留.push(参数[i]);
    }
    return 留;
  };
  const 位置 = 去选项();

  if (参数.includes("--check")) {
    const 清单路 = 取选项("--check");
    if (!清单路) {
      console.error("用法: node tools/manifest.mjs --check <清单文件> [--root <目录>]");
      process.exit(2);
    }
    let 果;
    try { 果 = 核对清单(清单路, 取选项("--root")); } catch (e) {
      console.error("FAIL  cannot read " + 清单路 + ": " + e.message);
      process.exit(1);
    }
    if (果.ok) {
      console.log("pass  " + 果.数 + " 个文件与清单一致");
      process.exit(0);
    }
    for (const 问 of 果.问题) console.error("FAIL  " + 问.类 + " " + (问.路径 || "-") + "  " + 问.说);
    console.error("manifest check failed: " + 果.问题.length + " issue(s)");
    process.exit(1);
  }

  if (位置.length !== 1) {
    console.error("用法: node tools/manifest.mjs <目录> [--out <文件>]");
    console.error("      node tools/manifest.mjs --check <清单文件> [--root <目录>]");
    process.exit(2);
  }
  const 根 = 位置[0];
  const 出 = 取选项("--out");
  let 文;
  try {
    文 = JSON.stringify(生成清单(根, 出), null, 2) + "\n";
  } catch (e) {
    console.error("FAIL  cannot build manifest for " + 根 + ": " + e.message);
    process.exit(1);
  }
  if (出) {
    fs.mkdirSync(path.dirname(path.resolve(出)), { recursive: true });
    fs.writeFileSync(出, 文);
    console.log("wrote " + 出);
  } else {
    process.stdout.write(文);
  }
};

// 只有直接跑这一份才进主函数：被 import 时（判据会 import 它）只拿导出的函数。
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) 主();
