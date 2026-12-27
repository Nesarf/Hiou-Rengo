#!/usr/bin/env node
// 清单自己的尺子：tools/manifest.mjs 生成的清单要能逐字重复，核对要能抓到
// 改了、缺了、多了，而且不能靠网络或语言仓库。
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 入口 = path.join(ROOT, "tools", "manifest.mjs");
const 临 = path.join(os.tmpdir(), "hiren-manifest-" + process.pid);
fs.rmSync(临, { recursive: true, force: true });
fs.mkdirSync(path.join(临, "sub"), { recursive: true });

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("pass  " + label); }
  else { failed++; console.log("FAIL  " + label + (detail ? "  " + detail : "")); }
};
const 跑 = (args) => spawnSync(process.execPath, [入口, ...args], { encoding: "utf8", cwd: 临 });
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

const 甲 = 'fn main() -> Int {\n  print("hi" + chr(10))\n  return 0\n}\n';
const 乙 = "二\n";
fs.writeFileSync(path.join(临, "hello.hmoca"), 甲);
fs.writeFileSync(path.join(临, "sub", "notes.txt"), 乙);

// 清单内容：完整、有序、哈希对
{
  const r = 跑([临]);
  let 清 = null;
  try { 清 = JSON.parse(r.stdout); } catch { /* 下面的断言会报 */ }
  ok("stdout 是 JSON 且 format 对", r.status === 0 && 清 && 清.format === "hmyr-manifest-1",
     "status=" + r.status + " out=" + JSON.stringify(String(r.stdout || "").slice(0, 120)));
  const 路 = 清 && Array.isArray(清.files) ? 清.files.map((f) => f.path) : [];
  ok("收录两个文件并按路径排序", JSON.stringify(路) === JSON.stringify(["hello.hmoca", "sub/notes.txt"]), JSON.stringify(路));
  const 甲项 = 清 && 清.files.find((f) => f.path === "hello.hmoca");
  ok("大小与 sha256 对得上", 甲项 && 甲项.size === Buffer.byteLength(甲) && 甲项.sha256 === sha(甲),
     JSON.stringify(甲项));
}

// 两次生成逐字节相同，且清单自己的输出文件不把自己收进去。
const 清单路 = path.join(临, "manifest.json");
{
  const 一 = 跑([临, "--out", 清单路]);
  const 文一 = fs.existsSync(清单路) ? fs.readFileSync(清单路, "utf8") : "";
  const 二 = 跑([临, "--out", 清单路]);
  const 文二 = fs.existsSync(清单路) ? fs.readFileSync(清单路, "utf8") : "";
  ok("--out 写出文件", 一.status === 0 && 二.status === 0 && 文一.length > 0, "status=" + 一.status);
  ok("两次生成逐字节相同", 文一 === 文二);
  let 清 = null;
  try { 清 = JSON.parse(文一); } catch { /* 下面报 */ }
  const 路 = 清 && Array.isArray(清.files) ? 清.files.map((f) => f.path) : [];
  ok("输出文件不在自己的清单里", 路.includes("hello.hmoca") && !路.includes("manifest.json"), JSON.stringify(路));
}

// 核对：一致、改了、多了、缺了。
{
  const 好 = 跑(["--check", 清单路]);
  ok("干净目录核对通过", 好.status === 0 && /pass/.test(String(好.stdout || "")),
     "status=" + 好.status + " out=" + JSON.stringify(String(好.stdout || "")));

  fs.writeFileSync(path.join(临, "hello.hmoca"), 甲 + "// changed\n");
  const 改 = 跑(["--check", 清单路]);
  ok("改过的文件被抓到", 改.status === 1 && /changed hello\.hmoca/.test(String(改.stderr || "")),
     "status=" + 改.status + " err=" + JSON.stringify(String(改.stderr || "").slice(0, 200)));
  fs.writeFileSync(path.join(临, "hello.hmoca"), 甲);

  fs.writeFileSync(path.join(临, "extra.hmoca"), "fn main() -> Int { return 1 }\n");
  const 多 = 跑(["--check", 清单路]);
  ok("多出来的文件被抓到", 多.status === 1 && /extra extra\.hmoca/.test(String(多.stderr || "")),
     "status=" + 多.status + " err=" + JSON.stringify(String(多.stderr || "").slice(0, 200)));
  fs.rmSync(path.join(临, "extra.hmoca"));

  fs.rmSync(path.join(临, "sub", "notes.txt"));
  const 少 = 跑(["--check", 清单路]);
  ok("缺掉的文件被抓到", 少.status === 1 && /missing sub\/notes\.txt/.test(String(少.stderr || "")),
     "status=" + 少.status + " err=" + JSON.stringify(String(少.stderr || "").slice(0, 200)));
  fs.writeFileSync(path.join(临, "sub", "notes.txt"), 乙);
}

// 清单里带 .. 的路径要拒绝，不能跑到根目录外面去核对。
{
  const 坏路 = path.join(临, "outside.json");
  fs.writeFileSync(坏路, JSON.stringify({ format: "hmyr-manifest-1", files: [{ path: "../x.txt", size: 1, sha256: sha("x") }] }));
  const 果 = 跑(["--check", 坏路]);
  ok("路径越出根目录被拒绝", 果.status === 1 && /unsafe-path/.test(String(果.stderr || "")),
     "status=" + 果.status + " err=" + JSON.stringify(String(果.stderr || "").slice(0, 200)));
}

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
