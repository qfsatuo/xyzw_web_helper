const STORAGE_KEY = "xyzw.cardKey";
const DEVICE_KEY = "xyzw.deviceId";

function fnv1a(text, seed) {
  let hash = seed;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

export function deviceFingerprint() {
  const parts = [
    navigator.userAgent,
    navigator.platform || "",
    navigator.language || "",
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    String(new Date().getTimezoneOffset()),
    String(navigator.hardwareConcurrency || ""),
    String(navigator.deviceMemory || ""),
  ].join("|");
  const first = fnv1a(parts, 0x811c9dc5);
  const second = fnv1a(`${parts}#salt`, 0x9e3779b9);
  return `${first}-${second}`.toUpperCase();
}

export function deviceId() {
  let value = localStorage.getItem(DEVICE_KEY);
  if (!value) {
    value = deviceFingerprint();
    localStorage.setItem(DEVICE_KEY, value);
  }
  return value;
}

export function savedCardKey() {
  return localStorage.getItem(STORAGE_KEY) || "";
}

export function saveCardKey(key) {
  if (key) localStorage.setItem(STORAGE_KEY, key);
  else localStorage.removeItem(STORAGE_KEY);
}

export async function verifyCardKey(key) {
  const response = await fetch("/api/card-key/verify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: String(key || "").trim(), device: deviceId() }),
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.ok) {
    throw new Error(payload?.error || `校验失败（HTTP ${response.status}）`);
  }
  return payload;
}
