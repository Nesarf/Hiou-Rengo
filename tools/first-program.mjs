#!/usr/bin/env node
// 一期的判据：那条命令跑得出那一行字。
//
// 这一份存在的理由写在 design/PLAN.json 的 acceptance 那一条里 ——「搬进来的东西如果没有自己的
// 验收，就等于没有尺子，而一个能被改坏却查不到的东西，等于没人看着」。而这一侧一期唯一能跑
// 的东西就是 hello.hmoca，所以第一条判据只能验它。
//
// 三件事要分开，否则判据会把自己的前提吞掉：
//
//   一、借不到启动器 —— 输出 skip 并以 0 退出。这一侧一期没有跑自己的能力，README 第二节
//       把这件事写成了一张借据。借不到不是判据失败，是判据还没法跑；把两者混在一起之后，
//       一台没装语言仓库的机器会让这一条永远红，而红了几天之后它就没人看了。
//   二、找到了但跑错了 —— 非零退出，并打印 stdout 与 stderr 的前两段。那才是失败。
//   三、比对的是第一行的整行，不是「包含」：包含会让多打印一行也通过，而多打印一行正是
//       README 里说的两条入口（解释与编译）之间的差别。
//
// 借哪一份启动器，按这个顺序找：环境变量 HMYR_HOME、与本仓库同级的 himeyuri、D:/himeyuri。
// 顺序写在这里而不是散在文档里，是因为「它在哪」是这一条判据最大的不确定之处，而一个说不清
// 自己找过哪里的判据，失败时只会让人重新猜一遍。
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WANT = "緋凰·恋語 ready: 14";

const homes = [];
if (process.env.HMYR_HOME) homes.push(process.env.HMYR_HOME);
homes.push(path.join(path.dirname(ROOT), "himeyuri"));
homes.push("D:/himeyuri");

const tried = [];
let launcher = null;
for (const home of homes) {
  const candidate = path.join(home, "bin", "hmyr.mjs");
  tried.push(candidate);
  try {
    if (fs.existsSync(candidate)) {
      launcher = candidate;
      break;
    }
  } catch {
    // an unreadable path is a miss, not an error: the next candidate may still be there
  }
}

if (!launcher) {
  console.log("skip  no HMYR launcher found, so this judge cannot run here");
  for (const t of tried) console.log("      tried " + t);
  console.log("      set HMYR_HOME to the language repository to run it");
  // 一期的借据还在，所以「没有尺子」与「尺子量出错」是两件事。
  process.exit(0);
}

// argv 而不是命令行字符串：README 第二节那条命令有三处引号，理由是这个目录的名字带空格。
// 用数组传参就没有那一层，也就没有「被拆成两个参数」这个失败方式。
const result = spawnSync(process.execPath, [launcher, path.join(ROOT, "hello.hmoca")], { encoding: "utf8" });
const stdout = String(result.stdout || "");
const firstLine = stdout.split("\n")[0].trim();

if (result.status === 0 && firstLine === WANT) {
  console.log(`pass  ${WANT}`);
  console.log(`      judged through ${launcher}`);
  process.exit(0);
}

console.error("FAIL  the first program did not print the line it exists to print");
console.error(`      exit   ${result.status}`);
console.error(`      first  ${JSON.stringify(firstLine)}`);
console.error(`      want   ${JSON.stringify(WANT)}`);
console.error(`      stderr ${JSON.stringify(String(result.stderr || "").slice(0, 300))}`);
process.exit(1);
