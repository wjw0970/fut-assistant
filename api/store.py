import datetime as dt
import json
import sqlite3
import subprocess
import sys
import time
import unicodedata
from pathlib import Path
from urllib.parse import urlencode

DB = 'data/club.json.sqlite'
PHASE_CAP = 10
START_BALANCE = 999


def reader(path):
    db = sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True)
    db.row_factory = sqlite3.Row
    return db


def connect(path=DB):
    db = sqlite3.connect(path, timeout=5)
    db.row_factory = sqlite3.Row
    db.executescript("""
    CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY, started REAL, query TEXT, status INTEGER, blocked REAL);
    CREATE TABLE IF NOT EXISTS pages (
      query TEXT PRIMARY KEY, fetched REAL, payload TEXT);
    CREATE TABLE IF NOT EXISTS cards (
      id INTEGER PRIMARY KEY, ea INTEGER, rating INTEGER, terms TEXT, body TEXT, fetched REAL);
    CREATE TABLE IF NOT EXISTS jobs (
      scope TEXT PRIMARY KEY, next_offset INTEGER, total INTEGER, started REAL, finished REAL);
    """)
    return db


def reserve(db, query):
    with db:
        db.execute('BEGIN IMMEDIATE')
        count, last, blocked = db.execute(
            'SELECT count(*),max(started),max(blocked) FROM requests').fetchone()
        now = time.time()
        sbc_count = db.execute("SELECT count(*) FROM requests WHERE query LIKE 'sbcs%'").fetchone()[0]
        phase_count = sbc_count if query.startswith('sbcs') else count-sbc_count
        if phase_count >= PHASE_CAP or count >= START_BALANCE:
            raise ValueError('Request budget exhausted')
        if now < max(blocked or 0, (last or 0) + 2.1):
            raise ValueError('Rate limit active. No request sent.')
        return db.execute('INSERT INTO requests(started,query) VALUES(?,?)',
                          (now, query)).lastrowid


def transport(query):
    proc = subprocess.run(['node','--env-file=.env.local','api/page.js',query],
                          capture_output=True,timeout=35)
    if proc.returncode:
        raise ValueError('Provider call stopped. Check configuration and connection.')
    return json.loads(proc.stdout)


def page(db, params, send=transport, since=0):
    query = params if isinstance(params,str) else urlencode(sorted(params.items()))
    hit = db.execute('SELECT payload,fetched FROM pages WHERE query=? AND fetched>=?',
                     (query, since)).fetchone()
    if hit:
        return json.loads(hit[0]),hit[1]
    attempt = reserve(db, query)
    result = send(query)
    status = result['status']
    retry = str(result.get('retry'))
    stamp = time.time()
    blocked = stamp + max(60,int(retry) if retry.isdecimal() else 60) if status==429 else 0
    with db:
        db.execute('UPDATE requests SET status=?,blocked=? WHERE id=?',
                   (status,blocked,attempt))
    data = result.get('data')
    field, kind = ('cards', list)
    if query.startswith('sbcs?'):
        field = 'sbcs'
    elif query.startswith('sbcs/'):
        field, kind = 'sbc', dict
    if status != 200 or not isinstance(data,dict) or not isinstance(data.get(field),kind):
        raise ValueError('Provider response rejected, HTTP '+str(status))
    with db:
        db.execute('INSERT OR REPLACE INTO pages VALUES(?,?,?)',
                   (query,stamp,json.dumps(data)))
    return data,stamp


def params(offset=0):
    return dict(limit=100,offset=offset,market='console',sort='newest',details=1)


def fold(s):
    return ''.join(ch for ch in unicodedata.normalize('NFD',s.casefold())
                   if not unicodedata.combining(ch)).strip()


def utc(stamp):
    return dt.datetime.fromtimestamp(stamp,dt.timezone.utc).isoformat(timespec='seconds')


def normalize(c, stamp):
    if c.get('game') != 'fc27' or not isinstance(c.get('card_id'),int) or not c.get('name'):
        raise ValueError('Unexpected edition or missing identity')
    detail = c.get('details') or {}
    styles = None
    if any(isinstance(detail.get(k),list) for k in ('play_styles','play_styles_plus')):
        styles = [s['name']+suffix for k,suffix in [('play_styles',''),('play_styles_plus','+')]
                  for s in detail.get(k) or [] if s.get('name')]
    quotes = []
    for market in ('console','pc'):
        q = ((c.get('quotes') or {}).get(market) or {})
        if (q.get('availability')!='listed' or q.get('no_market')
                or not isinstance(q.get('price'),int) or q['price']<=0):
            continue
        try:
            instant = dt.datetime.fromisoformat(q.get('observed_at','').replace('Z','+00:00'))
            if not instant.tzinfo:
                continue
        except (ValueError,AttributeError):
            continue
        quotes.append(dict(market=market,coins=q['price'],at=q['observed_at'],stale=q.get('stale')))
    return dict(id=c['card_id'],ea=c.get('ea_id') or None,name=c['name'],
                rating=c.get('rating'),version=c.get('rarity_name') or c.get('rarity'),
                holo=c.get('holo'),position=c.get('position'),nation=c.get('nation'),
                league=c.get('league'),club=c.get('club'),added=c.get('added_on'),
                attributes={k.upper():v for k,v in (c.get('stats') or {}).items() if v is not None},
                details={k:v for k,v in (detail.get('detailed_stats') or {}).items() if v is not None},
                playStyles=styles,quotes=quotes,fetched=utc(stamp),source='https://datafluxor.com/fut-data')


def apply_page(db,scope,offset,data,stamp,started):
    rows,total = data['cards'],data['total']
    if (data['offset']!=offset or len(rows)>100 or total<0 or
            (len(rows)<100 and offset+len(rows)<total)):
        raise ValueError('Unexpected page boundaries')
    end = offset+len(rows)
    with db:
        db.execute('BEGIN IMMEDIATE')
        previous = db.execute('SELECT * FROM jobs WHERE scope=?',(scope,)).fetchone()
        if offset and (not previous or previous['next_offset']!=offset or previous['started']!=started):
            raise ValueError('Stale checkpoint')
        for entry in rows:
            c = normalize(entry, stamp)
            tags = [c[k] for k in ('name','id','ea','version','position','nation','league','club')]
            terms = fold(' '.join(str(v) for v in tags+(c['playStyles'] or []) if v))
            db.execute("""INSERT INTO cards VALUES(?,?,?,?,?,?)
              ON CONFLICT(id) DO UPDATE SET ea=excluded.ea,rating=excluded.rating,
              terms=excluded.terms,body=excluded.body,fetched=excluded.fetched
              WHERE excluded.fetched >= cards.fetched""",
              (c['id'],c['ea'],c['rating'],terms,json.dumps(c),stamp))
        db.execute('INSERT OR REPLACE INTO jobs VALUES(?,?,?,?,?)',
                   (scope,end,total,started,stamp if end>=total else None))
    return len(rows)


def step(db,scope,filters,send=transport):
    job = db.execute('SELECT * FROM jobs WHERE scope=?',(scope,)).fetchone()
    if job and job['finished']:
        return 0
    offset = job['next_offset'] if job else 0
    started = job['started'] if job else time.time()
    options = {**params(offset),**filters}
    floor = started if job else 0
    if scope.startswith('delta:') and not job:
        floor = dt.datetime.fromisoformat(scope.split(':')[1]+'T00:00:00+00:00').timestamp()
    data,stamp = page(db,options,send,floor)
    return apply_page(db,scope,offset,data,stamp,started)


def search(db,query,offset):
    term = fold(query)
    count,latest = db.execute('SELECT count(*),max(fetched) FROM cards').fetchone()
    attempts = db.execute('SELECT count(*) FROM requests').fetchone()[0]
    total = db.execute("SELECT total FROM jobs WHERE scope='catalog'").fetchone()
    matches = db.execute('SELECT count(*) FROM cards WHERE instr(terms,?)>0',(term,)).fetchone()[0]
    rows = db.execute('SELECT body FROM cards WHERE instr(terms,?)>0 ORDER BY rating DESC,id LIMIT 24 OFFSET ?',
                      (term,offset))
    return dict(cards=[json.loads(r[0]) for r in rows],count=count,matches=matches,
                updated=utc(latest) if latest else None,attempts=attempts,
                remaining=START_BALANCE-attempts,total=total[0] if total else None)


def incremental(db,today,send=transport):
    # Complete any interrupted window first. A completed UTC day is a cache hit.
    pending = db.execute("SELECT scope FROM jobs WHERE scope LIKE 'delta:%' AND finished IS NULL").fetchone()
    last = db.execute("SELECT max(started) FROM jobs WHERE scope LIKE 'delta:%' AND finished IS NOT NULL").fetchone()[0]
    start = dt.datetime.fromtimestamp(last,dt.timezone.utc).date() if last else today
    if not pending and last and start>=today:
        return 0
    scope = pending[0] if pending else 'delta:'+str(today)+':'+str(start-dt.timedelta(days=1))
    return step(db,scope,dict(added_since=scope.split(':')[-1]),send)


if __name__=='__main__':
    if sys.argv[1]=='search':
        print(json.dumps(search(reader(sys.argv[2]),sys.argv[3],int(sys.argv[4]))))
    else:
        Path('data').mkdir(exist_ok=True)
        db=connect()
        action=sys.argv[1]
        if action=='sample':
            # Never advance the general catalog past its single sample page.
            if not db.execute("SELECT 1 FROM jobs WHERE scope='catalog'").fetchone():
                step(db,'catalog',{})
            for name in ('Julian Alvarez','Marcus Thuram','Petr Cech'):
                if not db.execute('SELECT 1 FROM jobs WHERE scope=?',(name,)).fetchone():
                    time.sleep(2.2)
                    step(db,name,dict(q=name))
        elif action=='incremental':
            incremental(db,dt.datetime.now(dt.timezone.utc).date())
        else:
            sys.exit('Only sample and incremental modes are enabled')
        print(dict(db.execute('SELECT count(*) AS stored FROM cards').fetchone()))
