// 自然语言入口第二格的判据：命令注册表与绘图（表达式求值 + 字符网格）。
//
// 判据覆盖：两个库编译通过；「渲染一个(x³-9x)/x!的图像」经自然语言入口得到
// plot 命令与 Kohane 回复；另一种句式「画一个 x^2 - 4 的图」能取出表达式；
// 除零记未定义；非整数幂记幂域外；语法错误如实报错并退出 1；
// 提不出表达式时也报错；入口的寒暄与未识别文本仍是原行为。
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HMYR = path.join(ROOT, "tools", "hmyr.mjs");
const NL = path.join(ROOT, "lib", "nl.hmoca");
const EXPR = path.join(ROOT, "lib", "expr.hmoca");

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("  通过  " + label); }
  else { failed++; console.log("  不通过  " + label + (detail ? "  " + detail : "")); }
};

// 借不到运行时就行时跳过（HIREN 的判据规矩：借不到的前提算 skip，不算红）。
const where = spawnSync(process.execPath, [HMYR, "--where"], { cwd: ROOT, encoding: "utf8" });
if (where.status !== 0 || !/runtime\s+/.test(where.stdout || "")) {
  console.log("  跳过  借不到 HMYR 运行时：" + String(where.stderr || "").slice(0, 120));
  process.exit(0);
}

const 编译 = (文件) => spawnSync(process.execPath, [path.join(ROOT, "tools", "check.mjs"), 文件], {
  cwd: ROOT, encoding: "utf8", timeout: 120000,
});
const 检expr = 编译(EXPR);
ok("lib/expr.hmoca 读得进、编译得过", 检expr.status === 0, String(检expr.stdout || "").slice(-120));
const 检nl = 编译(NL);
ok("lib/nl.hmoca 读得进、编译得过", 检nl.status === 0, String(检nl.stdout || "").slice(-120));

// 自然语言入口：-[文本]-，第二个参数可选传天气。
const runText = (文本, ...其余) => spawnSync(process.execPath, [HMYR, "-[" + 文本 + "]-", ...其余], {
  cwd: ROOT, encoding: "utf8", timeout: 120000,
});

const 主例 = runText("渲染一个(x³-9x)/x!的图像");
const 主出 = String(主例.stdout || "");
ok("「渲染一个(x³-9x)/x!的图像」得到 plot 命令与图像",
  主例.status === 0
    && 主出.includes("意图 绘图")
    && 主出.includes("人格 kohane/1")
    && 主出.includes("命令 plot")
    && 主出.includes("表达式 (x^3-9x)/x!")
    && 主出.includes("范围 x[-6,6] y[-6,6]")
    && 主出.includes("采样 61")
    && 主出.includes("域策略 阶乘仅非负整数")
    && 主出.includes("图像")
    && 主出.includes("*")
    && 主出.includes("Kohane 画好了"),
  "退出 " + 主例.status + " · " + String(主出 || 主例.stderr || "").slice(0, 200));

ok("点数与未定义原因符合域策略（7 定义 / 1 出界 / 54 阶乘域外）",
  主出.includes("点数 已定义 7 出界 1 未定义 54")
    && 主出.includes("未定义 阶乘域外 54 除零 0 幂域外 0 指数过大 0 其它 0"),
  (主出.split(/\r?\n/).find((l) => l.startsWith("点数 ")) || ""));

ok("样例点值正确（阶乘与幂、隐式乘法都算对）",
  主出.includes("样例 x=0 -> 0")
    && 主出.includes("x=1 -> -8")
    && 主出.includes("x=2 -> -5")
    && 主出.includes("x=4 -> 1.1667")
    && 主出.includes("x=6 -> 0.225"),
  (主出.split(/\r?\n/).find((l) => l.startsWith("样例 ")) || ""));

const 平方 = runText("画一个 x^2 - 4 的图");
const 平方出 = String(平方.stdout || "");
ok("另一种句式能取出表达式并采样到 61 个已定义点",
  平方.status === 0
    && 平方出.includes("表达式 x^2 - 4")
    && 平方出.includes("点数 已定义 61")
    && 平方出.includes("未定义 0"),
  "退出 " + 平方.status + " · " + 平方出.slice(0, 180));

const 倒数 = runText("画 1/x 的图");
const 倒数出 = String(倒数.stdout || "");
ok("除零点记未定义：1/x 有 60 点已定义、1 点除零",
  倒数.status === 0
    && 倒数出.includes("点数 已定义 60 出界 0 未定义 1")
    && 倒数出.includes("除零 1"),
  (倒数出.split(/\r?\n/).find((l) => l.startsWith("点数 ")) || "") + " / " +
    (倒数出.split(/\r?\n/).find((l) => l.startsWith("未定义 ")) || ""));

const 半次 = runText("画 x^0.5 的图");
const 半次出 = String(半次.stdout || "");
ok("非整数幂指不偷算：x^0.5 的 61 点全部记幂域外",
  半次.status === 0
    && 半次出.includes("未定义 61")
    && 半次出.includes("幂域外 61"),
  (半次出.split(/\r?\n/).find((l) => l.startsWith("未定义 ")) || ""));

const 坏式 = runText("渲染一个(1+/x的图像");
const 坏式出 = String(坏式.stdout || "");
ok("语法错误如实报错并以 1 退出，不给假图",
  坏式.status === 1
    && 坏式出.includes("命令 plot")
    && 坏式出.includes("错误 ")
    && 坏式出.includes("Kohane 这个式子我读不懂")
    && !坏式出.includes("点数 已定义"),
  "退出 " + 坏式.status + " · " + 坏式出.slice(0, 180));

const 空式 = runText("画一个的图像");
const 空式出 = String(空式.stdout || "");
ok("提不出表达式时报错并以 1 退出",
  空式.status === 1
    && 空式出.includes("错误 没有找到要画的表达式")
    && 空式出.includes("Kohane 式子没听出来"),
  "退出 " + 空式.status + " · " + 空式出.slice(0, 180));

// 传 --离线：这一条只量入口回归，不让判据依赖网络；天气行是当天的离线样例
// 或降级文本，两种都算通过。联网详细天气由 tools/support-check.mjs 用假服务量。
const 寒暄 = runText("早啊~", "--离线");
const 寒暄出 = String(寒暄.stdout || "");
// 天气行随当天日期变：日期在 weather.txt 里时给离线样例（带来源与时间），
// 不在时降级成「天气暂时取不到」。这里只钉住「天气行照常出现」；降级那一条
// 由 nl-check 用包外日期验，不依赖跑测试的那一天。
ok("入口的寒暄回归：greet 命令、Kohane 首答、天气行照常",
  寒暄.status === 0
    && 寒暄出.includes("意图 寒暄")
    && 寒暄出.includes("命令 greet")
    && 寒暄出.includes("Kohane ")
    && (寒暄出.includes("天气 天气暂时取不到")
      || /天气 .+ 来源=离线样例 时间=\d+-\d+/.test(寒暄出)),
  寒暄出.slice(0, 180));

const 带天气 = runText("早啊~", "晴，12°C");
ok("入口第二个参数可传天气，寒暄行照旧",
  带天气.status === 0 && String(带天气.stdout || "").includes("天气 晴，12°C"),
  String(带天气.stdout || "").slice(0, 180));

const 不懂 = runText("请把那个东西处理一下");
const 不懂出 = String(不懂.stdout || "");
ok("未识别文本仍给未登记命令与 Kohane 询问，不带附加内容",
  不懂.status === 0
    && 不懂出.includes("意图 未识别")
    && 不懂出.includes("命令 未登记")
    && 不懂出.includes("Kohane 这句话我还没听懂")
    && !不懂出.includes("塔罗 ")
    && !不懂出.includes("图像"),
  不懂出.slice(0, 180));

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
