import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const customSourceArg = process.argv[2];
const sourcePng = customSourceArg
  ? path.resolve(rootDir, customSourceArg)
  : path.join(rootDir, 'public', 'giza-logo.png');
const targetIco = path.join(rootDir, 'electron', 'icon.ico');
const targetPng = path.join(rootDir, 'electron', 'icon.png');

if (!fs.existsSync(sourcePng)) {
  console.error(`Missing source PNG (${sourcePng}) — cannot build Windows icon.`);
  process.exit(1);
}

const pngBuffer = fs.readFileSync(sourcePng);

// Validate PNG signature
const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
if (!pngBuffer.subarray(0, 8).equals(pngSig)) {
  console.error(`${sourcePng} is not a valid PNG image.`);
  process.exit(1);
}

// Read PNG IHDR width & height
const width = pngBuffer.readUInt32BE(16);
const height = pngBuffer.readUInt32BE(20);

// Build standard Windows Vista/10/11 PNG-compressed ICO container (1 entry, 256px/native)
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0); // Reserved
icoHeader.writeUInt16LE(1, 2); // Type: 1 = ICO
icoHeader.writeUInt16LE(1, 4); // Image count: 1

const dirEntry = Buffer.alloc(16);
dirEntry.writeUInt8(width >= 256 ? 0 : width, 0); // 0 encodes 256px
dirEntry.writeUInt8(height >= 256 ? 0 : height, 1);
dirEntry.writeUInt8(0, 2); // Color palette
dirEntry.writeUInt8(0, 3); // Reserved
dirEntry.writeUInt16LE(1, 4); // Color planes
dirEntry.writeUInt16LE(32, 6); // Bits per pixel
dirEntry.writeUInt32LE(pngBuffer.length, 8); // Size of PNG payload
dirEntry.writeUInt32LE(22, 12); // Offset (6 + 16 = 22)

fs.mkdirSync(path.dirname(targetIco), { recursive: true });
fs.writeFileSync(targetIco, Buffer.concat([icoHeader, dirEntry, pngBuffer]));
fs.copyFileSync(sourcePng, targetPng);

console.log(`Built Windows icon (${width}x${height}) -> electron/icon.ico & electron/icon.png`);
