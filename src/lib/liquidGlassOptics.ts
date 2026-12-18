export type BezelProfile = "convexSquircle" | "convexCircle" | "concave" | "lip";

export interface SnellLutOptions {
  samples?: number;
  profile?: BezelProfile;
  ior?: number;
  thickness?: number;
}

export interface SnellLutResult {
  lut: number[];
  maxDisplacement: number;
}

export interface DisplacementFieldOptions extends SnellLutOptions {
  bezelRatio?: number;
  cornerRadiusRatio?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function smootherstep(x: number): number {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Normalized bezel height y = f(x) from outer edge (x = 0) to flat interior (x = 1).
 * Convex squircle y = (1 - (1 - x)^4)^(1/4) eliminates sharp refraction seams.
 */
export function evaluateBezelHeight(
  x: number,
  profile: BezelProfile = "convexSquircle",
): number {
  const t = clamp(x, 0, 1);
  if (profile === "convexCircle") {
    return Math.sqrt(Math.max(0, 1 - Math.pow(1 - t, 2)));
  }
  const squircle = Math.pow(Math.max(0, 1 - Math.pow(1 - t, 4)), 0.25);
  if (profile === "convexSquircle") {
    return squircle;
  }
  const concave = 1 - squircle;
  if (profile === "concave") {
    return concave;
  }
  const blend = smootherstep(t);
  return squircle * (1 - blend) + concave * blend;
}

/**
 * Solves Snell's law (n1 * sin(theta1) = n2 * sin(theta2)) across a 1D bezel
 * slice and returns a normalized [-1, 1] radial refraction magnitude LUT.
 */
export function computeSnellDisplacementLut(
  options: SnellLutOptions = {},
): SnellLutResult {
  const samples = Math.max(16, Math.round(options.samples ?? 64));
  const profile: BezelProfile = options.profile ?? "convexSquircle";
  const ior = Math.max(1.05, options.ior ?? 1.5);
  const thickness = Math.max(0.05, options.thickness ?? 0.65);

  const raw: number[] = [];
  const delta = 0.001;
  let maxDisplacement = 0;

  for (let i = 0; i < samples; i++) {
    const x = i / (samples - 1);
    const xSample = clamp(x, delta, 1 - delta);
    const y = evaluateBezelHeight(xSample, profile);
    const yPlus = evaluateBezelHeight(xSample + delta, profile);
    const yMinus = evaluateBezelHeight(xSample - delta, profile);
    const slope = (yPlus - yMinus) / (2 * delta);
    const theta1 = Math.atan(slope);
    const sinTheta2 = clamp(Math.sin(theta1) / ior, -1, 1);
    const theta2 = Math.asin(sinTheta2);
    const shift = Math.tan(theta1 - theta2) * (y + thickness);
    raw.push(shift);
    maxDisplacement = Math.max(maxDisplacement, Math.abs(shift));
  }

  // Smoothly taper the inner seam (x -> 1) to exact zero displacement
  raw[samples - 1] = 0;

  const normalizer = maxDisplacement > 1e-6 ? maxDisplacement : 1;
  const lut = raw.map((val) => clamp(val / normalizer, -1, 1));
  return { lut, maxDisplacement };
}

function sampleLut(lut: number[], t: number): number {
  if (lut.length === 0) return 0;
  const scaled = clamp(t, 0, 1) * (lut.length - 1);
  const idx = Math.floor(scaled);
  const next = Math.min(lut.length - 1, idx + 1);
  const frac = scaled - idx;
  return lut[idx] * (1 - frac) + lut[next] * frac;
}

/**
 * Generates an RGBA 2D optical displacement texture encoding polar Snell
 * refraction vectors in R/G (128 = zero shift). Flat interiors remain exact 128.
 */
export function buildSquircleDisplacementField(
  size: number,
  options: DisplacementFieldOptions = {},
): Uint8Array {
  const dim = Math.max(16, Math.round(size));
  const bezelRatio = clamp(options.bezelRatio ?? 0.22, 0.04, 0.48);
  const cornerRadiusRatio = clamp(options.cornerRadiusRatio ?? 0.22, 0.04, 0.48);
  const { lut } = computeSnellDisplacementLut(options);

  const rgba = new Uint8Array(dim * dim * 4);
  const boxHalf = 0.5 - cornerRadiusRatio;
  const bezelWidth = bezelRatio * 0.5;

  for (let py = 0; py < dim; py++) {
    const v = (py + 0.5) / dim - 0.5;
    for (let px = 0; px < dim; px++) {
      const u = (px + 0.5) / dim - 0.5;
      const offset = (py * dim + px) * 4;

      const ax = Math.abs(u);
      const ay = Math.abs(v);
      const qx = ax - boxHalf;
      const qy = ay - boxHalf;

      let sd: number;
      let gx: number;
      let gy: number;

      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy);
        sd = len - cornerRadiusRatio;
        gx = len > 1e-6 ? (qx / len) * Math.sign(u || 1) : Math.SQRT1_2 * Math.sign(u || 1);
        gy = len > 1e-6 ? (qy / len) * Math.sign(v || 1) : Math.SQRT1_2 * Math.sign(v || 1);
      } else if (qx >= qy) {
        sd = qx - cornerRadiusRatio;
        gx = u >= 0 ? 1 : -1;
        gy = 0;
      } else {
        sd = qy - cornerRadiusRatio;
        gx = 0;
        gy = v >= 0 ? 1 : -1;
      }

      const distInward = -sd;
      if (distInward <= 0 || distInward >= bezelWidth) {
        rgba[offset] = 128;
        rgba[offset + 1] = 128;
        rgba[offset + 2] = 128;
        rgba[offset + 3] = 255;
        continue;
      }

      const t = distInward / bezelWidth;
      const mag = sampleLut(lut, t);

      rgba[offset] = clamp(Math.round(128 - gx * mag * 127), 0, 255);
      rgba[offset + 1] = clamp(Math.round(128 - gy * mag * 127), 0, 255);
      rgba[offset + 2] = 128;
      rgba[offset + 3] = 255;
    }
  }

  return rgba;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function writeUint32BE(target: Uint8Array, offset: number, val: number) {
  target[offset] = (val >>> 24) & 0xff;
  target[offset + 1] = (val >>> 16) & 0xff;
  target[offset + 2] = (val >>> 8) & 0xff;
  target[offset + 3] = val & 0xff;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(4 + 4 + data.length + 4);
  writeUint32BE(chunk, 0, data.length);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeUint32BE(chunk, 8 + data.length, crc);
  return chunk;
}

function deflateStoredZlib(raw: Uint8Array): Uint8Array {
  const MAX_BLOCK = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_BLOCK));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  let pos = 0;
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let srcPos = 0;
  for (let b = 0; b < blockCount; b++) {
    const remaining = raw.length - srcPos;
    const len = Math.min(MAX_BLOCK, remaining);
    const isFinal = b === blockCount - 1 ? 1 : 0;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    if (len > 0) {
      out.set(raw.subarray(srcPos, srcPos + len), pos);
      pos += len;
      srcPos += len;
    }
  }

  writeUint32BE(out, pos, adler32(raw));
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Encodes an uncompressed RGBA PNG data URI usable inside SVG <feImage>
 * filters both in browser Chromium Skia and in headless unit tests.
 */
export function encodeRgbaPngDataUrl(
  width: number,
  height: number,
  rgba: Uint8Array,
): string {
  const stride = width * 4 + 1;
  const rawScanlines = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    rawScanlines[rowStart] = 0; // Filter type 0 (None)
    rawScanlines.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }

  const ihdr = new Uint8Array(13);
  writeUint32BE(ihdr, 0, width);
  writeUint32BE(ihdr, 4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makePngChunk("IHDR", ihdr);
  const idatChunk = makePngChunk("IDAT", deflateStoredZlib(rawScanlines));
  const iendChunk = makePngChunk("IEND", new Uint8Array(0));

  const png = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length,
  );
  let p = 0;
  png.set(signature, p);
  p += signature.length;
  png.set(ihdrChunk, p);
  p += ihdrChunk.length;
  png.set(idatChunk, p);
  p += idatChunk.length;
  png.set(iendChunk, p);

  return `data:image/png;base64,${bytesToBase64(png)}`;
}

const DATA_URL_CACHE = new Map<string, string>();

export function getLiquidGlassDisplacementMapDataUrl(
  preset: "standard" | "strong" = "standard",
): string {
  const cached = DATA_URL_CACHE.get(preset);
  if (cached) return cached;

  const size = 96;
  const field =
    preset === "strong"
      ? buildSquircleDisplacementField(size, {
          samples: 64,
          profile: "lip",
          ior: 1.52,
          thickness: 0.72,
          bezelRatio: 0.28,
          cornerRadiusRatio: 0.44,
        })
      : buildSquircleDisplacementField(size, {
          samples: 64,
          profile: "convexSquircle",
          ior: 1.5,
          thickness: 0.62,
          bezelRatio: 0.22,
          cornerRadiusRatio: 0.22,
        });

  const url = encodeRgbaPngDataUrl(size, size, field);
  DATA_URL_CACHE.set(preset, url);
  return url;
}
