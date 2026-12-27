#!/usr/bin/env node
// 打包工具的判据：包里的字节是原文件、清单在第一项、CRC 对、两次一样。
// 自己读 zip 的中央目录，不复用 tools/package.mjs 的写包代码。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 入口 = path.join(ROOT, "tools", "package.mjs");
const 临 = path.join(os.tmpdir(), "hiren-package-" + process.pid);
const 源 = path.join(临, "src");
fs.rmSync(临, { recursive: true, force: true });
fs.mkdirSync(path.join(源, "sub"), { recursive: true });

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("pass  " + label); }
  else { failed++; console.log("FAIL  " + label + (detail ? "  " + detail : "")); }
};
const 跑 = (args) => spawnSync(process.execPath, [入口, ...args], { encoding: "utf8", cwd: 临 });
const 甲 = 'fn main() -> Int {\n  print("hi" + chr(10))\n  return 0\n}\n';
const 乙 = "二\n";
fs.writeFileSync(path.join(源, "hello.hmoca"), 甲);
fs.writeFileSync(path.join(源, "sub", "notes.txt"), 乙);

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (b) => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const 读zip = (文件) => {
  const b = fs.readFileSync(文件);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
    if (b.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  }
  if (e < 0) throw new Error("no end-of-central-directory record");
  const 数 = b.readUInt16LE(e + 10);
  let pos = b.readUInt32LE(e + 16);
  const 表 = [];
  for (let i = 0; i < 数; i++) {
    if (b.readUInt32LE(pos) !== 0x02014b50) throw new Error("bad central header");
    const method = b.readUInt16LE(pos + 10);
    const crc = b.readUInt32LE(pos + 16);
    const size = b.readUInt32LE(pos + 24);
    const nl = b.readUInt16LE(pos + 28);
    const el = b.readUInt16LE(pos + 30);
    const cl = b.readUInt16LE(pos + 32);
    const lo = b.readUInt32LE(pos + 42);
    const name = b.slice(pos + 46, pos + 46 + nl).toString("utf8");
    if (b.readUInt32LE(lo) !== 0x04034b50) throw new Error("bad local header");
    const lnl = b.readUInt16LE(lo + 26);
    const lel = b.readUInt16LE(lo + 28);
    const data = b.slice(lo + 30 + lnl + lel, lo + 30 + lnl + lel + size);
    表.push({ name, method, crc, size, data, crcOk: crc32(data) === crc });
    pos += 46 + nl + el + cl;
  }
  return 表;
};

// 打包：基本
{
  const 包 = path.join(临, "out", "a.zip");
  const r = 跑([源, "--out", 包]);
  ok("package 退出 0 并写出包", r.status === 0 && fs.existsSync(包),
     "status=" + r.status + " err=" + JSON.stringify(String(r.stderr || "").slice(0, 160)));
  let 表 = [];
  try { 表 = 读zip(包); } catch (e) { ok("zip 中央目录读得动", false, e.message); }
  const 名 = 表.map((x) => x.name);
  ok("包里有 manifest.json、hello.hmoca、sub/notes.txt",
     名.includes("manifest.json") && 名.includes("hello.hmoca") && 名.includes("sub/notes.txt"), JSON.stringify(名));
  ok("manifest.json 在第一项", 名[0] === "manifest.json", JSON.stringify(名.slice(0, 3)));
  ok("所有条目是 stored 且 CRC 对", 表.length > 0 && 表.every((x) => x.method === 0 && x.crcOk),
     JSON.stringify(表.map((x) => ({ n: x.name, m: x.method, c: x.crcOk }))));
  const 甲项 = 表.find((x) => x.name === "hello.hmoca");
  ok("包里的 hello.hmoca 与源文件逐字节相同", 甲项 && 甲项.data.toString("utf8") === 甲);
  let 清单 = null;
  const 清项 = 表.find((x) => x.name === "manifest.json");
  try { 清单 = JSON.parse(清项.data.toString("utf8")); } catch { /* 下面报 */ }
  ok("manifest.json 是 hmyr-manifest-1 且列出两个文件",
     清单 && 清单.format === "hmyr-manifest-1" && JSON.stringify(清单.files.map((f) => f.path)) === JSON.stringify(["hello.hmoca", "sub/notes.txt"]),
     JSON.stringify(清单 && 清单.files && 清单.files.map((f) => f.path)));
}

// 打包：确定性、用法
{
  const 甲包 = path.join(临, "out", "a.zip");
  const 乙包 = path.join(临, "out", "b.zip");
  const r = 跑([源, "--out", 乙包]);
  const 一 = fs.existsSync(甲包) ? fs.readFileSync(甲包) : Buffer.alloc(0);
  const 二 = fs.existsSync(乙包) ? fs.readFileSync(乙包) : Buffer.alloc(1);
  ok("两次打包逐字节相同", r.status === 0 && 一.equals(二));
  const 缺 = 跑([源]);
  ok("缺 --out 退出 2 并给用法", 缺.status === 2 && /用法/.test(String(缺.stderr || "")), "status=" + 缺.status);
}

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
