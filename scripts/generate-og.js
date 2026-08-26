#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const WIDTH = 1200;
const HEIGHT = 630;
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUTPUT = path.join(ROOT, "static", "images", "og-kucedra.png");

const glyphs = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  N: ["10001", "11001", "11001", "10101", "10011", "10011", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
};

function blend(buffer, x, y, color, alpha) {
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return;
  const index = (y * WIDTH + x) * 3;
  const inverse = 1 - alpha;
  buffer[index] = Math.trunc(buffer[index] * inverse + color[0] * alpha);
  buffer[index + 1] = Math.trunc(buffer[index + 1] * inverse + color[1] * alpha);
  buffer[index + 2] = Math.trunc(buffer[index + 2] * inverse + color[2] * alpha);
}

function drawWord(buffer, word, x, y, scale = 3) {
  let cursor = x;
  for (const character of word) {
    const glyph = glyphs[character];
    glyph.forEach((values, row) => {
      [...values].forEach((value, column) => {
        if (value !== "1") return;
        for (let offsetY = 0; offsetY < scale; offsetY += 1) {
          for (let offsetX = 0; offsetX < scale; offsetX += 1) {
            blend(buffer, cursor + column * scale + offsetX, y + row * scale + offsetY, [230, 230, 230], 0.94);
          }
        }
      });
    });
    cursor += 7 * scale;
  }
}

function createPixels() {
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 3);
  const ellipses = [[350, 108], [308, 141], [266, 176], [224, 212], [182, 249]];
  const angle = -0.22;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);

  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const dx = (x - 930) / 710;
      const dy = (y - 302) / 430;
      const haze = Math.exp(-(dx * dx + dy * dy) * 2);
      const vignette = Math.max(0, 1 - Math.hypot((x - WIDTH / 2) / 830, (y - HEIGHT / 2) / 500));
      const grain = (((x * 73856093) ^ (y * 19349663) ^ 31) & 255) / 255 - 0.5;
      const base = 9 + 21 * haze + 3 * vignette + grain * 2;
      const index = (y * WIDTH + x) * 3;
      const channel = Math.max(0, Math.min(255, Math.trunc(base)));
      pixels[index] = channel;
      pixels[index + 1] = channel;
      pixels[index + 2] = channel;

      if (x < 560) continue;
      const localX = x - 940;
      const localY = y - 308;
      const rotatedX = localX * cosine - localY * sine;
      const rotatedY = localX * sine + localY * cosine;
      for (const [radiusX, radiusY] of ellipses) {
        const distance = Math.abs(Math.hypot(rotatedX / radiusX, rotatedY / radiusY) - 1);
        if (distance < 0.0055) blend(pixels, x, y, [154, 154, 154], (0.0055 - distance) * 38);
      }
      const curve = 426 - 0.00042 * (x - 760) ** 2 + 18 * Math.sin((x - 560) * 0.009);
      const distanceToCurve = Math.abs(y - curve);
      if (distanceToCurve < 1.25) blend(pixels, x, y, [178, 178, 178], (1.25 - distanceToCurve) * 0.22);
    }
  }
  drawWord(pixels, "KUCEDRA", 78, 76, 3);
  for (let tickX = 78; tickX < 456; tickX += 32) {
    for (let tickY = 548; tickY < 551; tickY += 1) blend(pixels, tickX, tickY, [130, 130, 130], 0.55);
  }
  return pixels;
}

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let crc = index;
  for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(name, payload) {
  const type = Buffer.from(name, "ascii");
  const length = Buffer.alloc(4);
  const checksum = Buffer.alloc(4);
  length.writeUInt32BE(payload.length);
  checksum.writeUInt32BE(crc32(Buffer.concat([type, payload])));
  return Buffer.concat([length, type, payload, checksum]);
}

function encodePng(pixels) {
  const rowSize = WIDTH * 3;
  const rows = Buffer.alloc((rowSize + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y += 1) {
    const destination = y * (rowSize + 1);
    rows[destination] = 0;
    pixels.copy(rows, destination + 1, y * rowSize, (y + 1) * rowSize);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(rows, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const output = encodePng(createPixels());
await fs.writeFile(OUTPUT, output);
console.log(`Generated static/images/og-kucedra.png (${Math.floor(output.length / 1024)} KiB)`);
