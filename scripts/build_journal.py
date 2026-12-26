import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {'other': 'Без чека', 'cafe': 'Кафе', 'retail': 'Розница'}

def read(name):
    return (ROOT / name).read_text(encoding='utf-8')

def load(name, key):
    doc = json.loads(read(name))
    if doc['version'] != 1 or not isinstance(doc[key], list):
        raise ValueError(f'Unsupported data in {name}')
    return doc[key]

def money(value):
    return f'{value:,.3f}'.rstrip('0').rstrip('.').replace(',', ' ').replace('.', ',')

def table(headers, rows):
    def line(values):
        return '| ' + ' | '.join(str(v).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('|', '&#124;').replace('\n', ' ') for v in values) + ' |'
    return '\n'.join([line(headers), line(['---'] * len(headers)), *(line(row) for row in rows)])

def section(text, start, end, content):
    if text.count(start) != 1 or text.count(end) != 1:
        raise ValueError(f'Expected unique markers: {start}, {end}')
    before, _, remaining = text.partition(start)
    old, found, after = remaining.partition(end)
    if not found or not old:
        raise ValueError(f'Unrecognized section: {start}')
    return before + start + content + end + after

def standalone(review):
    name = review.get('name', '')
    source = review.get('source', 'other')
    vendor = review.get('vendor', '')
    kopecks = review.get('priceKopecks')
    if not isinstance(name, str) or not name.strip() or not isinstance(source, str) or source not in SOURCES or not isinstance(vendor, str):
        raise ValueError(f'Invalid standalone review: {review["id"]}')
    if kopecks is not None and (type(kopecks) is not int or not 0 <= kopecks <= 2**53 - 1):
        raise ValueError(f'Invalid price in kopecks: {review["id"]}')
    price = '' if kopecks is None else f'{money(kopecks / 100)} ₽'
    return dict(name=name.strip(), source=source, vendor=vendor.strip(), priceKopecks=kopecks, pricePack=price, pricePerGram='')

purchases = load('data/purchases.json', 'purchases')
reviews = load('data/reviews.json', 'reviews')
if len(purchases) != 1:
    raise ValueError('The current site supports exactly one receipt')
purchase = purchases[0]
receipt_date = date.fromisoformat(purchase['date']).strftime('%d.%m.%Y')
if purchase['currency'] != 'RUB' or type(purchase['reportedTotal']) is not int or purchase['reportedTotal'] < 0:
    raise ValueError('Expected a nonnegative receipt total in RUB')
items = {}
for item in purchase['items']:
    key = item['id']
    if key in items or not item['name'].strip() or type(item['grams']) is not int or item['grams'] <= 0 or type(item['price']) is not int or item['price'] < 0:
        raise ValueError(f'Invalid or duplicate item: {key}')
    items[key] = item
if not items:
    raise ValueError('Empty receipt')

receipt_rows = [(i['name'], i['grams'], i['price']) for i in items.values()]
receipt = dict(shop=purchase['shop'], date=receipt_date, total=purchase['reportedTotal'], items=receipt_rows)
site_reviews, journal_rows = [], []
seen = set()
fields = ('date', 'type', 'sub', 'treeImg', 'treeTitle', 'place', 'brewing', 'taste', 'state', 'mustBuy')
for review in reviews:
    key = review['id']
    if key in seen:
        raise ValueError(f'Duplicate review: {key}')
    seen.add(key)
    date.fromisoformat(review['date'])
    if type(review['rating']) is not int or not 1 <= review['rating'] <= 5:
        raise ValueError(f'Invalid rating: {key}')
    row = {field: review.get(field, '') for field in fields}
    if not all(isinstance(value, str) for value in row.values()):
        raise ValueError(f'Expected text review fields: {key}')
    row['rating'] = str(review['rating'])
    if review.get('purchaseId') is None and review.get('itemId') is None:
        row.update(standalone(review))
        origin = ' · '.join(filter(None, (SOURCES[row['source']], row['vendor'])))
        price = ' · '.join(filter(None, (row['pricePack'], origin)))
    else:
        if review.get('purchaseId') != purchase['id'] or review.get('itemId') not in items:
            raise ValueError(f'Missing receipt item: {key}')
        item = items[review['itemId']]
        per_gram = f'{money(item["price"] / item["grams"])} ₽/г'
        pack = f'{item["grams"]} г = {money(item["price"])} ₽'
        row.update(name=item['name'], pricePerGram=per_gram, pricePack=pack)
        price = f'{per_gram} ({pack})'
    site_reviews.append(row)
    alias = review.get('alias', '')
    name = f'{row["name"]} ({alias})' if alias else row['name']
    journal_rows.append((row['date'], name, row['sub'] or row['type'], price, row['place'], row['brewing'], row['taste'], row['state'], row['rating'], row['mustBuy']))

note = '<!-- Данные формируются из data/purchases.json и data/reviews.json. -->'
review_table = table(('Дата отзыва', 'Чай', 'Тип и регион', 'Цена и покупка', 'Место чаепития', 'Особенности заварки', 'Аромат и вкус', 'Состояние', 'Оценка', 'Надо брать'), journal_rows)
readme = section(read('README.md'), '## Таблица оценок', '## Шкала оценок', f'\n\n{note}\n\n{review_table}\n\n')
collection_table = table(('Чай', 'Вес', 'Цена', 'Цена за 1 г'), ((name, f'{grams} г', f'{money(cost)} ₽', f'{money(cost / grams)} ₽/г') for name, grams, cost in receipt_rows))
collection = section(read('collection.md'), '# Коллекция и цены', 'Итого по списку из магазина:', f'\n\nЗакупка и цены на чаи (источник цен для таблицы оценок в [README.md](README.md)).\n\n{note}\n\n{collection_table}\n\n')
summary_marker = 'Итого по списку из магазина:'
summary_start = collection.index(summary_marker) + len(summary_marker)
summary_tail = collection.find('\n', summary_start)
collection = collection[:summary_start] + f' {money(purchase["reportedTotal"])} ₽ (сумма всех строк выше: {money(sum(cost for _, _, cost in receipt_rows))} ₽).' + (collection[summary_tail:] if summary_tail >= 0 else '\n')
js = read('site.js')
start, end = 'const defaults=', 'const $=id=>'
block = json.dumps(site_reviews, ensure_ascii=False, indent=1) + ';\nconst receipt=' + json.dumps(receipt, ensure_ascii=False, separators=(',', ':')) + ';\n'
js = section(js, start, end, block)
for name, content in {'site.js': js, 'README.md': readme, 'collection.md': collection}.items():
    (ROOT / name).write_text(content, encoding='utf-8')
