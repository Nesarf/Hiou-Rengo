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
//
// 可选的本地模型建议（默认关）：给 --模型 <名> 后，只在零模型这一行落到「未识别」时调
// tools/model-suggest.mjs 的 取建议，先打印候选「模型建议 …」再打印零模型应答块。
// 已认出的寒暄与命令不问模型（受控语法与注册表优先）；模型缺席、连不上、输出不合约定
// 只多打一行降级提示，块照常。候选只显示，不执行，也不改写零模型应答。
//
// 候选执行（默认关）：再加 --模型执行 时，候选经 tools/nl-candidate.mjs 的注册表、
// 效果与权限三关，放行后交给零模型入口执行，结果块就是这一行的回答。只读命令默认
// 放行；写文件要 --允许 写，删除要 --允许 删（多个用逗号连起来，如 --允许 写,删）。
// 拒绝时不执行，原有的零模型未识别块照常打印。
import path from "node:path";
import readline from "node:readline";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { 取建议, 默认模型, 默认宿主, 默认超时 } from "./model-suggest.mjs";
import { 候选转执行 } from "./nl-candidate.mjs";

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 入口 = path.join(根, "tools", "hmyr.mjs");
const 程序 = path.join(根, "lib", "myon.hmoca");

const 参数 = process.argv.slice(2);
const 取 = {
  "时": null, "年": null, "月": null, "日": null, "天气": "-", "源": "stdin", "种子": "1",
  "模型": "", "模型宿主": 默认宿主, "模型超时": String(默认超时),
  "允许": "", "模型执行": "0",
};
for (let i = 0; i < 参数.length; i++) {
  const 项 = 参数[i];
  if (项 === "--help" || 项 === "-h") {
    console.log("用法: node tools/myon.mjs [--时 n] [--年 n] [--月 n] [--日 n] [--天气 文本] [--源 id] [--种子 n]");
    console.log("                         [--模型 名] [--模型宿主 URL] [--模型超时 毫秒]");
    console.log("                         [--模型执行] [--允许 写,删]");
    console.log("      每读一行非空文本，输出 myon> 回声与一整块应答；空行跳过。");
    console.log("      --模型 默认关（例如 --模型 " + 默认模型 + "）：只在零模型落到「未识别」时先打印");
    console.log("      模型建议候选（只建议、不执行），随后照旧打印零模型块；模型缺席时只多一行降级提示。");
    console.log("      --模型执行：候选经注册表、效果与权限三关后交给零模型入口执行；结果块就是回答。");
    console.log("      只读命令默认放行；写文件要 --允许 写，删除要 --允许 删（例如 --允许 写,删）。");
    process.exit(0);
  }
  if (项 === "--模型执行") {
    取["模型执行"] = "1";
    continue;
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
const 模型名 = String(取["模型"] || "").trim();
const 模型宿主 = String(取["模型宿主"] || 默认宿主);
const 模型超时 = Number(取["模型超时"]) > 0 ? Math.floor(Number(取["模型超时"])) : 默认超时;
const 模型执行 = 取["模型执行"] === "1";
const 允许们 = String(取["允许"] || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean);
for (const 权 of 允许们) {
  if (权 !== "写" && 权 !== "删") {
    console.error("myon: --允许 只认 写 与 删，不认 " + 权);
    process.exit(2);
  }
}

console.log("Myon 宿主原型（HIREN 侧，开发机） 源=" + 取["源"]);

let 块数 = 0;
const 队列 = [];
let 正在 = false;
let 结束了 = false;

const 一行 = async (文本) => {
  块数 += 1;
  console.log("myon> " + 文本);
  const 果 = spawnSync(process.execPath, [入口, "--compile", 程序, 文本, 时, 年, 月, 日, 取["天气"], 取["种子"]], {
    cwd: process.cwd(), encoding: "utf8", timeout: 120000,
  });
  const 块出 = String(果.stdout || "");
  const 未识别 = 块出.includes("意图 未识别") && 块出.includes("命令 未登记");
  // 模型只在句式之外给候选：零模型已认出寒暄或命令时不问模型。
  // 建议先打印，零模型块随后照旧打印；模型给的东西只显示，不执行也不改写块。
  if (模型名 && 未识别) {
    const 议 = await 取建议(文本, 模型名, 模型宿主, 模型超时);
    if (议.清单行) console.log(议.清单行);
    let 已执行 = false;
    if (议.可) {
      if (模型执行) {
        // 候选先露脸，再过三关；拒绝时不执行，原句的零模型未识别块照常打印。
        console.log(议.行们[0]);
        console.log(议.行们[1]);
        const 执 = 候选转执行(议.建议, {
          允许: 允许们, 时, 年, 月, 日, 天气: 取["天气"], 种子: 取["种子"],
        });
        if (执.可) {
          console.log(执.检查行);
          console.log("执行输入 " + 执.输入);
          if (执.文) process.stdout.write(执.文.endsWith("\n") ? 执.文 : 执.文 + "\n");
          if (执.错) process.stderr.write(执.错);
          已执行 = true;
        } else {
          console.log(执.拒绝行);
          console.log("说明 候选未执行，零模型块照常");
        }
      } else {
        for (const 行 of 议.行们) console.log(行);
      }
    } else {
      console.log(议.行);
      console.log("降级 零模型路径照常（lib/nl.hmoca 的受控语法与注册表不依赖模型）");
    }
    if (已执行) {
      // 执行的结果块已经打过了，不再打原句的未识别块。
      if (块数 > 0) console.log("");
      return;
    }
  }
  if (块出) process.stdout.write(块出.endsWith("\n") ? 块出 : 块出 + "\n");
  if (果.error) {
    console.error("myon: 调不起应答程序: " + 果.error.message);
    process.exitCode = 2;
    return;
  }
  if (果.status !== 0 && 果.stderr) {
    process.stderr.write(果.stderr);
  }
  if (块数 > 0) console.log("");
};

const 收尾 = () => {
  if (块数 === 0) console.log("（这一趟没有输入）");
};

const 泵 = async () => {
  if (正在) return;
  正在 = true;
  try {
    while (队列.length > 0) {
      await 一行(队列.shift());
    }
  } finally {
    正在 = false;
    if (结束了) 收尾();
  }
};

const 行器 = readline.createInterface({ input: process.stdin, terminal: false });
行器.on("line", (原行) => {
  const 文本 = 原行.replace(/\r$/, "").trim();
  if (文本 === "") return;
  队列.push(文本);
  泵();
});
行器.on("close", () => {
  结束了 = true;
  泵();
});
