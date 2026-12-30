#!/usr/bin/env node
// 緋凰·恋語 的入口。用法：
//
//   node tools/hmyr.mjs <file.hmoca> [参数...]
//   node tools/hmyr.mjs "-[<自然语言>]-" [选项]
//   node tools/hmyr.mjs --where
//
// 运行时从哪儿来找，写在 tools/runtime.mjs 的文件头，那里也是唯一一处写它的地方。
// 非自然语言调用只做三件事：找不到时说清找过哪里；--where 把找到的那一份摆出来；其余参数原样交给它。
// 参数用数组传，不拼命令行字符串 —— 这个仓库的名字里带空格，拼字符串就会拆错。
//
// 自然语言入口（-[文本]-）在 HIREN 这边补齐「日期 + 详细天气 + 当日黄历 + 五张塔罗」：
//   · 日期：本机时钟（或 --日期 / --时）；
//   · 天气：显式 --天气 / 位置参数优先；否则有网时按 --地址 / HIREN_LOCATION，
//     未给地址则按出口 IP 定位，用 Open-Meteo 取详细天气；取不到就交回 "-" 让 NL 退离线包；
//   · 黄历：lib/nl_core.hmoca 读 almanac/<年>.txt（tools/almanac-gen.mjs 生成）；
//   · 塔罗：默认开，种子按日期取（--种子 可改，--不要塔罗 可关）。
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { 找运行时 } from "./runtime.mjs";
import { 拿详细天气 } from "./live-weather.mjs";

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
  console.log("      node tools/hmyr.mjs \"-[<自然语言>]-\" [--地址 <地址>] [--天气 <文本>] [--离线]");
  console.log("                          [--日期 YYYY-MM-DD] [--时 n] [--种子 n] [--不要塔罗]");
  console.log("      node tools/hmyr.mjs --where");
  console.log("");
  console.log("参数原样交给 HMYR 运行时，例如 --compile、--host-eval。");
  console.log("自然语言入口带日期、详细天气（有 HIREN 支持时可联网取，缺席退离线包）、当日黄历与五张塔罗。");
  console.log("找运行时的方式见 tools/runtime.mjs 的文件头。");
  process.exit(args.length === 0 ? 2 : 0);
}

// 自然语言入口：第一个参数写成 -[文本]- 时，交给 lib/nl.hmoca。
// 走 --compile（字节码 VM，步限五千万）：解释那条路的默认步限五百万，
// 而引入表达式库本身在自举解释器里就要八百万步。文本之后的位置参数仍可传天气（旧用法）。
if (args[0].startsWith("-[") && args[0].endsWith("]-")) {
  const 文本 = args[0].slice(2, -2);
  if (文本.trim() === "") {
    console.error("用法: node tools/hmyr.mjs \"-[<自然语言>]-\" [--地址 <地址>] [--天气 <文本>] [--离线]");
    console.error("      [--日期 YYYY-MM-DD] [--时 n] [--种子 n] [--不要塔罗]");
    process.exit(2);
  }
  const 选项 = {
    天气: null,
    地址: process.env.HIREN_LOCATION || "",
    离线: process.env.HIREN_OFFLINE === "1",
    塔罗: true,
    种子: null,
    日期: null,
    时: null,
  };
  let 起 = 1;
  if (args[1] !== undefined && !args[1].startsWith("--")) {
    选项.天气 = args[1];
    起 = 2;
  }
  for (let i = 起; i < args.length; i++) {
    const a = args[i];
    if (a === "--离线") { 选项.离线 = true; continue; }
    if (a === "--不要塔罗") { 选项.塔罗 = false; continue; }
    if (a === "--地址" || a === "--天气" || a === "--种子" || a === "--日期" || a === "--时") {
      const v = args[i + 1];
      if (v === undefined) {
        console.error("hmyr: " + a + " 后面缺值");
        process.exit(2);
      }
      i += 1;
      if (a === "--地址") 选项.地址 = v;
      else if (a === "--天气") 选项.天气 = v;
      else if (a === "--种子") 选项.种子 = v;
      else if (a === "--日期") 选项.日期 = v;
      else if (a === "--时") 选项.时 = v;
      continue;
    }
    console.error("hmyr: 不认识的参数 " + a);
    process.exit(2);
  }
  // "-" 表示没有显式天气：有网就取详细天气，取不到/离线时仍由 NL 读 weather.txt。
  if (选项.天气 === "-") 选项.天气 = null;
  const 钟 = new Date();
  let 年 = 钟.getFullYear();
  let 月 = 钟.getMonth() + 1;
  let 日 = 钟.getDate();
  let 时 = 钟.getHours();
  if (选项.日期 !== null) {
    const m = String(选项.日期).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) {
      console.error("hmyr: --日期 要 YYYY-MM-DD");
      process.exit(2);
    }
    年 = Number(m[1]);
    月 = Number(m[2]);
    日 = Number(m[3]);
  }
  if (选项.时 !== null) {
    const n = Number(选项.时);
    if (!Number.isFinite(n)) {
      console.error("hmyr: --时 要一个数");
      process.exit(2);
    }
    时 = Math.floor(n);
  }
  const 种子 = 选项.种子 !== null ? String(选项.种子) : String(年 * 10000 + 月 * 100 + 日);
  const 要塔 = 选项.塔罗 ? "1" : "0";
  const 入口 = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "lib", "nl.hmoca");
  const 跑 = (天气参数) => spawnSync(运行时.command, [
    运行时.args, "--compile", 入口, 文本, String(时), String(年), String(月), String(日), 天气参数, 要塔, 种子,
  ].flat(), { encoding: "utf8", timeout: 120000 });
  const 首次 = 跑(选项.天气 !== null ? 选项.天气 : "-");
  if (首次.error) {
    console.error("hmyr: cannot start " + 运行时.command + ": " + 首次.error.message);
    process.exit(2);
  }
  if (首次.stderr) process.stderr.write(首次.stderr);
  if (首次.status !== 0) {
    if (首次.stdout) process.stdout.write(首次.stdout);
    process.exit(首次.status === null ? 1 : 首次.status);
  }
  let 输出 = String(首次.stdout || "");
  // 只在零模型认出寒暄时才去取详细天气：命令类输入不该为天气等网络。
  if (选项.天气 === null && !选项.离线 && 输出.includes("意图 寒暄")) {
    const 详 = await 拿详细天气({ 地址: 选项.地址 });
    if (详.ok) {
      const 二次 = 跑(详.文本);
      if (二次.error) {
        console.error("hmyr: cannot start " + 运行时.command + ": " + 二次.error.message);
        process.exit(2);
      }
      if (二次.stderr) process.stderr.write(二次.stderr);
      if (二次.status === 0) 输出 = String(二次.stdout || "");
      else {
        if (二次.stdout) process.stdout.write(二次.stdout);
        process.exit(二次.status === null ? 1 : 二次.status);
      }
    }
  }
  process.stdout.write(输出);
  process.exit(首次.status === null ? 1 : 首次.status);
}

const 果 = spawnSync(运行时.command, [...运行时.args, ...args], { stdio: "inherit" });
if (果.error) {
  console.error("hmyr: cannot start " + 运行时.command + ": " + 果.error.message);
  process.exit(2);
}
process.exit(果.status === null ? 1 : 果.status);
