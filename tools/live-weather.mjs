// 详细天气（开发机）：HIREN 的自然语言入口取「用户地址的详细天气」时用它。
//
// 两条公开数据源，不需要 API key（HIREN 支持在场即可）：
//   · 天气：Open-Meteo forecast（当前 + 当日高低温、湿度、风与阵风、降水及概率、云量、
//     气压、紫外线、日出日落）；来源与数据时间写进结果行。
//   · 定位：有显式地址（--地址 或 HIREN_LOCATION）时用 Open-Meteo geocoding 正查；
//     没有时按本机出口 IP 用 ipinfo.io 定位（用户系统未开定位服务的情况）。
// 两个端点都可用环境变量改（测试假服务用）：HIREN_GEO_URL、HIREN_WEATHER_URL、HIREN_IP_URL。
// 超时毫秒 HIREN_WEATHER_TIMEOUT（默认 8000）。失败交回 { ok: false, 错 }，由调用方退到离线天气包。
const 默认地理 = "https://geocoding-api.open-meteo.com/v1/search";
const 默认天气 = "https://api.open-meteo.com/v1/forecast";
const 默认IP = "https://ipinfo.io/json";
const 默认超时 = 8000;

const 数 = (v, 位 = 1) => (typeof v === "number" && Number.isFinite(v) ? v.toFixed(位) : "?");
const 整 = (v) => (typeof v === "number" && Number.isFinite(v) ? String(Math.round(v)) : "?");
const 去重 = (册) => 册.filter((x, i) => typeof x === "string" && x.trim() !== "" && 册.indexOf(x) === i);

const 天气码 = {
  0: "晴", 1: "大部晴朗", 2: "多云", 3: "阴",
  45: "雾", 48: "雾凇",
  51: "小毛毛雨", 53: "毛毛雨", 55: "大毛毛雨", 56: "冻毛毛雨", 57: "强冻毛毛雨",
  61: "小雨", 63: "中雨", 65: "大雨", 66: "冻雨", 67: "强冻雨",
  71: "小雪", 73: "中雪", 75: "大雪", 77: "雪粒",
  80: "小阵雨", 81: "中阵雨", 82: "强阵雨", 85: "小阵雪", 86: "大阵雪",
  95: "雷阵雨", 96: "雷阵雨伴小冰雹", 99: "雷阵雨伴大冰雹",
};

const 风向 = (度) => {
  if (typeof 度 !== "number" || !Number.isFinite(度)) return "?";
  const 名 = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];
  return 名[Math.round((((度 % 360) + 360) % 360) / 45) % 8] + "风";
};

const 时分 = (s) => {
  if (typeof s !== "string") return "?";
  const m = s.match(/T(\d{2}:\d{2})/);
  return m ? m[1] : (s.length >= 5 ? s.slice(-5) : s);
};

const 拼 = (基, 参数) => 基 + (基.includes("?") ? "&" : "?") + new URLSearchParams(参数).toString();
const 原因 = (e) => String(e && (e.cause && e.cause.code ? e.cause.code : e.message ? e.message : e)).slice(0, 120);

async function 取JSON(网址, 超时) {
  const r = await fetch(网址, { signal: AbortSignal.timeout(超时), headers: { "user-agent": "HIREN/1.0" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

export async function 拿详细天气({ 地址 = "", 超时 = 默认超时 } = {}) {
  const 地 = 地址 || (process.env.HIREN_LOCATION || "");
  const 地源 = process.env.HIREN_GEO_URL || 默认地理;
  const 天源 = process.env.HIREN_WEATHER_URL || 默认天气;
  const IP源 = process.env.HIREN_IP_URL || 默认IP;
  const 钟 = Number(process.env.HIREN_WEATHER_TIMEOUT) > 0 ? Math.floor(Number(process.env.HIREN_WEATHER_TIMEOUT)) : 超时;
  try {
    let 地点;
    let 纬度;
    let 经度;
    let 定位;
    if (String(地).trim() !== "") {
      const j = await 取JSON(拼(地源, { name: String(地).trim(), count: "1", language: "zh", format: "json" }), 钟);
      const 中 = Array.isArray(j.results) ? j.results[0] : null;
      if (!中) return { ok: false, 错: "查不到这个地址：" + String(地).trim() };
      const 简名 = (s) => String(s || "").trim().replace(/[市省]$/, "");
      const 地名们 = [];
      for (const x of [中.name, 中.admin1, 中.country]) {
        const 项 = String(x || "").trim();
        if (项 !== "" && !地名们.some((y) => y === 项 || 简名(y) === 简名(项))) 地名们.push(项);
      }
      地点 = 地名们.join("，");
      纬度 = 中.latitude;
      经度 = 中.longitude;
      定位 = "地址";
    } else {
      const j = await 取JSON(IP源, 钟);
      const 坐标 = String(j.loc || "").split(",");
      if (坐标.length < 2 || 坐标.some((x) => !Number.isFinite(Number(x)))) {
        return { ok: false, 错: "出口 IP 定位没有经纬度" };
      }
      纬度 = Number(坐标[0]);
      经度 = Number(坐标[1]);
      地点 = 去重([j.city, j.region, j.country]).join("，") || "未知地点";
      定位 = "出口IP";
    }
    if (!Number.isFinite(Number(纬度)) || !Number.isFinite(Number(经度))) {
      return { ok: false, 错: "经纬度不是数" };
    }
    const 天 = await 取JSON(拼(天源, {
      latitude: String(纬度),
      longitude: String(经度),
      timezone: "auto",
      forecast_days: "1",
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,sunrise,sunset,precipitation_probability_max",
    }), 钟);
    const 当 = 天.current || {};
    const 日 = 天.daily || {};
    if (typeof 当.temperature_2m !== "number") return { ok: false, 错: "天气响应缺当前气温" };
    const 时 = typeof 当.time === "string" ? 当.time.replace("T", " ").slice(0, 16) : new Date().toISOString().slice(0, 16).replace("T", " ");
    const 描述 = 天气码[当.weather_code] || ("天气码" + String(当.weather_code));
    const 片 = [
      `地点=${地点}（${定位}）`,
      `天气=${描述}`,
      `气温=${数(当.temperature_2m)}°C`,
      `体感=${数(当.apparent_temperature)}°C`,
      `今日=${数(日.temperature_2m_min?.[0])}~${数(日.temperature_2m_max?.[0])}°C`,
      `湿度=${整(当.relative_humidity_2m)}%`,
      `云量=${整(当.cloud_cover)}%`,
      `风=${风向(当.wind_direction_10m)} ${数(当.wind_speed_10m)}km/h（阵风${数(当.wind_gusts_10m)}km/h）`,
      `降水=${数(当.precipitation)}mm（概率${整(日.precipitation_probability_max?.[0])}%）`,
      `气压=${数(当.pressure_msl, 0)}hPa`,
      `紫外线=${数(日.uv_index_max?.[0])}`,
      `日出=${时分(日.sunrise?.[0])}`,
      `日落=${时分(日.sunset?.[0])}`,
      `来源=open-meteo 定位源=${定位 === "地址" ? "geocoding" : "ipinfo"} 时间=${时}`,
    ];
    return { ok: true, 文本: 片.join(" "), 地点, 定位, 来源: "open-meteo" };
  } catch (e) {
    return { ok: false, 错: 原因(e) };
  }
}

export { 天气码, 风向, 时分 };
