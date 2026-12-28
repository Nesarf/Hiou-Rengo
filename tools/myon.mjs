#!/usr/bin/env node
// Myon 宿主原型（HIREN 侧，开发机）：把一行输入接成一块应答。
//
// 这不是 YNOK 里那个 Myon（它在 boot/stage2.asm 里、跑在虚拟机上），而是它
// 目前那两条宿主口在开发机上的模拟：一行进来（readline），一整块文本出去（write）。
// 每读一行非空文本，就调 lib/myon.hmoca 取应答块，并按 Myon 的口吻把输入原样回声。
//
// 用法：
//   node tools/myon.mjs [--时 n] [--年 n] [--月 n] [--日 n] [--天气 文本] [--源 id] [--种子 n]
// 输入从 stdin 逐行读；空行跳过；退出码只反映宿主自身能否跑（程序错误写在块里）。
import path from "node:path";
import readline from "node:readline";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 入口 = path.join(根, "tools", "hmyr.mjs");
const 程序 = path.join(根, "lib", "myon.hmoca");

const 参数 = process.argv.slice(2);
const 取 = { "时": null, "年": null, "月": null, "日": null, "天气": "-", "源": "stdin", "种子": "1" };
for (let i = 0; i < 参数.length; i++) {
  const 项 = 参数[i];
  if (项 === "--help" || 项 === "-h") {
    console.log("用法: node tools/myon.mjs [--时 n] [--年 n] [--月 n] [--日 n] [--天气 文本] [--源 id] [--种子 n]");
    console.log("      每读一行非空文本，输出 myon> 回声与一整块应答；空行跳过。");
    process.exit(0);
  }
  const 名 = 项.startsWith("--") ? 项.slice(2) : "";
  if (!(名 in 取)) {
    console.error("myon: 不认识的参数 " + 项);
    process.exit(2);
  }
  if (i + 1 >= 参数.length) {
    console.error("myon: " + 项 + " 后面缺值");
    process.exit(2);
  }
  取[名] = 参数[++i];
}
const 现在 = new Date();
const 时 = 取["时"] ?? String(现在.getHours());
const 年 = 取["年"] ?? String(现在.getFullYear());
const 月 = 取["月"] ?? String(现在.getMonth() + 1);
const 日 = 取["日"] ?? String(现在.getDate());

console.log("Myon 宿主原型（HIREN 侧，开发机） 源=" + 取["源"]);

let 块数 = 0;
const 行器 = readline.createInterface({ input: process.stdin, terminal: false });
行器.on("line", (原行) => {
  const 文本 = 原行.replace(/\r$/, "").trim();
  if (文本 === "") return;
  块数 += 1;
  console.log("myon> " + 文本);
  const 果 = spawnSync(process.execPath, [入口, "--compile", 程序, 文本, 时, 年, 月, 日, 取["天气"], 取["种子"]], {
    cwd: process.cwd(), encoding: "utf8", timeout: 120000,
  });
  if (果.stdout) process.stdout.write(果.stdout.endsWith("\n") ? 果.stdout : 果.stdout + "\n");
  if (果.error) {
    console.error("myon: 调不起应答程序: " + 果.error.message);
    process.exitCode = 2;
    return;
  }
  if (果.status !== 0 && 果.stderr) {
    process.stderr.write(果.stderr);
  }
  if (块数 > 0) console.log("");
});
行器.on("close", () => {
  if (块数 === 0) console.log("（这一趟没有输入）");
});
