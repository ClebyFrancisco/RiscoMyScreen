const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function crc32(buf) {
  let crc = ~0;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function createPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const i = row + 1 + x * 4;
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;
      const inScreen = nx > 0.18 && nx < 0.78 && ny > 0.22 && ny < 0.72;
      const pen =
        Math.abs((ny - 0.78) - -0.7 * (nx - 0.72)) < 0.06 && nx > 0.55 && ny > 0.55;
      if (pen) {
        raw[i] = 232;
        raw[i + 1] = 168;
        raw[i + 2] = 56;
        raw[i + 3] = 255;
      } else if (inScreen) {
        raw[i] = 244;
        raw[i + 1] = 241;
        raw[i + 2] = 234;
        raw[i + 3] = 255;
      } else {
        raw[i] = 15;
        raw[i + 1] = 28;
        raw[i + 2] = 46;
        raw[i + 3] = 255;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const out = path.join(__dirname, "../apps/desktop/src-tauri/icons");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "icon.png"), createPng(1024));
console.log("wrote", path.join(out, "icon.png"));
