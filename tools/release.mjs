#!/usr/bin/env node
// 把一个程序目录做成一份发布物：zip + sha256 + release.json。
//
// 用法：node tools/release.mjs <目录> [--out <输出目录>] [--name <名>] [--version <版>]
//
// 默认输出版本号是 0.0.0；名字默认取目录名；输出目录默认是当前目录下的 dist/。
// 输出目录不许落在源目录里（那样打进包的会是上一次的产物，两次生成还会不一样）。
// 这一份还不签名：signed 字段明写 false —— 出包时签名是另一条目标（S.M.Y.T.），
// 那条还没办；这里只把要签的那份字节与它们的哈希摆好。
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { 造包 } from "./package.mjs";

const 主 = () => {
  const 参数 = process.argv.slice(2);
  const 取 = (名) => {
    const i = 参数.indexOf(名);
    return i >= 0 ? 参数[i + 1] : null;
  };
  const 位置 = [];
  for (let i = 0; i < 参数.length; i++) {
    if (["--out", "--name", "--version"].includes(参数[i])) { i++; continue; }
    位置.push(参数[i]);
  }
  if (位置.length !== 1) {
    console.error("用法: node tools/release.mjs <目录> [--out <输出目录>] [--name <名>] [--version <版>]");
    process.exit(2);
  }
  const 源 = path.resolve(位置[0]);
  const 名字 = 取("--name") || path.basename(源);
  const 版本 = 取("--version") || "0.0.0";
  const 出去 = path.resolve(取("--out") || "dist");
  if (/[\\/]|\.\./.test(名字) || /[\\/]|\.\./.test(版本)) {
    console.error("FAIL  name and version must not contain path separators or ..");
    process.exit(2);
  }
  const 相对 = path.relative(源, 出去);
  if (相对 === "" || (!相对.startsWith("..") && !path.isAbsolute(相对))) {
    console.error("FAIL  --out must not be inside the source directory: " + 出去);
    process.exit(2);
  }
  try {
    fs.mkdirSync(出去, { recursive: true });
    const 产物名 = 名字 + "-" + 版本 + ".zip";
    const 产物路 = path.join(出去, 产物名);
    const 包 = 造包(源, 产物路);
    const 字节 = fs.readFileSync(产物路);
    const 哈希 = crypto.createHash("sha256").update(字节).digest("hex");
    fs.writeFileSync(产物路 + ".sha256", 哈希 + "  " + 产物名 + "\n");
    const 发布 = {
      format: "hmyr-release-1",
      name: 名字,
      version: 版本,
      artifact: 产物名,
      bytes: 字节.length,
      sha256: 哈希,
      signed: false,
    };
    const 说明路 = path.join(出去, 名字 + "-" + 版本 + ".release.json");
    fs.writeFileSync(说明路, JSON.stringify(发布, null, 2) + "\n");
    console.log("release " + 产物名 + "  (" + 包.文件数 + " files, " + 字节.length + " bytes)");
    console.log("sha256  " + 哈希);
    console.log("wrote   " + 产物路);
    console.log("wrote   " + 产物路 + ".sha256");
    console.log("wrote   " + 说明路);
  } catch (e) {
    console.error("FAIL  cannot release " + 源 + ": " + e.message);
    process.exit(1);
  }
};

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) 主();
