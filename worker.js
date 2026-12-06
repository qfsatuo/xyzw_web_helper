const CARD_KEY_PREFIX = "XYZW";

function base64UrlDecode(value) {
  const text = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = text + "=".repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++)
    bytes[index] = binary.charCodeAt(index);
  return new TextDecoder().decode(bytes);
}

async function cardKeySignature(secret, payload) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)),
  );
  return btoa(String.fromCharCode(...digest))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
    .slice(0, 16);
}

async function handleCardKey(request, env) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "cache-control": "no-store",
  };
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (request.method !== "POST")
    return new Response(JSON.stringify({ ok: false, error: "方法不支持" }), {
      status: 405,
      headers,
    });
  const secret = env?.CARD_KEY_SECRET;
  if (!secret)
    return new Response(
      JSON.stringify({ ok: false, error: "服务端未配置卡密密钥" }),
      { status: 500, headers },
    );
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "请求格式错误" }), {
      status: 400,
      headers,
    });
  }
  const key = String(body?.key || "").trim();
  const parts = key.split(".");
  if (parts.length !== 3 || parts[0] !== CARD_KEY_PREFIX)
    return new Response(JSON.stringify({ ok: false, error: "卡密格式不正确" }), {
      status: 400,
      headers,
    });
  const [, payloadPart, signature] = parts;
  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(payloadPart));
  } catch {
    payload = null;
  }
  if (!payload || typeof payload.exp !== "string")
    return new Response(JSON.stringify({ ok: false, error: "卡密内容损坏" }), {
      status: 400,
      headers,
    });
  const expected = await cardKeySignature(secret, payloadPart);
  if (expected !== signature)
    return new Response(JSON.stringify({ ok: false, error: "卡密无效" }), {
      status: 403,
      headers,
    });
  const device = String(body?.device || "").trim().toUpperCase();
  if (payload.did && String(payload.did).toUpperCase() !== device)
    return new Response(
      JSON.stringify({ ok: false, error: "卡密与当前设备不匹配" }),
      { status: 403, headers },
    );
  const expireAt = Date.parse(`${payload.exp}T23:59:59Z`);
  if (!Number.isFinite(expireAt) || expireAt < Date.now())
    return new Response(
      JSON.stringify({ ok: false, error: `卡密已于 ${payload.exp} 过期` }),
      { status: 403, headers },
    );
  return new Response(
    JSON.stringify({ ok: true, expires: payload.exp, id: payload.id || "" }),
    { headers },
  );
}

async function handleCardKeyGenerate(request, env) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "cache-control": "no-store",
  };
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (request.method !== "POST")
    return new Response(JSON.stringify({ ok: false, error: "方法不支持" }), {
      status: 405,
      headers,
    });
  const secret = env?.CARD_KEY_SECRET;
  const password = env?.CARD_KEY_ADMIN_PASSWORD;
  if (!secret || !password)
    return new Response(
      JSON.stringify({ ok: false, error: "服务端未配置卡密生成环境变量" }),
      { status: 500, headers },
    );
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "请求格式错误" }), {
      status: 400,
      headers,
    });
  }
  if (String(body?.password || "") !== password)
    return new Response(JSON.stringify({ ok: false, error: "管理密码错误" }), {
      status: 403,
      headers,
    });
  const expire = String(body?.expire || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expire))
    return new Response(
      JSON.stringify({ ok: false, error: "到期日格式应为 YYYY-MM-DD" }),
      { status: 400, headers },
    );
  if (Date.parse(`${expire}T23:59:59Z`) < Date.now())
    return new Response(JSON.stringify({ ok: false, error: "到期日已过去" }), {
      status: 400,
      headers,
    });
  const count = Math.min(200, Math.max(1, Number(body?.count) || 1));
  const device = String(body?.device || "").trim().toUpperCase();
  const keys = [];
  for (let index = 0; index < count; index += 1) {
    const payload = base64UrlEncode(
      JSON.stringify({
        id: crypto.randomUUID().slice(0, 8),
        exp: expire,
        ...(device ? { did: device } : {}),
      }),
    );
    keys.push(`${CARD_KEY_PREFIX}.${payload}.${await cardKeySignature(secret, payload)}`);
  }
  return new Response(
    JSON.stringify({ ok: true, expire, device, keys }),
    { headers },
  );
}

function base64UrlEncode(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/link-games/")) {
      return handleGameResource(request);
    }

    if (url.pathname === "/api/card-key/verify") {
      return handleCardKey(request, env);
    }

    if (url.pathname === "/api/card-key/generate") {
      return handleCardKeyGenerate(request, env);
    }

    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, X-Requested-With",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const proxies = [
      {
        prefix: "/api/hortor-ucenter",
        target: "https://comb-platform.hortorgames.com",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 12; ALN-AL80 Build/HUAWEIALN-AL80; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/114.0.5735.196 Mobile Safari/537.36",
          Accept: "application/json",
          Host: "ucenter-app-server.hortorgames.com",
          "Content-Type": "application/json; charset=utf-8",
        },
      },
      {
        prefix: "/api/weixin-long",
        target: "https://long.open.weixin.qq.com",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 7.0; Mi-4c Build/NRD90M; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/53.0.2785.49 Mobile MQQBrowser/6.2 TBS/043632 Safari/537.36 MicroMessenger/6.6.1.1220(0x26060135) NetType/WIFI Language/zh_CN",
          Accept: "*/*",
          Referer: "https://open.weixin.qq.com/",
        },
      },
      {
        prefix: "/api/weixin",
        target: "https://open.weixin.qq.com",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 7.0; Mi-4c Build/NRD90M; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/53.0.2785.49 Mobile MQQBrowser/6.2 TBS/043632 Safari/537.36 MicroMessenger/6.6.1.1220(0x26060135) NetType/WIFI Language/zh_CN",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
          Referer: "https://open.weixin.qq.com/",
        },
      },
      {
        prefix: "/api/hortor",
        target: "https://comb-platform.hortorgames.com",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 12; 23117RK66C Build/V417IR; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/95.0.4638.74 Mobile Safari/537.36",
          Accept: "*/*",
          Host: "comb-platform.hortorgames.com",
          Connection: "keep-alive",
          "Content-Type": "text/plain; charset=utf-8",
          Origin: "https://open.weixin.qq.com",
          Referer: "https://open.weixin.qq.com/",
        },
      },
    ].sort((a, b) => b.prefix.length - a.prefix.length);

    const proxy = proxies.find((p) => url.pathname.startsWith(p.prefix));

    if (proxy) {
      const targetUrl = new URL(proxy.target);
      targetUrl.pathname = url.pathname.replace(proxy.prefix, "") || "/";
      targetUrl.search = url.search;

      const newHeaders = new Headers(request.headers);

      Object.entries(proxy.headers).forEach(([key, value]) => {
        newHeaders.set(key, value);
      });

      if (proxy.headers.Host) {
        newHeaders.set("Host", proxy.headers.Host);
      }

      const newRequest = new Request(targetUrl.toString(), {
        method: request.method,
        headers: newHeaders,
        body: request.body,
        redirect: "follow",
      });

      try {
        const response = await fetch(newRequest);

        const newResponse = new Response(response.body, response);
        Object.entries(corsHeaders).forEach(([key, value]) => {
          newResponse.headers.set(key, value);
        });

        return newResponse;
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404, headers: corsHeaders });
  },
};

export function gameResourceTarget(value, method) {
  const url = new URL(value);
  const prefix = "/api/link-games/";
  if (!url.pathname.startsWith(prefix))
    throw new Error("Unsupported resource path");
  const path = url.pathname.slice(prefix.length);
  if (path === "manifest" && ["GET", "HEAD", "POST"].includes(method)) {
    return new URL(
      `https://xxz-xyzw.hortorgames.com/login/manifest${url.search}`,
    );
  }
  const hosts = {
    assets: "xxz-xyzw-res.hortorgames.com",
    "ali-assets": "xxz-xyzw-alires.hortorgames.com",
    wxmini: "wxmini-resource.hortorgames.com",
    scripts: "xyzw11001.baby",
  };
  const slash = path.indexOf("/");
  const alias = path.slice(0, slash);
  if (
    slash < 0 ||
    !Object.hasOwn(hosts, alias) ||
    !["GET", "HEAD"].includes(method)
  )
    throw new Error("Unsupported resource request");
  const target = new URL(`https://${hosts[alias]}`);
  target.pathname = path.slice(slash);
  target.search = url.search;
  return target;
}

export async function handleGameResource(request, fetcher = fetch) {
  let target;
  try {
    target = gameResourceTarget(request.url, request.method);
  } catch {
    return new Response("Unsupported game resource", { status: 400 });
  }
  const headers = new Headers();
  for (const key of ["accept", "content-type"]) {
    const value = request.headers.get(key);
    if (value && value.length < 1024) headers.set(key, value);
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort, { once: true });
  if (request.signal.aborted) abort();
  const timeout = setTimeout(abort, 65000);
  const cleanup = () => {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", abort);
  };
  try {
    let body;
    if (request.method === "POST") {
      if (Number(request.headers.get("content-length")) > 65536)
        throw new Error("Request too large");
      const chunks = [];
      let size = 0;
      const input = request.body?.getReader();
      if (input) {
        while (true) {
          const { value, done } = await input.read();
          if (done) break;
          size += value.byteLength;
          if (size > 65536) {
            await input.cancel();
            throw new Error("Request too large");
          }
          chunks.push(value);
        }
      }
      body = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
      }
    }
    const upstream = await fetcher(target, {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      signal: controller.signal,
    });
    const responseHeaders = new Headers({
      "x-game-status": String(upstream.status),
      "cache-control": "no-store",
      "content-type":
        upstream.headers.get("content-type") || "application/octet-stream",
    });
    if (upstream.headers.has("location"))
      responseHeaders.set("x-game-location", upstream.headers.get("location"));
    if (!upstream.body || request.method === "HEAD") {
      await upstream.body?.cancel();
      cleanup();
      return new Response(null, { headers: responseHeaders });
    }
    const reader = upstream.body.getReader();
    let bytes = 0;
    const stream = new ReadableStream({
      async pull(output) {
        try {
          const { value, done } = await reader.read();
          if (done) {
            cleanup();
            output.close();
            return;
          }
          bytes += value.byteLength;
          if (bytes > 32 * 1024 * 1024) {
            controller.abort();
            await reader.cancel();
            throw new Error("Game resource too large");
          }
          output.enqueue(value);
        } catch (error) {
          cleanup();
          output.error(error);
        }
      },
      async cancel() {
        cleanup();
        controller.abort();
        await reader.cancel();
      },
    });
    return new Response(stream, { headers: responseHeaders });
  } catch {
    cleanup();
    return new Response("Game resource request failed", {
      status: 502,
      headers: { "x-game-status": "502" },
    });
  }
}
