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
  slots?: string[];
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
  review?: string[];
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
      {!ended && group.id !== "fixture" && !c.unparsed.length && (
        <Validate group={group} c={c} />
      )}
      <details open={group.id === "fixture"}>
        <summary>Basic draft · ignores chemistry and formation</summary>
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
      </details>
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
        path === "/copies"
          ? { csv: await file.text() }
          : JSON.parse(await file.text()),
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
          {!!data?.review?.length && (
            <details>
              <summary>
                {data.review.length} linked copies need eligibility review
              </summary>
              <p style={{ overflowWrap: "anywhere" }}>
                {data.review.join(", ")}
              </p>
            </details>
          )}
          <Batch
            onSaved={async () => {
              await load();
              bump((n) => n + 1);
            }}
          />
          <details>
            <summary>Import inventory or challenges</summary>
            <p>
              After importing your FC 27 catalog, merge owned copies using CSV
              with header <code>id,copy,tradeable,locked,eligibility</code>.
              Include every copy of each changed card. Existing locks stay
              active.
            </p>
            <label>
              Owned copies CSV
              <input
                type="file"
                accept=".csv"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) upload(file, "/copies");
                }}
              />
            </label>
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
            <GroupPlanner group={group} />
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
type GroupDraft = {
  status: "optimal" | "feasible" | "incomplete" | "no-match";
  elapsedMs: number;
  steps: number;
  excluded: number;
  gaps: string[];
  coins: number | null;
  purchases: { name: string; coins: number; id: number }[];
  squads: {
    name: string;
    formation: string;
    rating: number | null;
    chemistry: number;
    checks: (Rule & { pass: boolean })[];
    items: {
      name: string;
      id: number;
      slot: string;
      rating: number;
      version?: string;
      owned: boolean;
      coins: number;
      copy?: string;
      tradeable?: boolean;
      chemistry: number;
    }[];
  }[];
};
const templates: Record<string, string> = {
  "4-4-2": "GK LB CB CB RB LM CM CM RM ST ST",
  "4-3-3": "GK LB CB CB RB CM CM CM LW ST RW",
  "4-2-3-1": "GK LB CB CB RB CDM CDM CAM CAM CAM ST",
  "4-3-1-2": "GK LB CB CB RB CM CM CM CAM ST ST",
  "3-5-2": "GK CB CB CB LM CDM CDM RM CAM ST ST",
};
function GroupPlanner({ group }: { group: Group }) {
  const [slots, edit] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      group.challenges.map((c) => [
        c.id,
        c.slots?.join(" ") ||
          (c.formation && Object.hasOwn(templates, c.formation)
            ? templates[c.formation]
            : ""),
      ]),
    ),
  );
  const [buy, allow] = useState(false),
    [busy, wait] = useState(false),
    [draft, show] = useState<GroupDraft>(),
    [error, fail] = useState("");
  const practice = group.id === "fixture";
  const blocked =
    expired(group.expiresAt) ||
    group.challenges.some((c) => expired(c.expiresAt) || c.unparsed.length > 0);
  if (group.challenges.length !== 4) return null;
  return (
    <article className="groupPlanner">
      <small>FOUR SQUADS · ONE INVENTORY</small>
      <h2>Group plan</h2>
      <p>
        {practice
          ? "Fictional practice uses a dedicated set of 44 unlocked items. Single challenges below use the regular demo inventory."
          : "Confirm every formation in game. Enter space-separated eligible slots in order. No card is consumed."}
      </p>
      {blocked ? (
        <p>Expired or unsupported requirements. Use a reviewed manual group.</p>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            fail("");
            show(undefined);
            try {
              show(
                await request<GroupDraft>("/solve-all", {
                  groupId: group.id,
                  buy,
                  slots: Object.fromEntries(
                    Object.entries(slots).map(([k, v]) => [
                      k,
                      v.trim().toUpperCase().split(/[ ,]+/),
                    ]),
                  ),
                }),
              );
            } catch (e) {
              fail(String(e));
            } finally {
              wait(false);
            }
          }}
        >
          <div className="shapeGrid">
            {group.challenges.map((c) => {
              const update = (value: string) => {
                edit({ ...slots, [c.id]: value });
                show(undefined);
                fail("");
              };
              return (
                <div key={c.id}>
                  <b>{c.name}</b>
                  <select
                    disabled={busy || practice || !!c.slots}
                    aria-label={c.name + " formation"}
                    value={
                      Object.keys(templates).find(
                        (t) => templates[t] === slots[c.id],
                      ) || ""
                    }
                    onChange={(e) => update(templates[e.target.value] || "")}
                  >
                    <option value="">Custom · {c.size ?? 11} slots</option>
                    {Object.keys(templates).map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <input
                    required
                    aria-label={c.name + " slots"}
                    placeholder="GK LB CB CB RB …"
                    disabled={busy || practice || !!c.slots}
                    value={slots[c.id]}
                    onChange={(e) => update(e.target.value)}
                  />
                </div>
              );
            })}
          </div>
          {!practice && (
            <label>
              Include unowned cards at imported prices
              <input
                type="checkbox"
                disabled={busy}
                checked={buy}
                onChange={(e) => {
                  allow(e.target.checked);
                  show(undefined);
                }}
              />
            </label>
          )}
          <button disabled={busy}>
            {busy ? "Searching…" : "Solve All Challenges"}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {draft && <Results draft={draft} />}
    </article>
  );
}

function Results({ draft }: { draft: GroupDraft }) {
  return (
    <div className="groupResult" aria-live="polite">
      <h3>
        {
          {
            optimal: "Optimal within the model",
            feasible: "Feasible draft · optimum unknown",
            incomplete: "Incomplete search · no draft yet",
            "no-match": "No match in the eligible pool",
          }[draft.status]
        }
      </h3>
      <small>
        {draft.elapsedMs} ms · {draft.steps.toLocaleString()} search steps ·{" "}
        {draft.excluded} items missing data for at least one segment
      </small>
      <p className="notice">
        Unverified in game. Chemistry and rating are modeled. Alternate
        positions and special boosts depend on import data. Only in-position
        selections considered.
      </p>
      {draft.gaps.map((g, i) => (
        <p key={i}>{g}</p>
      ))}
      {draft.coins !== null && (
        <>
          <h2>{draft.coins.toLocaleString()} additional coins</h2>
          <p>
            {draft.purchases.length} missing items ·{" "}
            {draft.purchases
              .map(
                (p) =>
                  p.name + " #" + p.id + " (" + p.coins.toLocaleString() + ")",
              )
              .join(", ") || "Owned cards only"}
          </p>
        </>
      )}
      <div className="segments">
        {draft.squads.map((s, i) => (
          <div className="squad" key={i}>
            <h3>{s.name}</h3>
            <small>
              {s.formation} · {s.rating ?? "—"} est. OVR · {s.chemistry}{" "}
              chemistry
            </small>
            {s.items.map((p) => (
              <div className="row" key={p.id}>
                <div>
                  <b>{p.slot}</b> {p.name}{" "}
                  <small>
                    {p.rating} {p.version} · #{p.id} {p.copy} ·{" "}
                    {p.owned
                      ? p.tradeable === false
                        ? "Owned · untradeable"
                        : p.tradeable
                          ? "Owned · tradeable"
                          : "Owned"
                      : "Buy · " + p.coins + " coins"}
                  </small>
                </div>
                <span>{p.chemistry}/3</span>
              </div>
            ))}
            <h4>Modeled requirements</h4>
            {s.checks.map((r, j) => (
              <p key={j}>
                {r.pass ? "✓" : "✗"} {describe(r)} · {r.actual}
              </p>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
type Summary = {
  revision: string;
  addedIds: string[];
  missing: string[];
  removed: string[];
  review: string[];
  excluded: { copy: string; eligibility: string }[];
  duplicates: [number, number][];
  versions: number;
  rows: number;
  added: number;
  locked: number;
  tradeable: number;
  total: number;
};
function Batch({ onSaved }: { onSaved: () => Promise<void> }) {
  const [csv, set] = useState(""),
    [summary, preview] = useState<Summary>(),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  async function process(file?: File) {
    wait(true);
    say("");
    preview(undefined);
    try {
      const text = file ? await file.text() : csv;
      const report = await request<Summary>("/batch", {
        csv: text,
        commit: !file,
        revision: summary?.revision,
      });
      if (file) {
        set(text);
        preview(report);
      } else {
        set("");
        await onSaved();
        say("Saved · " + report.total + " linked copies");
      }
    } catch (e) {
      say(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <article>
      <h3>Reconcile a local club file</h3>
      <p>
        Use an authorized inventory CSV. No EA connection. Only copies marked
        eligible can enter an owned draft. Use unknown when unsure. Omitted
        copies stay active. Mark confirmed departures removed. Excluded statuses
        are loan, concept, time-limited and ineligible.
      </p>
      <a href="/api/challenges/template.csv" download>
        Blank inventory CSV
      </a>
      <input
        aria-label="Preview inventory"
        type="file"
        accept=".csv"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) process(f);
        }}
      />
      {summary && (
        <>
          <p>
            {summary.rows} rows · {summary.versions} versions · {summary.locked}{" "}
            locked · {summary.tradeable} tradeable
          </p>
          <p>
            {summary.review.length} need review · {summary.excluded.length}{" "}
            excluded · {summary.missing.length} omitted and kept ·{" "}
            {summary.removed.length} to retire
          </p>
          {(
            [
              ["Review eligibility", summary.review],
              [
                "Excluded",
                summary.excluded.map(
                  (x) => x.copy + " (" + x.eligibility + ")",
                ),
              ],
              ["New copies", summary.addedIds],
              ["Missing from file · kept", summary.missing],
              ["Confirmed removals", summary.removed],
              [
                "Multiple copies after merge",
                summary.duplicates.map(([id, n]) => "ID " + id + " × " + n),
              ],
            ] as [string, string[]][]
          ).map(
            ([label, ids]) =>
              ids.length > 0 && (
                <details key={label}>
                  <summary>
                    {label} ({ids.length})
                  </summary>
                  <p style={{ overflowWrap: "anywhere" }}>{ids.join(", ")}</p>
                </details>
              ),
          )}
          <button disabled={busy} onClick={() => process()}>
            Apply · {summary.added} new · {summary.removed.length} retire
          </button>
        </>
      )}
      <p aria-live="polite">{message}</p>
    </article>
  );
}
function Validate({ group, c }: { group: Group; c: Segment }) {
  const [slots, edit] = useState(c.slots?.join(" ") ?? ""),
    [reviewed, confirm] = useState(false),
    [busy, wait] = useState(false),
    [draft, show] = useState<GroupDraft>(),
    [error, fail] = useState("");
  return (
    <>
      {c.raw && <p>Model · {c.rules.map(describe).join(" • ")}</p>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          show(undefined);
          fail("");
          try {
            show(
              await request<GroupDraft>("/validate", {
                groupId: group.id,
                id: c.id,
                reviewed,
                slots: {
                  [c.id]: slots
                    .trim()
                    .toUpperCase()
                    .split(/[\s,]+/),
                },
              }),
            );
          } catch (e) {
            fail(String(e));
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Slots from game · goalkeeper first, then each line left to right
          <input
            required
            aria-label="Game slots"
            disabled={busy || !!c.slots}
            placeholder="GK LB CB CB RB …"
            value={slots}
            onChange={(e) => {
              edit(e.target.value);
              confirm(false);
              show(undefined);
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            required
            disabled={busy}
            checked={reviewed}
            onChange={(e) => {
              confirm(e.target.checked);
              show(undefined);
            }}
          />{" "}
          I checked every rule, player count and slot against the game
        </label>
        <button disabled={busy || !reviewed}>
          {busy ? "Checking…" : "Solve with owned copies"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {draft && (
        <>
          <Results draft={draft} />
          {draft.squads[0] && <Compare squad={draft.squads[0]} />}
        </>
      )}
    </>
  );
}
function Compare({ squad }: { squad: GroupDraft["squads"][number] }) {
  const [rating, setRating] = useState(""),
    [chem, setChem] = useState(""),
    [eligible, setEligible] = useState("");
  const mismatch = [
    squad.rating !== null &&
      rating !== "" &&
      +rating !== squad.rating &&
      "rating",
    chem !== "" && +chem !== squad.chemistry && "chemistry",
    eligible === "no" && "eligibility",
  ].filter(Boolean);
  return (
    <div>
      <h3>Compare before submission</h3>
      <p>
        Place these exact versions in the game. Leave the squad unsubmitted.
        Observations stay on this screen.
      </p>
      {squad.rating !== null && (
        <label>
          Game rating
          <input
            type="number"
            min="0"
            max="99"
            value={rating}
            onChange={(e) => setRating(e.target.value)}
          />
        </label>
      )}
      <label>
        Game chemistry
        <input
          type="number"
          min="0"
          max="33"
          value={chem}
          onChange={(e) => setChem(e.target.value)}
        />
      </label>
      <label>
        Every condition green?
        <select
          aria-label="Game eligibility"
          value={eligible}
          onChange={(e) => setEligible(e.target.value)}
        >
          <option value="">Check in game</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </label>
      <p className="notice">
        {mismatch.length
          ? "Mismatch · " + mismatch.join(", ") + " · stop and review"
          : eligible && chem !== "" && (rating !== "" || squad.rating === null)
            ? "Entered observations agree with this draft"
            : "Awaiting game observations"}
      </p>
    </div>
  );
}
