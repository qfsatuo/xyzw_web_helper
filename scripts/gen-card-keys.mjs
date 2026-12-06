#!/usr/bin/env node
import { createHmac, randomUUID } from "node:crypto";

const secret = process.env.CARD_KEY_SECRET || process.argv[2];
const expire = process.env.CARD_KEY_EXPIRE || process.argv[3] || "2027-12-31";
const count = Number(process.env.CARD_KEY_COUNT || process.argv[4] || 5);
const device = String(process.env.CARD_KEY_DEVICE || process.argv[5] || "")
  .trim()
  .toUpperCase();

if (!secret) {
  console.error(
    "缺少密钥：请用 CARD_KEY_SECRET 环境变量或在第一个参数传入",
  );
  process.exit(1);
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(expire)) {
  console.error("到期日格式应为 YYYY-MM-DD");
  process.exit(1);
}

const base64url = (value) =>
  Buffer.from(value, "utf8").toString("base64url");
const sign = (payload) =>
  createHmac("sha256", secret)
    .update(payload)
    .digest("base64url")
    .slice(0, 16);

for (let index = 0; index < count; index += 1) {
  const payload = base64url(
    JSON.stringify({
      id: randomUUID().slice(0, 8),
      exp: expire,
      ...(device ? { did: device } : {}),
    }),
  );
  console.log(`XYZW.${payload}.${sign(payload)}`);
}
