import Challenges from "./Challenges";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";
type Player = {
  source?: string;
  itemScore?: number;
  id: number;
  name: string;
  league: string;
  position: string;
  rating: number;
  price: number;
  owned: boolean;
  locked: boolean;
};
type Solution = { value: number; cost: number; players: Player[] };
async function api<T>(
  path: string,
  body?: object,
  method = "POST",
): Promise<T> {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function App() {
  const [catalog, switchTo] = useState("cards");
  return <Workspace key={catalog} catalog={catalog} switchTo={switchTo} />;
}
function Workspace({
  catalog,
  switchTo,
}: {
  catalog: string;
  switchTo: (c: string) => void;
}) {
  const real = catalog === "fc27";
  const [mode, choose] = useState("traditional"),
    [order, sort] = useState("rating"),
    [limit, more] = useState(100);
  const score = mode === "score",
    traditional = mode === "traditional";
  const request = <T,>(path: string, body?: object, method?: string) =>
    api<T>(path + "?catalog=" + catalog, body, method);

  const [players, set] = useState<Player[]>([]),
    [club, filter] = useState(false),
    [query, search] = useState("");
  const [size, count] = useState(11),
    [target, rate] = useState(82),
    [result, show] = useState<Solution | null>();
  const [busy, wait] = useState(false),
    [message, say] = useState("");
  async function run(action: () => Promise<void>) {
    wait(true);
    say("");
    show(undefined);
    try {
      await action();
    } catch (e) {
      say(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (catalog !== "cards" && catalog !== "challenges")
      run(async () => set(await request<Player[]>("players")));
  }, []);
  function update(id: number, owned: boolean, locked = false) {
    run(async () =>
      set(await request<Player[]>("club/" + id, { owned, locked }, "PUT")),
    );
  }
  const header = (
    <header>
      <b>◈ FUT Assistant</b>
      <button
        aria-pressed={catalog === "challenges"}
        onClick={() => switchTo("challenges")}
      >
        Challenges
      </button>
      <select
        aria-label="Catalog"
        disabled={busy}
        value={catalog}
        onChange={(e) => switchTo(e.target.value)}
      >
        <option value="challenges">Challenges</option>
        <option value="cards">FC 27 · Card search</option>
        <option value="demo">Demo · Synthetic</option>
        <option value="fc27">FC 27 · Imported</option>
      </select>
    </header>
  );
  if (catalog === "challenges")
    return (
      <>
        {header}
        <Challenges />
      </>
    );
  if (catalog === "cards")
    return (
      <>
        {header}
        <CardSearch />
      </>
    );
  const owned = players.filter((p) => p.owned);
  const visible = (club ? owned : players)
    .filter((p) =>
      [p.name, p.league, p.position, p.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      order === "price"
        ? a.price - b.price
        : order === "name"
          ? a.name.localeCompare(b.name)
          : b.rating - a.rating,
    );
  return (
    <>
      {header}
      <div className="banner">
        <div>
          <small>
            {real
              ? "FC 27 / USER-SUPPLIED DATA & PRICES"
              : "DEMO / SYNTHETIC DATA & PRICES"}
          </small>
          <h1>Club overview</h1>
        </div>
        <div>
          <small>Owned</small>
          <b>{owned.length}</b>
        </div>
        <div>
          <small>Locked</small>
          <b>{owned.filter((p) => p.locked).length}</b>
        </div>
        <div>
          <small>Club value · coins</small>
          <b>{owned.reduce((sum, p) => sum + p.price, 0).toLocaleString()}</b>
        </div>
      </div>
      {message && <p role="status">{message}</p>}
      <main>
        <section>
          <nav>
            {["Player database", "My Club"].map((s, i) => (
              <button
                key={s}
                aria-pressed={club === !!i}
                onClick={() => filter(!!i)}
              >
                {s} · {i ? owned.length : players.length}
              </button>
            ))}
          </nav>
          <div className="tools">
            <input
              type="search"
              placeholder="Search name, position, league or ID"
              aria-label="Search players"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Sort players"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              <option value="rating">Highest OVR</option>
              <option value="price">Lowest price</option>
              <option value="name">Name A–Z</option>
            </select>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {["OVR", "Player", "Pos", "Coins", "Club"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.slice(0, limit).map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.rating}</strong>
                    </td>
                    <td>
                      {p.name}
                      <small>
                        #{p.id} · {p.league}
                        {p.itemScore ? " · " + p.itemScore + " pts" : ""}
                      </small>
                      <small>{p.source}</small>
                    </td>
                    <td>{p.position}</td>
                    <td>{p.price.toLocaleString()}</td>
                    <td>
                      {p.owned ? (
                        <>
                          <button
                            disabled={busy}
                            aria-pressed={p.locked}
                            onClick={() => update(p.id, true, !p.locked)}
                          >
                            {p.locked ? "Unlock" : "Lock"}
                          </button>{" "}
                          {!p.locked && (
                            <button
                              disabled={busy}
                              onClick={() => update(p.id, false)}
                            >
                              Remove
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() => update(p.id, true)}
                        >
                          + Add
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {limit < visible.length && (
              <button onClick={() => more(limit + 100)}>
                Show more · {visible.length - limit} remaining
              </button>
            )}
            {!visible.length && (
              <p>
                {real && !players.length
                  ? "Import a player catalog below to begin."
                  : "No matching players"}
              </p>
            )}
          </div>
        </section>
        <aside>
          <article>
            <small>
              {owned.filter((p) => !p.locked).length} AVAILABLE ·{" "}
              {owned.filter((p) => p.locked).length} LOCKED
            </small>
            <h2>SBC Solver</h2>
            <p>
              {score
                ? "Adds supplied final Item Scores. Only unlocked, scored cards count. Check challenge eligibility."
                : traditional
                  ? "Community estimate for 11 cards. EA rounding unverified. Chemistry and positions excluded."
                  : "Simple arithmetic mean for planning. Not an FC rating."}
            </p>
            <select
              aria-label="Calculation"
              disabled={busy}
              value={mode}
              onChange={(e) => {
                choose(e.target.value);
                count(11);
                rate(e.target.value === "score" ? 5000 : 82);
                show(undefined);
              }}
            >
              <option value="traditional">Traditional · Estimate</option>
              <option value="average">Simple average</option>
              {real && <option value="score">Streamlined · Item Score</option>}
            </select>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () =>
                  show(
                    await request<Solution | null>("solve", {
                      size,
                      target,
                      mode,
                    }),
                  ),
                );
              }}
            >
              {!score && (
                <label>
                  Squad size
                  <input
                    required
                    type="number"
                    min="1"
                    max="11"
                    disabled={busy || traditional}
                    value={size || ""}
                    onChange={(e) => {
                      count(+e.target.value);
                      show(undefined);
                    }}
                  />
                </label>
              )}
              <label>
                {score
                  ? "Points remaining"
                  : traditional
                    ? "Target OVR"
                    : "Min. average"}
                <input
                  required
                  type="number"
                  min="1"
                  max={score ? 10000000 : 99}
                  disabled={busy}
                  value={target || ""}
                  onChange={(e) => {
                    rate(+e.target.value);
                    show(undefined);
                  }}
                />
              </label>
              <button disabled={busy}>
                {score ? "Find cheapest items" : "Find cheapest squad"}
              </button>
            </form>
            {result === null ? (
              <p>No squad qualifies. Add players or lower the target.</p>
            ) : (
              result && (
                <>
                  <h3>
                    {result.cost.toLocaleString()} coins ·{" "}
                    {result.value.toLocaleString(undefined, {
                      maximumFractionDigits: 2,
                    })}{" "}
                    {score ? "pts" : traditional ? "est. OVR" : "avg"}
                  </h3>
                  {result.players.map((p) => (
                    <div className="row" key={p.id}>
                      {p.rating} · {p.name}
                      <span>{p.price.toLocaleString()}</span>
                    </div>
                  ))}
                </>
              )
            )}
          </article>
          {real && (
            <article>
              <h3>Player catalog</h3>
              <p>
                Merge an authorized FC 27 CSV. Use stable local IDs and final
                Item Scores if known.{" "}
                <a href="/demo-catalog.csv" download>
                  Synthetic example
                </a>
              </p>
              <input
                type="file"
                aria-label="Import player catalog"
                accept=".csv"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    run(async () => {
                      set(
                        await request<Player[]>("catalog", {
                          csv: await file.text(),
                        }),
                      );
                      filter(false);
                      search("");
                      say("Catalog updated. Add players to My Club to solve.");
                    });
                }}
              />
            </article>
          )}
          <article>
            <h3>Import club CSV</h3>
            <p>
              Use header <code>id,locked</code> and rows like{" "}
              <code>25,true</code>. Imports merge cards and preserve locks.
            </p>
            <input
              aria-label="Import club CSV"
              type="file"
              accept=".csv"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  run(async () => {
                    set(
                      await request<Player[]>("import", {
                        csv: await file.text(),
                      }),
                    );
                    say("Club updated");
                    filter(true);
                    search("");
                  });
              }}
            />
          </article>
        </aside>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

type Card = {
  id: number;
  ea?: number;
  name: string;
  rating: number | null;
  version: string | null;
  holo?: boolean;
  position: string;
  nation: string;
  league: string;
  club: string;
  attributes: Record<string, number>;
  details?: Record<string, number>;
  playStyles: string[] | null;
  source: string;
  fetched?: string;
  quotes?: { market: string; coins: number; at: string; stale?: boolean }[];
};
type Results = {
  updated: string | null;
  cards: Card[];
  matches?: number;
  count?: number;
  total?: number;
  attempts?: number;
  remaining?: number;
};
function CardSearch() {
  const [query, search] = useState("");
  const [offset, page] = useState(0);
  const [result, setResult] = useState<Results>();
  function setQuery(q: string) {
    search(q);
    page(0);
  }
  const [error, fail] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setResult(undefined);
    fail(false);
    const timer = setTimeout(
      () =>
        api<Results>(
          "cards?offset=" + offset + "&q=" + encodeURIComponent(query),
        )
          .then((data) => {
            if (!cancelled) setResult(data);
          })
          .catch(() => {
            if (!cancelled) fail(true);
          }),
      100,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, offset]);
  return (
    <>
      <div className="banner">
        <div>
          <small>ULTIMATE TEAM / FC 27</small>
          <h1>Card search</h1>
        </div>
        <div>
          <small>
            {result?.updated
              ? "DataFluxor · Last sync " +
                new Date(result.updated).toLocaleString()
              : result
                ? "Synthetic sample"
                : "Reading local database…"}
          </small>
          {result?.count ? (
            <b>
              {result.count.toLocaleString()} local ·{" "}
              {result.total?.toLocaleString() ?? "—"} available
            </b>
          ) : null}
        </div>
        {result?.remaining !== undefined && (
          <div>
            <small>Estimated free budget</small>
            <b>~{result.remaining} left</b>
            <small>{result.attempts} logged attempts</small>
          </div>
        )}
      </div>
      <section>
        <input
          type="search"
          maxLength={160}
          aria-label="Search real cards"
          placeholder="Find a player, club, nation, card ID or PlayStyle"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="samples">
          {(result?.count
            ? ["Julian Alvarez", "Marcus Thuram", "Petr Cech", ""]
            : ["Kai Vale", "Leo Vale", "Ari Vale", ""]
          ).map((name) => (
            <button key={name} onClick={() => setQuery(name)}>
              {name || "All cards"}
            </button>
          ))}
        </div>
        <p role="status">
          {error
            ? "Card data unavailable"
            : !result
              ? "Searching…"
              : result.cards.length
                ? offset +
                  1 +
                  "–" +
                  (offset + result.cards.length) +
                  " of " +
                  (result.matches ?? result.cards.length) +
                  " local matches"
                : "No local match. Search never contacts DataFluxor."}
        </p>
        {result && (result.matches ?? 0) > 24 && (
          <nav>
            <button disabled={!offset} onClick={() => page(offset - 24)}>
              Previous
            </button>
            <button
              disabled={offset + 24 >= (result.matches ?? 0)}
              onClick={() => page(offset + 24)}
            >
              Next
            </button>
          </nav>
        )}
        <div className="cards">
          {result?.cards.map((c) => (
            <article key={c.id}>
              <small>
                {c.version ?? "Version unavailable"}
                {c.holo ? " · Holo" : ""} · {c.position ?? "—"} · #{c.id}
                {c.ea ? " · EA " + c.ea : ""}
              </small>
              <h2>
                <strong>{c.rating ?? "—"}</strong> {c.name}
              </h2>
              <p>
                {c.nation} · {c.league}
                <br />
                {c.club}
              </p>
              <div className="stats">
                {Object.entries(c.attributes).map(([key, value]) => (
                  <div key={key}>
                    <small>{key}</small>
                    <b>{value}</b>
                  </div>
                ))}
              </div>
              <h3>PlayStyles</h3>
              <p>{c.playStyles?.join(" · ") || "No styles reported"}</p>
              {c.details && Object.keys(c.details).length > 0 && (
                <details>
                  <summary>Detailed attributes</summary>
                  {Object.entries(c.details).map(([k, v]) => (
                    <div className="row" key={k}>
                      {k.replaceAll("_", " ")}
                      <span>{v}</span>
                    </div>
                  ))}
                </details>
              )}
              <h3>PS5 · Console</h3>
              {!c.quotes?.some((q) => q.market === "console") && (
                <p>No dated console quote</p>
              )}
              {c.quotes?.map((q) => (
                <p key={q.market}>
                  {q.market === "pc" ? "PC · " : ""}
                  <b>{q.coins.toLocaleString()} coins</b>
                  <small>
                    {q.stale || Date.now() - Date.parse(q.at) > 900000
                      ? "Stale · "
                      : ""}
                    Observed {new Date(q.at).toLocaleString()}
                  </small>
                </p>
              ))}
              {c.fetched && (
                <small>Cached {new Date(c.fetched).toLocaleString()}</small>
              )}
              <a href={c.source} target="_blank" rel="noreferrer">
                {c.fetched ? "DataFluxor" : "Item reference"} ↗
              </a>
            </article>
          ))}
        </div>
        <small>
          Local search only. Prices are historical observations. This project is
          not endorsed by or affiliated with EA or its licensors.
        </small>
      </section>
    </>
  );
}
