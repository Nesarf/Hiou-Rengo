#!/usr/bin/env node
// 黄历数据包生成器（开发机）：把 lunar-javascript 的每日黄历落成 almanac/<年>.txt。
//
// 运行时只读生成出来的数据包（lib/nl_core.hmoca 的 NL_黄历内容）；本脚本不进 YNOK 镜像，
// 也不在每次应答里跑。重新生成时先准备依赖：
//   npm install --prefix <临时目录> lunar-javascript@1.8.3
//   LUNAR_JS=<临时目录>/node_modules/lunar-javascript node tools/almanac-gen.mjs --from 2026 --to 2030
//
// 数据行：月-日|正文|来源。正文里用全角「｜」分栏；字段都是 lunar-javascript 的现成
// 查询（农历、干支、生肖、节气、值神、建除、宜、忌、冲煞、方位、胎神、彭祖百忌、星宿、禄）。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 参数 = process.argv.slice(2);
const 取 = (名, 默) => {
  const i = 参数.indexOf(名);
  return i >= 0 && i + 1 < 参数.length ? 参数[i + 1] : 默;
};
const 起年 = Number(取("--from", "2026"));
const 止年 = Number(取("--to", "2030"));
const 出目录 = path.resolve(根, 取("--out", "almanac"));
if (!Number.isInteger(起年) || !Number.isInteger(止年) || 起年 > 止年) {
  console.error("用法: node tools/almanac-gen.mjs --from 2026 --to 2030 [--out almanac]");
  process.exit(2);
}

const 需 = createRequire(import.meta.url);
const 包目录 = process.env.LUNAR_JS || "lunar-javascript";
let Lunar;
try {
  ({ Lunar } = 需(包目录));
} catch (e) {
  console.error("读不到 lunar-javascript（" + 包目录 + "）：" + e.message);
  console.error("先在临时目录装好：npm install --prefix <临时目录> lunar-javascript@1.8.3");
  console.error("再跑：LUNAR_JS=<临时目录>/node_modules/lunar-javascript node tools/almanac-gen.mjs");
  process.exit(2);
}

const 源 = "lunar-javascript 1.8.3";
const 双 = (n) => (n < 10 ? "0" + n : String(n));
const 括号 = (s) => {
  const m = String(s).match(/\(([^)]+)\)/);
  return m ? m[1] : "";
};

function 一行(y, m, d) {
  const l = Lunar.fromDate(new Date(y, m - 1, d));
  const 月名 = l.getMonthInChinese();
  const 日名 = l.getDayInChinese();
  const 段 = [];
  段.push(`${y}-${双(m)}-${双(d)} 农历${月名}月${日名}`);
  段.push(`${l.getYearInGanZhi()}年 ${l.getMonthInGanZhi()}月 ${l.getDayInGanZhi()}日`);
  段.push(`生肖${l.getYearShengXiao()}`);
  const 节气 = l.getJieQi();
  if (节气) 段.push(`节气${节气}`);
  段.push(`值神 ${l.getDayTianShen()}（${l.getDayTianShenType()}·${l.getDayTianShenLuck()}）`);
  段.push(`建除 ${l.getZhiXing()}`);
  const 宜 = l.getDayYi();
  const 忌 = l.getDayJi();
  段.push(`宜 ${宜.length ? 宜.join(" ") : "无"}`);
  段.push(`忌 ${忌.length ? 忌.join(" ") : "无"}`);
  段.push(`冲${l.getDayChongShengXiao()}（${括号(l.getDayChongDesc())}）煞${l.getDaySha()}`);
  段.push(`方位 财神=${l.getDayPositionCaiDesc()} 喜神=${l.getDayPositionXiDesc()} 福神=${l.getDayPositionFuDesc()}`);
  段.push(`胎神 ${l.getDayPositionTai()}`);
  段.push(`彭祖百忌 ${l.getPengZuGan()}；${l.getPengZuZhi()}`);
  段.push(`星宿 ${l.getXiu()}宿（${l.getXiuLuck()}）`);
  段.push(`禄 ${l.getDayLu()}`);
  return `${双(m)}-${双(d)}|${段.join("｜")}|${源}`;
}

fs.mkdirSync(出目录, { recursive: true });
for (let y = 起年; y <= 止年; y += 1) {
  const 行 = [];
  行.push(`# 黄历数据包：${y} 年（公历 ${y}-01-01 至 ${y}-12-31）`);
  行.push(`# 每行：月-日|正文|来源；正文用全角「｜」分栏。生成器 tools/almanac-gen.mjs，来源 ${源}。`);
  const 天数 = new Date(y, 2, 0).getDate() === 29 ? 366 : 365;
  const 起 = new Date(y, 0, 1);
  for (let i = 0; i < 天数; i += 1) {
    const d = new Date(y, 0, 1 + i);
    行.push(一行(d.getFullYear(), d.getMonth() + 1, d.getDate()));
  }
  const 目标 = path.join(出目录, y + ".txt");
  fs.writeFileSync(目标, 行.join("\n") + "\n", "utf8");
  console.log(`写 ${path.relative(根, 目标)}：${天数} 天，${fs.statSync(目标).size} 字节`);
}
