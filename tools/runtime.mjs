// 这一侧怎么找到 HMYR 运行时：只在这里知道，别处不重复写。
//
// 找的是与 bin/hmyr.mjs 同一个命令行的那份运行时（解释、--compile、--host-eval 这些）。
// 不在这里找 hmyr-cli.exe：那个命令行是 .hmyrb 字节码的（hmyr-cli <文件.hmyrb> [入口] [参数]），
// 把 .hmoca 交给它会得到另一种失败。HMYR_RUNTIME 是唯一可以显式指定它们的地方，因为那时候
// 选哪一份是调用者的决定，不是这里的猜测。
//
// 顺序（先来先得）：
//   1 HMYR_RUNTIME  显式给的一条路 —— .mjs/.js 用 node 跑，其他当可执行文件；
//                   设了却不在盘上就是错，不悄悄落回别的候选（显式优先于猜测）
//   2 HMYR_HOME     <home>/bin/hmyr.mjs
//   3 PATH          hmyr-js / hmyr-js.exe（那是 bin/hmyr.mjs 的原生外壳，见 himeyuri 的 rust/hmyr-cli）
//   4 同级 himeyuri/bin/hmyr.mjs（开发时相邻的仓库，不是绝对路径）
//   5 D:/himeyuri/bin/hmyr.mjs（借据的最后一条；搬出去之后它不存在，工具仍然能用前四条）
//
// 返回 { found: true, kind: "node"|"exe", command, args, source } 或 { found: false, tried, hint }。
// args 是每次调用都要放在用户参数前面的那一段（node 要先把脚本路径放上）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const 是文件 = (p) => {
  try { return fs.statSync(p).isFile(); } catch { return false; }
};

const 是脚本 = (p) => {
  const 低 = p.toLowerCase();
  return 低.endsWith(".mjs") || 低.endsWith(".js");
};

const 造 = (kind, p, source, 环境) => ({
  found: true,
  kind,
  command: kind === "node" ? (环境.HMYR_NODE || "node") : p,
  args: kind === "node" ? [p] : [],
  source,
});

export function 找运行时(环境 = process.env) {
  const tried = [];

  if (环境.HMYR_RUNTIME) {
    const p = path.resolve(环境.HMYR_RUNTIME);
    tried.push("HMYR_RUNTIME  " + p);
    if (!是文件(p)) {
      return {
        found: false,
        tried,
        hint: "HMYR_RUNTIME is set but that file does not exist: " + p,
      };
    }
    return 造(是脚本(p) ? "node" : "exe", p, "HMYR_RUNTIME", 环境);
  }

  if (环境.HMYR_HOME) {
    const p = path.resolve(环境.HMYR_HOME, "bin", "hmyr.mjs");
    tried.push("HMYR_HOME  " + p);
    if (是文件(p)) return 造("node", p, "HMYR_HOME", 环境);
  }

  const 名 = process.platform === "win32" ? ["hmyr-js.exe", "hmyr-js"] : ["hmyr-js"];
  const 路 = String(环境.PATH || "").split(path.delimiter).filter(Boolean);
  for (const 目录 of 路) {
    for (const n of 名) {
      const p = path.join(目录, n);
      if (是文件(p)) {
        tried.push("PATH  " + p);
        return 造("exe", p, "PATH", 环境);
      }
    }
  }

  const 邻 = path.join(path.dirname(ROOT), "himeyuri", "bin", "hmyr.mjs");
  tried.push("sibling  " + 邻);
  if (是文件(邻)) return 造("node", 邻, "sibling", 环境);

  const 旧 = "D:/himeyuri/bin/hmyr.mjs";
  tried.push("borrowed  " + 旧);
  if (是文件(旧)) return 造("node", 旧, "D:/himeyuri (borrowed)", 环境);

  return {
    found: false,
    tried,
    hint: "set HMYR_RUNTIME=<bin/hmyr.mjs or hmyr-js.exe> or HMYR_HOME=<the Himeyuri repository>",
  };
}
