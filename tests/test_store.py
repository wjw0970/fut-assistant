import datetime as dt
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock

from api import store


class LocalStore(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory(dir='.')
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name)/'test.sqlite'
        self.db = store.connect(self.path)
        self.addCleanup(self.db.close)
        card = json.loads(Path('api/demo-cards.json').read_text())[0]
        self.card = dict(card, game='fc27', card_id=card['id'], ea_id=card['id'],
                         stats=card['attributes'],rarity_name=card['version'])
        self.data = dict(cards=[self.card],total=1,offset=0)

    def test_incremental_cache_and_read_only_search(self):
        today=dt.datetime.now(dt.timezone.utc).date()
        send=Mock(return_value=dict(status=200,data=self.data))
        store.incremental(self.db,today,send)
        store.incremental(self.db,today,send)
        send.assert_called_once()
        db=store.reader(self.path)
        self.addCleanup(db.close)
        result=store.search(db,'Kai Vale',0)
        self.assertEqual(result['remaining'],998)
        self.assertEqual(result['matches'],1)
        self.assertIsNone(result['cards'][0]['playStyles'])
        self.assertEqual(result['cards'][0]['quotes'],[])

    def test_resume_and_rollback(self):
        first=dict(cards=[self.card]*100,total=101,offset=0)
        store.apply_page(self.db,'catalog',0,first,20,10)
        bad=dict(cards=[dict(self.card,game='')],total=101,offset=100)
        with self.assertRaises(ValueError):
            store.apply_page(self.db,'catalog',100,bad,21,10)
        send=Mock(return_value=dict(status=200,data=dict(self.data,total=101,offset=100)))
        store.step(self.db,'catalog',{},send)
        self.assertIn('offset=100',send.call_args.args[0])
        self.assertEqual(store.search(self.db,'',0)['count'],1)
        self.assertEqual(store.step(self.db,'catalog',{},send),0)
        send.assert_called_once()

    def test_cache_and_budgets(self):
        send=Mock(return_value=dict(status=200,data=self.data))
        for _ in range(2):
            store.page(self.db,store.params(),send)
        send.assert_called_once()
        with self.assertRaisesRegex(ValueError,'Rate limit'):
            store.reserve(self.db,'second')
        with self.db:
            self.db.executemany('INSERT INTO requests(started) VALUES(?)',[(1,)]*9)
        with self.assertRaisesRegex(ValueError,'budget'):
            store.reserve(self.db,'eleventh')

    def test_retry_after(self):
        send=Mock(return_value=dict(status=429,retry='120'))
        with self.assertRaisesRegex(ValueError,'429'):
            store.page(self.db,{},send)
        self.assertGreater(self.db.execute('SELECT blocked-started FROM requests').fetchone()[0],119)
        send.assert_called_once()

    def test_sbc_snapshot_cache_and_separate_budget(self):
        from api import challenge_source as source
        self.assertEqual(source.snapshot(self.db)['groups'],[])
        data=dict(sbcs=[dict(id=1,name="Fictional")],total=1)
        send=Mock(return_value=dict(status=200,data=data))
        for _ in range(2):
            store.page(self.db,source.QUERY,send)
        send.assert_called_once()
        self.assertEqual(source.snapshot(self.db)['groups'],data['sbcs'])
        with self.db:
            self.db.executemany("INSERT INTO requests(started,query) VALUES(1,'sbcs?')",[()]*9)
        with self.assertRaisesRegex(ValueError,'budget'):
            store.reserve(self.db,'sbcs/1')
        self.assertEqual(store.search(self.db,'',0)['remaining'],989)

    def test_link_lookup_is_exact_and_local(self):
        from api import challenge_source as source
        store.apply_page(self.db,'catalog',0,self.data,20,10)
        cards=source.linked(self.db,[self.card['id'],99999])
        self.assertEqual(len(cards),1)
        self.assertEqual(cards[0]['name'],self.card['name'])
        self.assertNotIn('quotes',cards[0])
