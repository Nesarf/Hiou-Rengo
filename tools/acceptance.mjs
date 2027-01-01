// 这一侧全部判据的唯一入口：十四把尺子依次跑，任何一把红，整体就红。
//
// 每把尺子本来就能单跑；这个文件只做两件事 —— 点名名单与把退出码收拢。
// 「搬进来的东西都有尺子」这条目标的判据是这十三份都过，而不是这个脚本自己报绿。

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 尺子们 = [
  "first-program.mjs",
  "tooling-check.mjs",
  "manifest-check.mjs",
  "package-check.mjs",
  "release-check.mjs",
  "check-check.mjs",
  "nl-check.mjs",
  "expr-check.mjs",
  "myon-check.mjs",
  "file-check.mjs",
  "lycoris-check.mjs",
  "model-suggest-check.mjs",
  "support-check.mjs",
  "nl-exec-check.mjs",
];

let 红 = 0;
for (const 名 of 尺子们) {
  console.log("== " + 名);
  const r = spawnSync(process.execPath, [path.join(根, "tools", 名)], { stdio: "inherit" });
  if (r.status !== 0) {
    红 += 1;
    console.log("失败  " + 名 + "（退出 " + r.status + "）");
  }
}
console.log("accepted  " + (尺子们.length - 红) + " / " + 尺子们.length + " 把尺子通过");
process.exit(红 === 0 ? 0 : 1);
