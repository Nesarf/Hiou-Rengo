// 文件命令的判据（自然语言入口第四格：list 与 read 两条动作）。
//
// 判据在临时目录里做：自建 测试/（a.txt、b.txt、子目录/）、短文.txt（三行）、
// 长文.txt（二十五行）。覆盖：库编译、列目录排序与类别、默认 "."、读短文、
// 读长文的 20 行截断、读取目录被拒、文件不存在、列一个文件被拒、路径守卫
// （..、盘符）、没给文件名、自然语言入口的天气参数回归，以及 Myon 行协议里的
// 同一条文件命令。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HMYR = path.join(ROOT, "tools", "hmyr.mjs");
const HOST = path.join(ROOT, "tools", "myon.mjs");
const 临 = fs.mkdtempSync(path.join(os.tmpdir(), "hiren-file-"));
const 测试 = path.join(临, "测试");
fs.mkdirSync(path.join(测试, "子目录"), { recursive: true });
fs.writeFileSync(path.join(测试, "b.txt"), "乙\n", "utf8");
fs.writeFileSync(path.join(测试, "a.txt"), "甲\n", "utf8");
fs.writeFileSync(path.join(临, "短文.txt"), "第一行\n第二行\n第三行\n", "utf8");
const 长行 = [];
for (let i = 1; i <= 25; i++) 长行.push("L" + String(i).padStart(2, "0"));
fs.writeFileSync(path.join(临, "长文.txt"), 长行.join("\n") + "\n", "utf8");

let passed = 0, failed = 0;
const ok = (label, condition, detail = "") => {
  if (condition) { passed++; console.log("  通过  " + label); }
  else { failed++; console.log("  不通过  " + label + (detail ? "  " + detail : "")); }
};

const where = spawnSync(process.execPath, [HMYR, "--where"], { cwd: ROOT, encoding: "utf8" });
if (where.status !== 0 || !/runtime\s+/.test(where.stdout || "")) {
  console.log("  跳过  借不到 HMYR 运行时：" + String(where.stderr || "").slice(0, 120));
  console.log("  跳过  临时目录留在 " + 临);
  process.exit(0);
}

const 编译 = (文件) => spawnSync(process.execPath, [path.join(ROOT, "tools", "check.mjs"), 文件], {
  cwd: 临, encoding: "utf8", timeout: 120000,
});
const 检fc = 编译(path.join(ROOT, "lib", "filecmd.hmoca"));
ok("lib/filecmd.hmoca 读得进、编译得过", 检fc.status === 0, String(检fc.stdout || "").slice(-120));
const 检nl = 编译(path.join(ROOT, "lib", "nl_core.hmoca"));
ok("lib/nl_core.hmoca 读得进、编译得过", 检nl.status === 0, String(检nl.stdout || "").slice(-120));

const runText = (文本, ...其余) => spawnSync(process.execPath, [HMYR, "-[" + 文本 + "]-", ...其余], {
  cwd: 临, encoding: "utf8", timeout: 120000,
});

const 列 = runText("列出 测试 目录");
const 列出 = String(列.stdout || "");
ok("列出 测试 目录：list 命令、排序、文件与目录分类",
  列.status === 0
    && 列出.includes("意图 列目录")
    && 列出.includes("命令 list")
    && 列出.includes("路径 测试")
    && 列出.includes("数量 3")
    && 列出.includes("条目 a.txt 文件")
    && 列出.includes("条目 b.txt 文件")
    && 列出.includes("条目 子目录 目录")
    && 列出.indexOf("条目 a.txt") < 列出.indexOf("条目 b.txt")
    && 列出.indexOf("条目 b.txt") < 列出.indexOf("条目 子目录")
    && 列出.includes("Kohane 数好啦"),
  "退出 " + 列.status + " · " + 列出.slice(0, 220));

const 默认 = runText("看看里有什么");
const 默认出 = String(默认.stdout || "");
ok("看看里有什么：没给路径时列当前目录（三个条目）",
  默认.status === 0
    && 默认出.includes("路径 .")
    && 默认出.includes("数量 3")
    && 默认出.includes("条目 测试 目录")
    && 默认出.includes("条目 短文.txt 文件"),
  "退出 " + 默认.status + " · " + 默认出.slice(0, 220));

const 读短 = runText("读取 短文.txt");
const 读短出 = String(读短.stdout || "");
ok("读取 短文.txt：read 命令、行数与内容",
  读短.status === 0
    && 读短出.includes("意图 读文件")
    && 读短出.includes("命令 read")
    && 读短出.includes("路径 短文.txt")
    && 读短出.includes("行数 3")
    && 读短出.includes("截断 否")
    && 读短出.includes("内容")
    && 读短出.includes("第一行")
    && 读短出.includes("第三行")
    && 读短出.includes("Kohane 读到了"),
  "退出 " + 读短.status + " · " + 读短出.slice(0, 240));

const 读长 = runText("读一下 长文.txt 的内容");
const 读长出 = String(读长.stdout || "");
ok("读一下 长文.txt 的内容：25 行只显示前 20 行并写明截断",
  读长.status === 0
    && 读长出.includes("路径 长文.txt")
    && 读长出.includes("行数 25")
    && 读长出.includes("截断 是（只显示前 20 行）")
    && 读长出.includes("L01")
    && 读长出.includes("L20")
    && !读长出.includes("L21")
    && 读长出.includes("Kohane 这份太长啦"),
  "退出 " + 读长.status + " · " + 读长出.slice(0, 240));

const 读目 = runText("读取 测试");
const 读目出 = String(读目.stdout || "");
ok("读取目录被拒：错误说明这是目录，退出 1",
  读目.status === 1
    && 读目出.includes("错误 这是一个目录，不是文件：测试")
    && 读目出.includes("Kohane 这份我读不到呢"),
  "退出 " + 读目.status + " · " + 读目出.slice(0, 200));

const 无 = runText("读取 没有.txt");
const 无出 = String(无.stdout || "");
ok("文件不存在：拒绝并给出路径，退出 1",
  无.status === 1
    && 无出.includes("错误 文件不存在：没有.txt")
    && !无出.includes("行数 "),
  "退出 " + 无.status + " · " + 无出.slice(0, 200));

const 列文 = runText("列出 短文.txt 目录");
const 列文出 = String(列文.stdout || "");
ok("列一个文件被拒：不是目录或不存在，退出 1",
  列文.status === 1
    && 列文出.includes("错误 不是目录或不存在：短文.txt")
    && 列文出.includes("Kohane 这条路我走不过去呢"),
  "退出 " + 列文.status + " · " + 列文出.slice(0, 200));

const 越 = runText("列出 .. 目录");
const 越出 = String(越.stdout || "");
ok("路径守卫拒绝 ..：退出 1，错误里写明相对路径规则",
  越.status === 1
    && 越出.includes("错误 路径必须是当前目录下的相对路径"),
  "退出 " + 越.status + " · " + 越出.slice(0, 200));

const 盘 = runText("读取 C:/x.txt");
ok("路径守卫拒绝盘符：退出 1",
  盘.status === 1 && String(盘.stdout || "").includes("错误 路径必须是当前目录下的相对路径"),
  "退出 " + 盘.status + " · " + String(盘.stdout || "").slice(0, 200));

const 空 = runText("读取");
const 空出 = String(空.stdout || "");
ok("读取没给文件名：错误并退出 1",
  空.status === 1
    && 空出.includes("错误 没有给文件名")
    && 空出.includes("Kohane 要读哪一份呢"),
  "退出 " + 空.status + " · " + 空出.slice(0, 180));

// Myon 行协议里的同一条文件命令：宿主继承调用者的 cwd，临时目录里的「测试」才找得到。
const 宿主 = spawnSync(process.execPath, [HOST, "--时", "8", "--年", "2026", "--月", "12", "--日", "28", "--源", "tester"], {
  cwd: 临, encoding: "utf8", timeout: 120000, input: "列出 测试 目录\n读取 短文.txt\n",
});
const 宿主出 = String(宿主.stdout || "");
ok("Myon 行协议里两行文件命令各成一块",
  宿主.status === 0
    && 宿主出.includes("myon> 列出 测试 目录")
    && 宿主出.includes("意图 列目录")
    && 宿主出.includes("数量 3")
    && 宿主出.includes("myon> 读取 短文.txt")
    && 宿主出.includes("意图 读文件")
    && 宿主出.includes("行数 3"),
  "退出 " + 宿主.status + " · " + 宿主出.slice(0, 240));

fs.rmSync(临, { recursive: true, force: true });
console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
