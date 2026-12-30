// 自然语言入口第一格的判据：寒暄应答装配（零模型原型）。
//
// 判据分九项：源码读得进；默认寒暄回 Kohane 首答 + 天气 + 黄历（塔罗不在）；
// 可选塔罗能开且同种子同结果、异种子不同；断网天气降级但其余照常；
// 离线天气数据包按日期给出样例并记来源与时间；非寒暄文本给未识别回应且不带附加内容；
// 黄历包未收录的日期明说未收录；默认配置下说「塔罗 / 占卜」即开。
// 黄历断言用 almanac/2026.txt 里的真实条目（来源 lunar-javascript 1.8.3），
// 未收录用例改用包外年份 2025，免得随数据包范围变化而漂移。
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HMYR = path.join(ROOT, "tools", "hmyr.mjs");
const SRC = path.join(ROOT, "lib", "nl.hmoca");

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("  通过  " + label); }
  else { failed++; console.log("  不通过  " + label + (detail ? "  " + detail : "")); }
};

// 走 --compile：解释那条路默认步限五百万，而引入 expr.hmoca 本身在自举解释器里
// 就要约八百万步。编译入口（字节码 VM，步限五千万）跑得动同一份源码。
const run = (...args) => spawnSync(process.execPath, [HMYR, "--compile", SRC, ...args], {
  cwd: ROOT, encoding: "utf8", timeout: 120000,
});

// 借不到就行时跳过（HIREN 的判据规矩：借不到的前提算 skip，不算红）。
const where = spawnSync(process.execPath, [HMYR, "--where"], { cwd: ROOT, encoding: "utf8" });
if (where.status !== 0 || !/runtime\s+/.test(where.stdout || "")) {
  console.log("  跳过  借不到 HMYR 运行时：" + String(where.stderr || "").slice(0, 120));
  process.exit(0);
}

const 检查 = spawnSync(process.execPath, [path.join(ROOT, "tools", "check.mjs"), SRC], {
  cwd: ROOT, encoding: "utf8", timeout: 120000,
});
ok("lib/nl.hmoca 读得进、编译得过", 检查.status === 0, String(检查.stdout || "").slice(-120));

const 默认 = run("早啊~", "8", "2026", "12", "28", "晴，12°C", "0", "1");
const 默认出 = String(默认.stdout || "");
ok("默认寒暄：Kohane 首答 + 天气 + 黄历，不含塔罗",
  默认.status === 0
    && 默认出.includes("意图 寒暄")
    && 默认出.includes("人格 kohane/1")
    && 默认出.includes("Kohane 早上好")
    && 默认出.includes("天气 晴，12°C")
    && 默认出.includes("黄历 2026-12-28 农历冬月二十")
    && 默认出.includes("来源=lunar-javascript 1.8.3")
    && !默认出.includes("塔罗 "),
  "退出 " + 默认.status + " · " + 默认出.slice(0, 180));

const 塔一 = run("早啊~", "8", "2026", "12", "28", "晴", "1", "7");
const 塔二 = run("早啊~", "8", "2026", "12", "28", "晴", "1", "7");
const 塔三 = run("早啊~", "8", "2026", "12", "28", "晴", "1", "8");
const 塔行 = (s) => (String(s).split(/\r?\n/).find((l) => l.startsWith("塔罗 ")) || "");
const 塔行一 = 塔行(塔一.stdout);
ok("塔罗按种子可复现，五张牌位齐", 塔一.status === 0 && 塔行一 === 塔行(塔二.stdout)
  && ["过去", "现在", "未来", "建议", "环境"].every((p) => 塔行一.includes(p + "：")),
  "第一次 " + 塔行一);
ok("不同种子给出不同塔罗行", 塔行一 !== "" && 塔行一 !== 塔行(塔三.stdout),
  "种子 7 " + 塔行一 + " / 种子 8 " + 塔行(塔三.stdout));

const 离线 = run("早啊~", "8", "2025", "12", "25", "-", "0", "1");
const 离线出 = String(离线.stdout || "");
ok("天气缺数据时只降级这一项，首答与黄历照常",
  离线.status === 0
    && 离线出.includes("天气 天气暂时取不到")
    && 离线出.includes("Kohane 早上好")
    && 离线出.includes("黄历 黄历数据包未收录这一天（12-25）"),
  离线出.slice(0, 180));

const 天包 = run("早啊~", "8", "2026", "12", "28", "-", "0", "1");
const 天包出 = String(天包.stdout || "");
ok("离线天气数据包按日期给出样例，并记下来源与时间",
  天包.status === 0
    && 天包出.includes("天气 晴，12°C 来源=离线样例 时间=12-28")
    && 天包出.includes("Kohane 早上好")
    && 天包出.includes("黄历 2026-12-28 农历冬月二十"),
  天包出.slice(0, 180));

const 不懂 = run("请把那个东西处理一下", "8", "2026", "12", "28", "晴", "1", "1");
const 不懂出 = String(不懂.stdout || "");
ok("非寒暄文本走未识别回应，不带附加内容",
  不懂.status === 0
    && 不懂出.includes("意图 未识别")
    && 不懂出.includes("Kohane 这句话我还没听懂")
    && !不懂出.includes("天气 ")
    && !不懂出.includes("塔罗 "),
  不懂出.slice(0, 180));

const 无历 = run("晚安", "22", "2025", "1", "1", "多云", "0", "1");
const 无历出 = String(无历.stdout || "");
ok("黄历未收录的日期明说未收录，不回假数据",
  无历.status === 0
    && 无历出.includes("黄历 黄历数据包未收录这一天（1-1）")
    && 无历出.includes("Kohane 晚上好"),
  无历出.slice(0, 180));

ok("默认配置的塔罗由文本触发（说占卜即开）",
  ["塔罗", "占卜"].every((词) => {
    const r = run("早啊，来一次" + 词, "8", "2026", "12", "28", "晴", "0", "3");
    return r.status === 0 && String(r.stdout || "").includes("塔罗 过去：");
  }));

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
