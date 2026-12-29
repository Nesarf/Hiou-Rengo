// OnlySign 的签这一侧（S.M.Y.T. 在出包时用）。
//
// 容器形状照 Yunooka 的 design/SIGN.txt 第三节：
//   0   YUNOSG2 加一个 0，共 8 字节
//   8   u16 版本（1）
//   10  u8 算法（2 = Ed25519）
//   11  u8 公钥号（0 = 第二段里那一个常量）
//   12  32 字节：被签对象的 SHA-256
//   44  64 字节：Ed25519 的 R || S，签的是前 44 字节
// 摘要先比，再验签；对象变一位会被摘要挡下，摘要与签名一起被换会被验签挡下。
//
// 用法：
//   node tools/onlysign.mjs pub   --seed <种子文件> | --seed-hex <64位十六进制>
//   node tools/onlysign.mjs sign  <对象文件> --out <签名文件> --seed <种子>
//   node tools/onlysign.mjs verify <对象文件> <签名文件> [--pub <公钥文件> | --pub-hex <64位>]
// 公钥缺省读 lycoris/onlysign.pub。种子是 32 字节原文件或 64 位十六进制文本。
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 魔数 = Buffer.from("YUNOSG2\0", "latin1");
const 头长 = 44;
const 签长 = 64;
const 总长 = 头长 + 签长;
const 缺省公钥 = path.join(ROOT, "lycoris", "onlysign.pub");

export function 私钥从种子(种子) {
  if (!Buffer.isBuffer(种子) || 种子.length !== 32) throw new Error("种子应当是 32 字节");
  const der = Buffer.concat([
    Buffer.from("302e020100300506032b657004220420", "hex"),
    种子,
  ]);
  return crypto.createPrivateKey({ key: der, format: "der", type: "pkcs8" });
}

export function 公钥从种子(种子) {
  const spki = crypto.createPublicKey(私钥从种子(种子)).export({ format: "der", type: "spki" });
  return Buffer.from(spki.subarray(spki.length - 32));
}

export function 公钥对象(公) {
  if (!Buffer.isBuffer(公) || 公.length !== 32) throw new Error("公钥应当是 32 字节");
  const der = Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"),
    公,
  ]);
  return crypto.createPublicKey({ key: der, format: "der", type: "spki" });
}

export function 签名容器(对象字节, 种子) {
  const 摘 = crypto.createHash("sha256").update(对象字节).digest();
  const 头 = Buffer.alloc(头长);
  魔数.copy(头, 0);
  头.writeUInt16LE(1, 8);
  头.writeUInt8(2, 10);
  头.writeUInt8(0, 11);
  摘.copy(头, 12);
  const 签 = crypto.sign(null, 头, 私钥从种子(种子));
  return Buffer.concat([头, 签]);
}

export function 验容器(对象字节, 容器, 公) {
  if (!Buffer.isBuffer(容器) || 容器.length !== 总长) return { ok: false, why: "容器长度" };
  if (!容器.subarray(0, 8).equals(魔数)) return { ok: false, why: "魔数" };
  if (容器.readUInt16LE(8) !== 1) return { ok: false, why: "版本" };
  if (容器.readUInt8(10) !== 2) return { ok: false, why: "算法" };
  if (容器.readUInt8(11) !== 0) return { ok: false, why: "公钥号" };
  const 摘 = crypto.createHash("sha256").update(对象字节).digest();
  if (!crypto.timingSafeEqual(摘, 容器.subarray(12, 44))) return { ok: false, why: "摘要" };
  const 好 = crypto.verify(null, 容器.subarray(0, 头长), 公钥对象(公), 容器.subarray(头长));
  return 好 ? { ok: true, why: "通过" } : { ok: false, why: "签名" };
}

export function 读种子(路径) {
  const 原 = fs.readFileSync(路径);
  if (原.length === 32) return 原;
  const 字 = 原.toString("utf8").trim();
  if (/^[0-9a-fA-F]{64}$/.test(字)) return Buffer.from(字, "hex");
  throw new Error("种子既不是 32 字节原文件，也不是 64 位十六进制：" + 路径);
}

export function 读公钥(路径) {
  const 原 = fs.readFileSync(路径);
  if (原.length === 32) return 原;
  const 字 = 原.toString("utf8").trim();
  if (/^[0-9a-fA-F]{64}$/.test(字)) return Buffer.from(字, "hex");
  throw new Error("公钥既不是 32 字节原文件，也不是 64 位十六进制：" + 路径);
}

function 参值(参, 名) {
  const i = 参.indexOf(名);
  return i >= 0 ? 参[i + 1] : undefined;
}

function 主() {
  const 参 = process.argv.slice(2);
  const 式 = 参[0];
  if (式 === "pub") {
    const 种路 = 参值(参, "--seed");
    const 种字 = 参值(参, "--seed-hex");
    const 种 = 种字 ? Buffer.from(种字, "hex") : 读种子(种路);
    console.log(公钥从种子(种).toString("hex"));
    return 0;
  }
  if (式 === "sign") {
    const 对象 = 参[1];
    const 出 = 参值(参, "--out");
    const 种路 = 参值(参, "--seed");
    const 种字 = 参值(参, "--seed-hex");
    if (!对象 || !出 || (!种路 && !种字)) {
      console.error("用法: node tools/onlysign.mjs sign <对象文件> --out <签名文件> --seed <种子> | --seed-hex <64位>");
      return 2;
    }
    if (种字 && !/^[0-9a-fA-F]{64}$/.test(种字)) { console.error("种子十六进制应当是 64 位"); return 2; }
    const 种 = 种字 ? Buffer.from(种字, "hex") : 读种子(种路);
    const 签 = 签名容器(fs.readFileSync(对象), 种);
    fs.mkdirSync(path.dirname(path.resolve(出)), { recursive: true });
    fs.writeFileSync(出, 签);
    console.log("签名 " + 对象 + " -> " + 出 + "  " + 签.length + " 字节");
    return 0;
  }
  if (式 === "verify") {
    const 对象 = 参[1];
    const 签路 = 参[2];
    const 公路 = 参值(参, "--pub") || 缺省公钥;
    const 公字 = 参值(参, "--pub-hex");
    if (!对象 || !签路) {
      console.error("用法: node tools/onlysign.mjs verify <对象文件> <签名文件> [--pub <公钥文件> | --pub-hex <64位>]");
      return 2;
    }
    let 公;
    if (公字) {
      if (!/^[0-9a-fA-F]{64}$/.test(公字)) { console.error("公钥十六进制应当是 64 位"); return 2; }
      公 = Buffer.from(公字, "hex");
    } else {
      公 = 读公钥(公路);
    }
    const 果 = 验容器(fs.readFileSync(对象), fs.readFileSync(签路), 公);
    console.log((果.ok ? "通过" : "不通过") + " " + 果.why);
    return 果.ok ? 0 : 1;
  }
  console.error("用法: node tools/onlysign.mjs <pub|sign|verify> ...");
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(主());
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(2);
  }
}
