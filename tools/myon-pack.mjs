// 把 HIREN 的 Myon 一参入口编成一份 .hmyrb 包，交给 YNOK 的 Myon 装载。
//
// 用法：node tools/myon-pack.mjs [入口.hmoca] [输出.hmtn]
// 默认入口 lib/myon_vm.hmoca，默认输出 build/myon_vm.hmtn。
// 需要 HMYR 的源码（HMYR_HOME，或同级 ../himeyuri，或借据 D:/himeyuri）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 入口 = path.resolve(process.argv[2] || path.join(ROOT, "lib", "myon_vm.hmoca"));
const 输出 = path.resolve(process.argv[3] || path.join(ROOT, "build", "myon_vm.hmtn"));

const 候选 = [
  process.env.HMYR_HOME,
  path.join(path.dirname(ROOT), "himeyuri"),
  "D:/himeyuri",
].filter(Boolean);
const HMYR = 候选.find((p) => fs.existsSync(path.join(p, "src", "loader.mjs")));
if (!HMYR) {
  console.error("找不到 HMYR 源码（HMYR_HOME / 同级 ../himeyuri / D:/himeyuri）");
  process.exit(2);
}

const { loadUnit } = await import(pathToFileURL(path.join(HMYR, "src", "loader.mjs")).href);
const { 编译模块, 合并程序 } = await import(pathToFileURL(path.join(HMYR, "src", "bytecode.mjs")).href);
const { 写程序 } = await import(pathToFileURL(path.join(HMYR, "src", "code-file.mjs")).href);

const 层 = loadUnit(入口);
if (!层.ok) {
  for (const e of 层.diagnostics.errors) console.error(e.code + " " + e.message);
  process.exit(1);
}
try {
  const 几份 = 层.order.map((f) => 编译模块(层.modules.get(f)));
  const 入口份 = 编译模块(层.modules.get(层.order[层.order.length - 1]));
  const 程序 = 合并程序(几份, 入口份);
  const 字节 = 写程序(程序);
  fs.mkdirSync(path.dirname(输出), { recursive: true });
  fs.writeFileSync(输出, 字节);
  const 名 = [...程序.函数族.keys()];
  console.log("包 " + 输出 + "：" + 程序.函数族.size + " 个函数、" + 字节.length + " 字节；MY_Line "
    + (名.includes("MY_Line") ? "在" : "不在") + "，LY_LineAt " + (名.includes("LY_LineAt") ? "在" : "不在"));
} catch (e) {
  console.error((e && e.code ? e.code + " " : "") + (e && e.message ? e.message : String(e)));
  process.exit(1);
}
