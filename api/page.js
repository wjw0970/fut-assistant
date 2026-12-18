// Only the outbound subprocess loads the secret. Never send headers or error bodies to storage.
const key = process.env.DATAFLUXOR_API_KEY?.trim();
if (!key) process.exit(2);
try {
  const [path, query] = process.argv[2].startsWith("sbcs")
    ? process.argv[2].split("?")
    : ["cards", process.argv[2]];
  if (!/^(cards|sbcs(\/[a-zA-Z0-9_-]+)?)$/.test(path)) process.exit(4);
  const url = new URL("https://datafluxor.com/api/v1/fut/" + path);
  url.search = query || "";
  const res = await fetch(url, {
    headers: { "X-API-Key": key },
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  const retry = res.headers.get("retry-after");
  const payload = res.ok ? await res.json() : null;
  const data = payload?.success ? payload.data : null;
  const json = JSON.stringify({ status: res.status, retry, data });
  if (json.includes(key)) process.exit(3);
  process.stdout.write(json);
} catch {
  process.exit(1);
}
