import { useEffect, useState } from "react";
type Rule = {
  field: string;
  op: string;
  value: number;
  values?: string[];
  mode?: string;
  actual?: number;
};
type Meta = { id: string; name: string; expiresAt?: string; rewards: string[] };
type Segment = Meta & {
  size: number | null;
  formation?: string;
  rules: Rule[];
  raw?: string[];
  unparsed: string[];
};
type Group = Meta & { source: string; challenges: Segment[] };
type Snapshot = {
  groups: Group[];
  updated?: string;
  copies: number;
  health?: string;
  total?: number;
};
type Result = {
  candidate: null | {
    coins: number;
    items: {
      id: number;
      name: string;
      copy?: string;
      owned: boolean;
      coins: number;
      tradeable?: boolean;
    }[];
    checks: Rule[];
  };
  incomplete: boolean;
  excluded: number;
  warnings: string[];
};
async function request<T>(path = "", body?: unknown): Promise<T> {
  const response = await fetch(
    "/api/challenges" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
function describe(r: Rule) {
  return [r.mode, r.field, r.values?.join(" or "), r.op, r.value]
    .filter((v) => v != null)
    .join(" ");
}
const date = (t?: string) =>
  t ? new Date(t).toLocaleString() : "Not supplied";
const expired = (t?: string) => Boolean(t && Date.parse(t) <= Date.now());
function Planner({ group, c }: { group: Group; c: Segment }) {
  const [size, setSize] = useState(c.size ?? 0),
    [buy, allow] = useState(false),
    [busy, wait] = useState(false);
  const [result, show] = useState<Result>(),
    [error, fail] = useState("");
  const ended = expired(group.expiresAt) || expired(c.expiresAt);
  return (
    <article className="segment">
      <small>
        {c.size ? c.size + " players" : "Size unknown"} · Formation{" "}
        {c.formation || "not supplied"}
      </small>
      <h2>{c.name}</h2>
      <p>
        Reward · {c.rewards.join(", ") || "Not supplied"}
        {c.expiresAt && " · Expires " + date(c.expiresAt)}
      </p>
      <ul>
        {(c.raw?.length ? c.raw : c.rules.map(describe)).map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
      {c.unparsed.length > 0 && (
        <p className="notice">
          Manual review required · {c.unparsed.join(" • ")}
        </p>
      )}
      {ended ? (
        <p>Expired</p>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            fail("");
            show(undefined);
            try {
              show(
                await request<Result>("/solve", {
                  groupId: group.id,
                  id: c.id,
                  size,
                  buy,
                }),
              );
            } catch (e) {
              fail(String(e));
            } finally {
              wait(false);
            }
          }}
        >
          {!c.size && (
            <label>
              Squad size from game
              <input
                type="number"
                required
                min="1"
                max="11"
                disabled={busy}
                value={size || ""}
                onChange={(e) => {
                  setSize(+e.target.value);
                  show(undefined);
                }}
              />
            </label>
          )}
          <label>
            Allow purchases at catalog prices
            <input
              type="checkbox"
              checked={buy}
              disabled={busy}
              onChange={(e) => {
                allow(e.target.checked);
                show(undefined);
              }}
            />
          </label>
          <button disabled={busy || !!c.unparsed.length}>
            {busy ? "Planning…" : "Solve Challenge"}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status">
          {result.candidate ? (
            <>
              <h3>
                Draft · {result.candidate.coins.toLocaleString()} additional
                coins
              </h3>
              {result.candidate.items.map((p) => (
                <div className="row" key={p.id}>
                  {p.name} #{p.id} {p.copy}
                  <span>
                    {p.owned
                      ? p.tradeable == null
                        ? "Owned"
                        : p.tradeable
                          ? "Tradeable"
                          : "Untradeable"
                      : "Buy · " + p.coins}
                  </span>
                </div>
              ))}
              {result.candidate.checks.map((r, i) => (
                <small key={i}>
                  {describe(r)} · draft {r.actual}
                </small>
              ))}
            </>
          ) : (
            <p>No draft found. Check owned items, labels and missing data.</p>
          )}
          {result.incomplete && (
            <p>Search limit reached. Cheapest selection unknown.</p>
          )}
          <small>{result.excluded} excluded for missing fields</small>
          <p className="notice">{result.warnings.join(" ")}</p>
        </div>
      )}
    </article>
  );
}
export default function Challenges() {
  const [revision, bump] = useState(0);
  const [data, set] = useState<Snapshot>(),
    [id, select] = useState(""),
    [q, search] = useState(""),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const load = async () => set(await request<Snapshot>());
  useEffect(() => {
    load().catch((e) => say(String(e)));
  }, []);
  const visible =
    data?.groups.filter((g) =>
      g.name.toLowerCase().includes(q.trim().toLowerCase()),
    ) ?? [];
  const group = visible.find((g) => g.id === id) || visible[0];
  async function upload(file: File, path: string) {
    wait(true);
    say("");
    try {
      const record = await request<{ id?: string }>(
        path,
        JSON.parse(await file.text()),
      );
      await load();
      bump((n) => n + 1);
      search("");
      if (record.id) select(record.id);
      say(record.id ? "Manual group saved" : "Inventory links saved");
    } catch (e) {
      say(e instanceof SyntaxError ? "Invalid JSON file" : String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="banner">
        <div>
          <small>FC 27 / WEEKLY & DAILY SBCs</small>
          <h1>Challenges</h1>
        </div>
        <div>
          <small>
            {data?.updated
              ? "DataFluxor snapshot · " + date(data.updated)
              : "No provider snapshot"}
          </small>
          <b>
            {data?.groups.length ?? 0} groups · {data?.copies ?? 0} linked
            copies
          </b>
          {data?.health && data.health !== "ok" && (
            <small>Source status · {data.health}</small>
          )}
        </div>
      </div>
      <main className="sbc">
        <section>
          <input
            type="search"
            aria-label="Find group"
            placeholder="Find a group"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className="groupList">
            {visible.map((g) => (
              <button
                key={g.id}
                aria-pressed={group?.id === g.id}
                onClick={() => select(g.id)}
              >
                {g.name}
                <small>
                  {g.source} · {g.challenges.length}{" "}
                  {expired(g.expiresAt) ? "· Expired" : ""}
                </small>
              </button>
            ))}
          </div>
          <details>
            <summary>Import JSON</summary>
            <p>
              Manual groups use your imported club.{" "}
              <a href="/marquee-demo.json" download>
                Fictional format example
              </a>
            </p>
            <label>
              Challenge group
              <input
                type="file"
                disabled={busy}
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) upload(f, "/manual");
                }}
              />
            </label>
            <label>
              Inventory links
              <input
                type="file"
                disabled={busy}
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) upload(f, "/links");
                }}
              />
            </label>
          </details>
          {message && <p role="status">{message}</p>}
        </section>
        {group ? (
          <div key={group.id + ":" + revision}>
            <article>
              <small>
                {group.source} ·{" "}
                {group.id === "fixture"
                  ? "Synthetic demo inventory"
                  : "My Club · FC 27 imported inventory"}
              </small>
              <h2>{group.name}</h2>
              <p>
                Expires · {date(group.expiresAt)}
                <br />
                Group reward · {group.rewards.join(", ") || "Not supplied"}
              </p>
              <p className="notice">
                Drafts only. Chemistry, formation and in-game eligibility are
                unverified. No submissions.
              </p>
            </article>
            {!group.challenges.length && (
              <p>No individual challenges supplied.</p>
            )}
            <div className="segments">
              {group.challenges.map((c) => (
                <Planner key={c.id} group={group} c={c} />
              ))}
            </div>
          </div>
        ) : (
          <p>{data ? "No matching groups" : "Loading…"}</p>
        )}
      </main>
    </>
  );
}
