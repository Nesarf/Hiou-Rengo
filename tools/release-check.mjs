#!/usr/bin/env node
// 发布工具的判据：三份产物齐、哈希对得上、两次生成一样、不签名并写 false、
// 输出目录不许落在源目录里。
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 入口 = path.join(ROOT, "tools", "release.mjs");
const 临 = path.join(os.tmpdir(), "hiren-release-" + process.pid);
const 源 = path.join(临, "src");
fs.rmSync(临, { recursive: true, force: true });
fs.mkdirSync(源, { recursive: true });
fs.writeFileSync(path.join(源, "hello.hmoca"), 'fn main() -> Int {\n  return 0\n}\n');

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("pass  " + label); }
  else { failed++; console.log("FAIL  " + label + (detail ? "  " + detail : "")); }
};
const 跑 = (args) => spawnSync(process.execPath, [入口, ...args], { encoding: "utf8", cwd: 临 });
const 出甲 = path.join(临, "outA");
const 出乙 = path.join(临, "outB");

const 甲 = 跑([源, "--out", 出甲, "--name", "demo", "--version", "1.2.3"]);
const 包路 = path.join(出甲, "demo-1.2.3.zip");
const 和路 = 包路 + ".sha256";
const 记路 = path.join(出甲, "demo-1.2.3.release.json");
ok("release 退出 0 且三份产物齐", 甲.status === 0 && fs.existsSync(包路) && fs.existsSync(和路) && fs.existsSync(记路),
   "status=" + 甲.status + " err=" + JSON.stringify(String(甲.stderr || "").slice(0, 160)));

let 记 = null;
try { 记 = JSON.parse(fs.readFileSync(记路, "utf8")); } catch { /* 下面报 */ }
const 真和 = fs.existsSync(包路) ? crypto.createHash("sha256").update(fs.readFileSync(包路)).digest("hex") : "";
ok("release.json 的字段与包一致",
   记 && 记.format === "hmyr-release-1" && 记.name === "demo" && 记.version === "1.2.3" &&
   记.artifact === "demo-1.2.3.zip" && 记.bytes === fs.statSync(包路).size && 记.sha256 === 真和,
   JSON.stringify(记));
ok("release.json 写明未签名", 记 && 记.signed === false, JSON.stringify(记 && 记.signed));
ok(".sha256 文件与真哈希一致",
   fs.existsSync(和路) && fs.readFileSync(和路, "utf8") === 真和 + "  demo-1.2.3.zip\n",
   JSON.stringify(fs.existsSync(和路) ? fs.readFileSync(和路, "utf8") : "(无)"));
ok("包以 PK 局部文件头开头", fs.existsSync(包路) && fs.readFileSync(包路).slice(0, 4).toString("latin1") === "PK\x03\x04");

const 乙 = 跑([源, "--out", 出乙, "--name", "demo", "--version", "1.2.3"]);
const 包乙 = path.join(出乙, "demo-1.2.3.zip");
const 文甲 = fs.readFileSync(包路);
const 文乙 = fs.existsSync(包乙) ? fs.readFileSync(包乙) : Buffer.alloc(0);
ok("两次发布逐字节相同", 乙.status === 0 && 文甲.equals(文乙));
ok("两次的 release.json 也相同",
   fs.existsSync(path.join(出乙, "demo-1.2.3.release.json")) &&
   fs.readFileSync(记路, "utf8") === fs.readFileSync(path.join(出乙, "demo-1.2.3.release.json"), "utf8"));

// 输出目录在源目录里：拒绝。
{
  const 坏 = 跑([源, "--out", path.join(源, "dist")]);
  ok("--out 落在源目录里被拒绝（退出 2）", 坏.status === 2 && /inside the source directory/.test(String(坏.stderr || "")),
     "status=" + 坏.status + " err=" + JSON.stringify(String(坏.stderr || "").slice(0, 160)));
}

// 缺省值：名字取目录名，版本 0.0.0。
{
  const 缺 = 跑([源, "--out", path.join(临, "outC")]);
  const 包丙 = path.join(临, "outC", path.basename(源) + "-0.0.0.zip");
  ok("缺省名字取目录名、缺省版本 0.0.0", 缺.status === 0 && fs.existsSync(包丙), "status=" + 缺.status + " 找 " + 包丙);
}

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
