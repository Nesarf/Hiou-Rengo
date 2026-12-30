// Myon 行协议的判据：HIREN 侧「一行输入 → 一整块应答」。
//
// 判据覆盖：三个库编译通过；宿主的单行寒暄、两行（寒暄 + 绘图）顺序、
// 空行跳过、未识别、绘图语法错误的块；没有结尾换行也能处理；宿主无输入；
// 库入口的退出码保留（绘图语法错误退 1）。宿主原型在开发机上模拟 Myon 的
// readline / write 两条口子，YNOK 汇编里的那个 Myon 本判据不碰。
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HMYR = path.join(ROOT, "tools", "hmyr.mjs");
const HOST = path.join(ROOT, "tools", "myon.mjs");
const CORE = path.join(ROOT, "lib", "nl_core.hmoca");
const NL = path.join(ROOT, "lib", "nl.hmoca");
const MYON = path.join(ROOT, "lib", "myon.hmoca");

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("  通过  " + label); }
  else { failed++; console.log("  不通过  " + label + (detail ? "  " + detail : "")); }
};

const where = spawnSync(process.execPath, [HMYR, "--where"], { cwd: ROOT, encoding: "utf8" });
if (where.status !== 0 || !/runtime\s+/.test(where.stdout || "")) {
  console.log("  跳过  借不到 HMYR 运行时：" + String(where.stderr || "").slice(0, 120));
  process.exit(0);
}

const 编译 = (文件) => spawnSync(process.execPath, [path.join(ROOT, "tools", "check.mjs"), 文件], {
  cwd: ROOT, encoding: "utf8", timeout: 120000,
});
for (const [标签, 路径] of [["lib/nl_core.hmoca", CORE], ["lib/nl.hmoca", NL], ["lib/myon.hmoca", MYON]]) {
  const 检 = 编译(路径);
  ok(标签 + " 读得进、编译得过", 检.status === 0, String(检.stdout || "").slice(-120));
}

const 时 = ["--时", "8", "--年", "2026", "--月", "12", "--日", "28", "--天气", "晴，12°C", "--源", "kbd-1"];
const 跑 = (输入, 参数 = 时) => spawnSync(process.execPath, [HOST, ...参数], {
  cwd: ROOT, encoding: "utf8", timeout: 120000, input: 输入,
});

const 热 = 跑("早啊~\n");
const 热出 = String(热.stdout || "");
ok("单行寒暄：宿主抬头、回声与 Kohane 首答齐全",
  热.status === 0
    && 热出.includes("Myon 宿主原型（HIREN 侧，开发机） 源=kbd-1")
    && 热出.includes("myon> 早啊~")
    && 热出.includes("意图 寒暄")
    && 热出.includes("命令 greet")
    && 热出.includes("日期 2026-12-28 星期一")
    && 热出.includes("Kohane 早上好")
    && 热出.includes("天气 晴，12°C")
    && 热出.includes("黄历 2026-12-28 农历冬月二十"),
  "退出 " + 热.status + " · " + 热出.slice(0, 200));

const 无天气时 = ["--时", "8", "--年", "2026", "--月", "12", "--日", "28", "--源", "kbd-1"];
const 天包 = 跑("早啊~\n", 无天气时);
const 天包出 = String(天包.stdout || "");
ok("未传天气时 Myon 宿主用离线天气包，并记来源与时间",
  天包.status === 0
    && 天包出.includes("天气 晴，12°C 来源=离线样例 时间=12-28")
    && 天包出.includes("Kohane 早上好"),
  天包出.slice(0, 220));

const 双 = 跑("早啊~\n渲染一个(x³-9x)/x!的图像\n");
const 双出 = String(双.stdout || "");
const 寒位 = 双出.indexOf("意图 寒暄");
const 绘位 = 双出.indexOf("意图 绘图");
ok("同一会话两行：两个块按输入顺序出现，回声各在块前",
  双.status === 0
    && 寒位 >= 0 && 绘位 > 寒位
    && 双出.indexOf("myon> 早啊~") < 寒位
    && 双出.indexOf("myon> 渲染一个(x³-9x)/x!的图像") < 绘位,
  双出.slice(0, 240));

ok("第二块是完整的绘图块：命令、域策略、点数、样例与图像都在",
  双出.includes("命令 plot")
    && 双出.includes("表达式 (x^3-9x)/x!")
    && 双出.includes("域策略 阶乘仅非负整数")
    && 双出.includes("点数 已定义 7 出界 1 未定义 54")
    && 双出.includes("样例 x=0 -> 0")
    && 双出.includes("x=4 -> 1.1667")
    && 双出.includes("图像")
    && 双出.includes("*")
    && 双出.includes("Kohane 画好了"),
  双出.slice(双出.indexOf("意图 绘图"), 双出.indexOf("意图 绘图") + 260));

const 空行 = 跑("\n\n早啊~\n\n");
const 空出 = String(空行.stdout || "");
ok("空行跳过：三个空行只产出一次回声与一个块",
  空行.status === 0
    && (空出.match(/^意图 /gm) || []).length === 1
    && (空出.match(/^myon> /gm) || []).length === 1,
  "回声 " + ((空出.match(/^myon> /gm) || []).length) + " 次、块 " + ((空出.match(/^意图 /gm) || []).length) + " 次");

const 不懂 = 跑("请把那个东西处理一下\n");
const 不懂出 = String(不懂.stdout || "");
ok("未识别文本给出未登记命令与 Kohane 询问",
  不懂.status === 0
    && 不懂出.includes("意图 未识别")
    && 不懂出.includes("命令 未登记")
    && 不懂出.includes("Kohane 这句话我还没听懂")
    && !不懂出.includes("塔罗 "),
  不懂出.slice(0, 180));

const 坏 = 跑("渲染一个(1+/x的图像\n");
const 坏出 = String(坏.stdout || "");
ok("绘图语法错误写在块里，宿主本身仍以 0 退出",
  坏.status === 0
    && 坏出.includes("命令 plot")
    && 坏出.includes("错误 ")
    && 坏出.includes("Kohane 这个式子我读不懂")
    && !坏出.includes("点数 已定义"),
  "退出 " + 坏.status + " · " + 坏出.slice(0, 220));

const 无尾 = 跑("早啊~");
ok("没有结尾换行时最后一行也照常处理",
  无尾.status === 0 && String(无尾.stdout || "").includes("意图 寒暄"),
  String(无尾.stdout || "").slice(0, 160));

const 没喂 = 跑("");
ok("没有输入时说明这一趟没有输入并以 0 退出",
  没喂.status === 0 && String(没喂.stdout || "").includes("（这一趟没有输入）"),
  String(没喂.stdout || "").slice(0, 160));

// 库入口直接跑：退出码要保留（绘图语法错误退 1），这是宿主 0 退出之外的另一半。
const 直 = spawnSync(process.execPath, [HMYR, "--compile", MYON, "渲染一个(1+/x的图像", "8", "2026", "12", "28", "晴", "1"], {
  cwd: ROOT, encoding: "utf8", timeout: 120000,
});
ok("lib/myon.hmoca 直接入口保留错误退出码 1",
  直.status === 1 && String(直.stdout || "").includes("错误 "),
  "退出 " + 直.status + " · " + String(直.stdout || "").slice(0, 160));

const 帮 = 跑("", ["--help"]);
ok("--help 给出用法并以 0 退出",
  帮.status === 0 && String(帮.stdout || "").includes("node tools/myon.mjs"),
  String(帮.stdout || "").slice(0, 120));

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
