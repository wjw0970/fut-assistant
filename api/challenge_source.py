"""Explicit provider refresh and local-only reads for SBC planning."""
import json
import sys
import time
from pathlib import Path

if __package__:
    from .store import DB, connect, page, reader, utc
else:
    from store import DB, connect, page, reader, utc

QUERY = 'sbcs?state=live&limit=200&offset=0'


def snapshot(db):
    row = db.execute('SELECT payload,fetched FROM pages WHERE query=?',(QUERY,)).fetchone()
    if not row:
        return dict(groups=[], updated=None)
    data = json.loads(row['payload'])
    return dict(groups=data.get('sbcs', []), updated=utc(row['fetched']),
                total=data.get('total'),health=data.get('sources',{}).get('sbcs',{}).get('state'))


def linked(db, ids):
    out = []
    for card_id in ids:
        row = db.execute('SELECT body FROM cards WHERE id=?',(card_id,)).fetchone()
        if row:
            card = json.loads(row['body'])
            out.append({k:card.get(k) for k in ('id','name','version','position','club','league','nation','rating')})
    return out


if __name__ == '__main__':
    action = sys.argv[1]
    if action == 'refresh':
        Path('data').mkdir(exist_ok=True)
        data,_ = page(connect(), QUERY, since=time.time()-900)
        print('Live groups cached:',len(data['sbcs']))
    elif action in ('snapshot','linked'):
        db = reader(sys.argv[2])
        print(json.dumps(snapshot(db) if action=='snapshot' else linked(db,json.load(sys.stdin))))
