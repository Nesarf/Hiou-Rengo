// 自然语言入口的联网支持判据（开发机）：日期、详细天气、真实黄历与五张塔罗。
//
// 假服务就在这一趟里（http.createServer，端口 0），子进程一律异步 spawn：spawnSync 会堵住
// 事件循环，子进程来请求假服务时没人应答（model-suggest-check 那一课）。天气/定位端点用
// HIREN_IP_URL、HIREN_GEO_URL、HIREN_WEATHER_URL 指到假服务，不碰公网。
//
// 覆盖（借不到 HMYR 运行时整体跳过并以 0 退出）：
//   一、黄历数据包：almanac/2026..2030.txt 存在；2026 有 365 条数据行、2028 有 366 条；
//       2027-01-01 离线入口给真实黄历；2025-01-01 明说未收录；
//   二、出口 IP 定位（未给地址）：只请求 /ip 与 /forecast；天气行各字段齐全；日期、真实黄历、
//       五张塔罗都在；请求里的经纬度来自 IP 定位；
//   三、地址定位：--地址 与 HIREN_LOCATION 都请求 /geo 不请求 /ip，地点去重后为
//       「北京，中国（地址）」，定位源=geocoding；地址查不到时退离线包；
//   四、显式天气（--天气 与旧位置参数）与 --离线 都不联网（0 请求）；
//   五、天气取不到（服务断连）：退 weather.txt，黄历与塔罗照常；
//   六、非寒暄命令：不请求定位与天气，也不出天气行；
//   七、塔罗：默认开；同日两次同结果；异日不同；--不要塔罗 关掉；--种子 7 与
//       lib/nl.hmoca 种子 7 的塔罗行一致；
//   八、参数错误：--日期 格式、不认识的参数、缺值、空文本都给用法并以 2 退出，不请求网络。
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HMYR = path.join(ROOT, "tools", "hmyr.mjs");
const NL = path.join(ROOT, "lib", "nl.hmoca");
const ALMANAC = path.join(ROOT, "almanac");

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

// 假数据：Open-Meteo 的形状，字段值与断言一一对应。
const 假IP = {
  ip: "203.0.113.9", city: "测试城", region: "测试省", country: "CN",
  loc: "30.6500,104.0600", org: "Test Net",
};
const 假地理 = {
  北京: { results: [{ name: "北京", admin1: "北京市", country: "中国", latitude: 39.9042, longitude: 116.4074 }] },
};
const 假天气 = {
  latitude: 30.65, longitude: 104.06, timezone: "Asia/Shanghai",
  current: {
    time: "2026-12-31T02:15", temperature_2m: 12.3, relative_humidity_2m: 56,
    apparent_temperature: 10.8, precipitation: 0, weather_code: 2, cloud_cover: 12,
    pressure_msl: 1015, wind_speed_10m: 8.2, wind_direction_10m: 180, wind_gusts_10m: 15.3,
  },
  daily: {
    weather_code: [2], temperature_2m_max: [13.2], temperature_2m_min: [5.1], uv_index_max: [2.4],
    sunrise: ["2026-12-31T07:30"], sunset: ["2026-12-31T16:58"], precipitation_probability_max: [3],
  },
};
const 名 = (v) => { const s = String(v || "").trim(); return s; };

let 请求们 = [];
const 服务 = http.createServer((req, res) => {
  const u = new URL(req.url, "http://fake.local");
  const 参数 = Object.fromEntries(u.searchParams.entries());
  请求们.push({ 路径: u.pathname, 参数 });
  const 答 = (obj, status = 200) => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(obj));
  };
  if (u.pathname === "/ip") return 答(假IP);
  if (u.pathname === "/geo") {
    const 命中 = 假地理[名(参数.name)];
    return 答(命中 || { results: [] });
  }
  if (u.pathname === "/forecast") return 答(假天气);
  return 答({ error: "not found" }, 404);
});

// 断连服务：收到请求就掐掉连接，用来量「天气取不到」。
const 断服务 = http.createServer((req) => { req.socket.destroy(); });

await new Promise((resolve) => 服务.listen(0, "127.0.0.1", resolve));
await new Promise((resolve) => 断服务.listen(0, "127.0.0.1", resolve));
const 基址 = "http://127.0.0.1:" + 服务.address().port;
const 断基址 = "http://127.0.0.1:" + 断服务.address().port;

const 跑入口 = (args, env补 = {}) => new Promise((resolve) => {
  const env = { ...process.env };
  delete env.HIREN_OFFLINE;
  delete env.HIREN_LOCATION;
  Object.assign(env, {
    HIREN_IP_URL: 基址 + "/ip",
    HIREN_GEO_URL: 基址 + "/geo",
    HIREN_WEATHER_URL: 基址 + "/forecast",
    HIREN_WEATHER_TIMEOUT: "4000",
  }, env补);
  const p = spawn(process.execPath, [HMYR, ...args], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  let 出 = "", 错 = "";
  p.stdout.on("data", (d) => { 出 += String(d); });
  p.stderr.on("data", (d) => { 错 += String(d); });
  const 钟 = setTimeout(() => { try { p.kill(); } catch { /* 已经退了 */ } }, 60000);
  p.on("close", (status) => { clearTimeout(钟); resolve({ status, stdout: 出, stderr: 错 }); });
  p.on("error", (e) => { clearTimeout(钟); resolve({ status: -1, stdout: 出, stderr: 错 + String(e) }); });
});

// 直接编 lib/nl.hmoca（不经 hmyr 入口），给「--种子 与直接传种子一致」当对照。
const 直接 = spawnSync(process.execPath, [
  HMYR, "--compile", NL, "早啊~", "8", "2026", "12", "31", "晴，10°C", "1", "7",
], { cwd: ROOT, encoding: "utf8", timeout: 120000 });
const 行 = (s, 前缀) => (String(s || "").split(/\r?\n/).find((l) => l.startsWith(前缀)) || "");
const 塔罗行 = (s) => 行(s, "塔罗 ");
const 天气行 = (s) => 行(s, "天气 ");

console.log("一、黄历数据包");
{
  const 年们 = [2026, 2027, 2028, 2029, 2030];
  const 都在 = 年们.every((y) => fs.existsSync(path.join(ALMANAC, y + ".txt")));
  const 数行 = (y) => fs.readFileSync(path.join(ALMANAC, y + ".txt"), "utf8")
    .split(/\r?\n/).filter((l) => l.trim() !== "" && !l.startsWith("#")).length;
  ok("almanac/2026..2030.txt 都在", 都在, 年们.join(" "));
  ok("2026 有 365 条数据行、2028 有 366 条",
    都在 && 数行(2026) === 365 && 数行(2028) === 366,
    "2026=" + 数行(2026) + " 2028=" + 数行(2028));

  请求们 = [];
  const 有历 = await 跑入口(["-[早~]-", "--日期", "2027-01-01", "--时", "8", "--离线"]);
  const 有历出 = String(有历.stdout || "");
  ok("2027-01-01 离线入口给真实黄历（带来源）",
     有历.status === 0
       && 有历出.includes("黄历 2027-01-01 农历")
       && /来源=lunar-javascript \d+\.\d+\.\d+/.test(有历出),
     "退出 " + 有历.status + " · " + 行(有历出, "黄历 ").slice(0, 80));

  const 无历 = await 跑入口(["-[早~]-", "--日期", "2025-01-01", "--时", "8", "--离线"]);
  const 无历出 = String(无历.stdout || "");
  ok("2025-01-01 明说未收录",
     无历.status === 0 && 无历出.includes("黄历 黄历数据包未收录这一天（1-1）"),
     "退出 " + 无历.status + " · " + 行(无历出, "黄历 ").slice(0, 80));
}

const 期望IP天气 = "天气 地点=测试城，测试省，CN（出口IP） 天气=多云 气温=12.3°C 体感=10.8°C 今日=5.1~13.2°C 湿度=56% 云量=12% 风=南风 8.2km/h（阵风15.3km/h） 降水=0.0mm（概率3%） 气压=1015hPa 紫外线=2.4 日出=07:30 日落=16:58 来源=open-meteo 定位源=ipinfo 时间=2026-12-31 02:15";
const 期望北京前缀 = "天气 地点=北京，中国（地址） 天气=多云 气温=12.3°C";
const 期望北京尾 = "来源=open-meteo 定位源=geocoding 时间=2026-12-31 02:15";

console.log("二、出口 IP 定位（未给地址）的详细天气");
let 默认出 = "";
{
  请求们 = [];
  const r = await 跑入口(["-[早~]-", "--日期", "2026-12-31", "--时", "8"]);
  默认出 = String(r.stdout || "");
  const 路径们 = 请求们.map((x) => x.路径);
  ok("只请求 /ip 与 /forecast，顺序是先定位再取天气",
     r.status === 0 && 路径们.join(",") === "/ip,/forecast",
     "退出 " + r.status + " · 请求 " + 路径们.join(","));
  const 预 = 请求们.find((x) => x.路径 === "/forecast");
  ok("/forecast 请求的经纬度来自 IP 定位",
     !!预 && 预.参数.latitude === "30.65" && 预.参数.longitude === "104.06"
       && 预.参数.timezone === "auto" && 预.参数.forecast_days === "1"
       && String(预.参数.current || "").includes("apparent_temperature")
       && String(预.参数.daily || "").includes("sunrise"),
     JSON.stringify(预 && 预.参数).slice(0, 160));
  ok("详细天气行各字段齐全（地点/天气/气温/体感/今日/湿度/云量/风与阵风/降水与概率/气压/紫外线/日出日落/来源/时间）",
     天气行(默认出) === 期望IP天气, "得到 " + 天气行(默认出));
  ok("日期行按 --日期 --时 补齐（2026-12-31 星期四）",
     默认出.includes("日期 2026-12-31 星期四"), 行(默认出, "日期 "));
  ok("当日黄历是包里的真实条目",
     默认出.includes("黄历 2026-12-31 农历冬月廿三") && 默认出.includes("来源=lunar-javascript 1.8.3"),
     行(默认出, "黄历 ").slice(0, 80));
  const 塔 = 塔罗行(默认出);
  ok("五张塔罗默认开且五个牌位齐全",
     ["过去", "现在", "未来", "建议", "环境"].every((p) => 塔.includes(p + "：")), 塔);
}

console.log("三、地址定位（--地址 与 HIREN_LOCATION）");
{
  请求们 = [];
  const r = await 跑入口(["-[早~]-", "--日期", "2026-12-31", "--时", "8", "--地址", "北京"]);
  const 出 = String(r.stdout || "");
  const 路径们 = 请求们.map((x) => x.路径);
  const 地理 = 请求们.find((x) => x.路径 === "/geo");
  ok("--地址 请求 /geo 与 /forecast，不请求 /ip",
     r.status === 0 && 路径们.join(",") === "/geo,/forecast",
     "退出 " + r.status + " · 请求 " + 路径们.join(","));
  ok("/geo 带 name=北京，/forecast 用查到的经纬度",
     !!地理 && 地理.参数.name === "北京" && 地理.参数.format === "json"
       && 请求们.some((x) => x.路径 === "/forecast" && x.参数.latitude === "39.9042" && x.参数.longitude === "116.4074"),
     JSON.stringify(地理 && 地理.参数).slice(0, 140));
  ok("地址定位天气行：地点去重为「北京，中国」，定位源=geocoding",
     天气行(出).startsWith(期望北京前缀) && 天气行(出).includes(期望北京尾) && 天气行(出).includes("风=南风 8.2km/h（阵风15.3km/h）"),
     天气行(出));

  请求们 = [];
  const 环 = await 跑入口(["-[早~]-", "--日期", "2026-12-31", "--时", "8"], { HIREN_LOCATION: "北京" });
  const 环出 = String(环.stdout || "");
  const 环路 = 请求们.map((x) => x.路径);
  ok("HIREN_LOCATION=北京 走同一条地址定位路，不请求 /ip",
     环.status === 0 && 环路.join(",") === "/geo,/forecast"
       && 天气行(环出).startsWith(期望北京前缀) && 天气行(环出).includes(期望北京尾),
     "退出 " + 环.status + " · 请求 " + 环路.join(",") + " · " + 天气行(环出).slice(0, 80));

  请求们 = [];
  const 缺 = await 跑入口(["-[早~]-", "--日期", "2026-12-28", "--时", "8", "--地址", "不存在的地方"]);
  const 缺出 = String(缺.stdout || "");
  ok("地址查不到：退离线天气包，不请求 /forecast 也不请求 /ip，黄历与塔罗照常",
     缺.status === 0
       && 请求们.map((x) => x.路径).join(",") === "/geo"
       && 天气行(缺出) === "天气 晴，12°C 来源=离线样例 时间=12-28"
       && 缺出.includes("黄历 2026-12-28 农历冬月二十")
       && 塔罗行(缺出).includes("过去："),
     "退出 " + 缺.status + " · 请求 " + 请求们.map((x) => x.路径).join(",") + " · " + 天气行(缺出));
}

console.log("四、显式天气与 --离线 都不联网");
{
  请求们 = [];
  const 显 = await 跑入口(["-[早~]-", "--日期", "2026-12-31", "--时", "8", "--天气", "晴，5°C"]);
  const 显出 = String(显.stdout || "");
  ok("--天气 原样显示、0 请求、黄历与塔罗照常",
     显.status === 0 && 请求们.length === 0
       && 天气行(显出) === "天气 晴，5°C"
       && 显出.includes("黄历 2026-12-31 农历冬月廿三")
       && 塔罗行(显出).includes("过去："),
     "退出 " + 显.status + " · 请求 " + 请求们.length + " · " + 天气行(显出));

  请求们 = [];
  const 旧 = await 跑入口(["-[早~]-", "多云转晴，3°C", "--日期", "2026-12-31", "--时", "8"]);
  const 旧出 = String(旧.stdout || "");
  ok("旧位置参数仍可传天气、0 请求",
     旧.status === 0 && 请求们.length === 0 && 天气行(旧出) === "天气 多云转晴，3°C",
     "退出 " + 旧.status + " · 请求 " + 请求们.length + " · " + 天气行(旧出));

  请求们 = [];
  const 离 = await 跑入口(["-[早~]-", "--日期", "2026-12-28", "--时", "8", "--离线"]);
  const 离出 = String(离.stdout || "");
  ok("--离线 0 请求，天气退 weather.txt",
     离.status === 0 && 请求们.length === 0
       && 天气行(离出) === "天气 晴，12°C 来源=离线样例 时间=12-28",
     "退出 " + 离.status + " · 请求 " + 请求们.length + " · " + 天气行(离出));
}

console.log("五、天气取不到时退离线包");
{
  请求们 = [];
  const r = await 跑入口(["-[早~]-", "--日期", "2026-12-28", "--时", "8"], {
    HIREN_IP_URL: 断基址 + "/ip",
    HIREN_GEO_URL: 断基址 + "/geo",
    HIREN_WEATHER_URL: 断基址 + "/forecast",
    HIREN_WEATHER_TIMEOUT: "1500",
  });
  const 出 = String(r.stdout || "");
  ok("定位/天气服务断连：退 weather.txt，黄历与五张塔罗照常，退出 0",
     r.status === 0
       && 天气行(出) === "天气 晴，12°C 来源=离线样例 时间=12-28"
       && 出.includes("黄历 2026-12-28 农历冬月二十")
       && 塔罗行(出).includes("过去："),
     "退出 " + r.status + " · " + 天气行(出) + " · " + 行(出, "黄历 ").slice(0, 60));
}

console.log("六、非寒暄命令不联网");
{
  请求们 = [];
  const r = await 跑入口(["-[列出 lib 目录]-", "--日期", "2026-12-31", "--时", "8"]);
  const 出 = String(r.stdout || "");
  ok("列目录：0 请求、无天气行、日期黄历塔罗也不掺",
     r.status === 0 && 请求们.length === 0
       && 出.includes("意图 列目录") && 出.includes("命令 list")
       && !出.includes("天气 ") && !出.includes("黄历 ") && !出.includes("塔罗 "),
     "退出 " + r.status + " · 请求 " + 请求们.length + " · " + 出.slice(0, 120));
}

console.log("七、塔罗默认开、按日期取种子");
{
  const 甲 = await 跑入口(["-[早~]-", "--日期", "2026-12-31", "--时", "8", "--离线"]);
  const 乙 = await 跑入口(["-[早~]-", "--日期", "2026-12-31", "--时", "8", "--离线"]);
  const 丙 = await 跑入口(["-[早~]-", "--日期", "2026-12-30", "--时", "8", "--离线"]);
  const 甲塔 = 塔罗行(甲.stdout), 乙塔 = 塔罗行(乙.stdout), 丙塔 = 塔罗行(丙.stdout);
  ok("同日两次塔罗行相同（种子按日期 YYYYMMDD）", 甲塔 !== "" && 甲塔 === 乙塔, 甲塔 + " / " + 乙塔);
  ok("异日塔罗行不同", 甲塔 !== "" && 丙塔 !== "" && 甲塔 !== 丙塔, 甲塔 + " / " + 丙塔);

  const 关 = await 跑入口(["-[早~]-", "--日期", "2026-12-31", "--时", "8", "--离线", "--不要塔罗"]);
  ok("--不要塔罗 时没有塔罗行", 关.status === 0 && 塔罗行(关.stdout) === "", 塔罗行(关.stdout));

  const 种 = await 跑入口(["-[早~]-", "--日期", "2026-12-31", "--时", "8", "--离线", "--种子", "7"]);
  const 直塔 = 塔罗行(直接.stdout);
  ok("--种子 7 与直接给 lib/nl.hmoca 种子 7 的塔罗行一致",
     种.status === 0 && 直塔 !== "" && 塔罗行(种.stdout) === 直塔,
     "入口 " + 塔罗行(种.stdout) + " / 直接 " + 直塔);
}

console.log("八、参数错误");
{
  请求们 = [];
  const 坏日 = await 跑入口(["-[早~]-", "--日期", "2026/12/31"]);
  ok("--日期 格式不对：用法错误、退出 2、0 请求",
     坏日.status === 2 && /--日期/.test(String(坏日.stderr || "")) && 请求们.length === 0,
     "退出 " + 坏日.status + " · " + String(坏日.stderr || "").slice(0, 80));

  const 坏参 = await 跑入口(["-[早~]-", "--foo"]);
  ok("不认识的参数：退出 2、0 请求",
     坏参.status === 2 && String(坏参.stderr || "").includes("不认识的参数") && 请求们.length === 0,
     "退出 " + 坏参.status + " · " + String(坏参.stderr || "").slice(0, 80));

  const 缺值 = await 跑入口(["-[早~]-", "--地址"]);
  ok("--地址 缺值：退出 2、0 请求",
     缺值.status === 2 && String(缺值.stderr || "").includes("--地址 后面缺值") && 请求们.length === 0,
     "退出 " + 缺值.status + " · " + String(缺值.stderr || "").slice(0, 80));

  const 空 = await 跑入口(["-[]-"]);
  ok("空文本：退出 2、0 请求",
     空.status === 2 && 请求们.length === 0, "退出 " + 空.status + " · " + String(空.stderr || "").slice(0, 80));
}

await new Promise((resolve) => 服务.close(resolve));
await new Promise((resolve) => 断服务.close(resolve));

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
