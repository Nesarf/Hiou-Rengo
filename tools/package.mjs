#!/usr/bin/env node
// 把一个程序目录打成 zip：包里有 manifest.json 与它列出的全部文件。
//
// 用法：node tools/package.mjs <目录> --out <包.zip>
//
// 没有用外部 zip 库：包只需要 stored（不压缩）这一种条目，自己写中央目录与 CRC32
// 就能让任何 zip 工具读得动。时间戳固定为 1980-01-01，文件名用 UTF-8（通用标志位 11），
// 所以同一份目录两次打出的字节完全相同。清单来自 tools/manifest.mjs（同一个生成函数），
// 于是包里的文件与清单不会说两套话；输出文件自己不入清单。
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { 生成清单 } from "./manifest.mjs";

const 表 = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export const crc32 = (字节) => {
  let c = 0xffffffff;
  for (let i = 0; i < 字节.length; i++) c = 表[(c ^ 字节[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

export function 造包(根目录, 出路径) {
  const 根 = path.resolve(根目录);
  const 出 = path.resolve(出路径);
  const 清单 = 生成清单(根, 出);
  const 字节表 = [];
  const 名表 = [];
  const 加 = (名, 字节) => {
    名表.push(Buffer.from(名, "utf8"));
    字节表.push(字节);
  };
  加("manifest.json", Buffer.from(JSON.stringify(清单, null, 2) + "\n", "utf8"));
  for (const 项 of 清单.files) {
    const 绝对 = path.join(根, ...项.path.split("/"));
    const 字节 = fs.readFileSync(绝对);
    加(项.path, 字节);
  }

  const 局部 = [];
  const 中央 = [];
  let 偏移 = 0;
  const 时间 = 0;
  const 日期 = 0x21; // 1980-01-01
  for (let i = 0; i < 字节表.length; i++) {
    const 名 = 名表[i];
    const 字节 = 字节表[i];
    const 和 = crc32(字节);
    const 头 = Buffer.alloc(30);
    头.writeUInt32LE(0x04034b50, 0);
    头.writeUInt16LE(20, 4);
    头.writeUInt16LE(0x0800, 6);
    头.writeUInt16LE(0, 8);
    头.writeUInt16LE(时间, 10);
    头.writeUInt16LE(日期, 12);
    头.writeUInt32LE(和, 14);
    头.writeUInt32LE(字节.length, 18);
    头.writeUInt32LE(字节.length, 22);
    头.writeUInt16LE(名.length, 26);
    头.writeUInt16LE(0, 28);
    局部.push(头, 名, 字节);

    const 中 = Buffer.alloc(46);
    中.writeUInt32LE(0x02014b50, 0);
    中.writeUInt16LE(20, 4);
    中.writeUInt16LE(20, 6);
    中.writeUInt16LE(0x0800, 8);
    中.writeUInt16LE(0, 10);
    中.writeUInt16LE(时间, 12);
    中.writeUInt16LE(日期, 14);
    中.writeUInt32LE(和, 16);
    中.writeUInt32LE(字节.length, 20);
    中.writeUInt32LE(字节.length, 24);
    中.writeUInt16LE(名.length, 28);
    中.writeUInt16LE(0, 30);
    中.writeUInt16LE(0, 32);
    中.writeUInt16LE(0, 34);
    中.writeUInt16LE(0, 36);
    中.writeUInt32LE(0, 38);
    中.writeUInt32LE(偏移, 42);
    中央.push(中, 名);
    偏移 += 30 + 名.length + 字节.length;
  }
  const 体中 = Buffer.concat(局部);
  const 目 = Buffer.concat(中央);
  const 尾 = Buffer.alloc(22);
  尾.writeUInt32LE(0x06054b50, 0);
  尾.writeUInt16LE(0, 4);
  尾.writeUInt16LE(0, 6);
  尾.writeUInt16LE(字节表.length, 8);
  尾.writeUInt16LE(字节表.length, 10);
  尾.writeUInt32LE(目.length, 12);
  尾.writeUInt32LE(体中.length, 16);
  尾.writeUInt16LE(0, 20);
  const 包 = Buffer.concat([体中, 目, 尾]);
  fs.mkdirSync(path.dirname(出), { recursive: true });
  fs.writeFileSync(出, 包);
  return { 路径: 出, 字节数: 包.length, 文件数: 清单.files.length };
}

const 主 = () => {
  const 参数 = process.argv.slice(2);
  const 取 = (名) => {
    const i = 参数.indexOf(名);
    return i >= 0 ? 参数[i + 1] : null;
  };
  const 位置 = [];
  for (let i = 0; i < 参数.length; i++) {
    if (参数[i] === "--out") { i++; continue; }
    位置.push(参数[i]);
  }
  const 出 = 取("--out");
  if (位置.length !== 1 || !出) {
    console.error("用法: node tools/package.mjs <目录> --out <包.zip>");
    process.exit(2);
  }
  try {
    const 果 = 造包(位置[0], 出);
    console.log("wrote " + 果.路径 + "  (" + 果.文件数 + " files, " + 果.字节数 + " bytes)");
  } catch (e) {
    console.error("FAIL  cannot package " + 位置[0] + ": " + e.message);
    process.exit(1);
  }
};

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) 主();
