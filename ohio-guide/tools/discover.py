"""Review public directory candidates. Fetches exact HTTPS URLs, never follows redirects."""
import argparse
import concurrent.futures
from datetime import datetime, timezone
from html.parser import HTMLParser
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = 'https://www.supremecourt.ohio.gov/courts/judicial-system/ohio-trial-courts/'
RESOURCES = {
    'fatherhood': ['https://fatherhood.ohio.gov/'],
    'legal-aid': ['https://www.ohiolegalhelp.org/', 'https://www.ohiobar.org/'],
    'child-support': ['https://jfs.ohio.gov/child-support', 'https://jfs.ohio.gov/child-support/office-of-child-support', 'https://codes.ohio.gov/ohio-revised-code/chapter-3119'],
    'mental-health': ['https://mha.ohio.gov/', 'https://988lifeline.org/'],
    'employment': ['https://ohiomeansjobs.ohio.gov/', 'https://www.ohiomeansjobs.com/', 'https://www.ohiolegalhelp.org/topic/unemployment'],
    'housing': ['https://ohiohome.org/', 'https://development.ohio.gov/individual/energy-assistance', 'https://www.ohiolegalhelp.org/topic/eviction'],
    'family-assistance': ['https://benefits.ohio.gov/', 'https://childrenandyouth.ohio.gov/', 'https://www.ohiolegalhelp.org/topic/food-SNAP', 'https://miamivalleycap.org/'],
}



def request(url):
    result = subprocess.run([
        'curl', '--silent', '--proto', '=https', '--max-time', '7',
        '--max-filesize', '1000000', '--write-out', '\n%{http_code}\n%{content_type}', url,
    ], capture_output=True, check=False)
    body, status, media = result.stdout.rsplit(b'\n', 2) if result.stdout.count(b'\n') >= 2 else (b'', b'000', b'')
    return int(status or b'0'), media.decode(errors='replace'), body.decode(errors='replace') if result.returncode == 0 else ''


class Directory(HTMLParser):
    def __init__(self):
        super().__init__()
        self.href = None
        self.labels = []
        self.links = []
    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.href = dict(attrs).get('href')
            self.labels = []
    def handle_data(self, data):
        if self.href:
            self.labels.append(data)
    def handle_endtag(self, tag):
        if tag == 'a' and self.href:
            self.links.append((self.href, ' '.join(''.join(self.labels).split())))
            self.href = None


def https_candidate(url):
    parsed = urlsplit(url)
    if (parsed.scheme not in {'http', 'https'} or
        not re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,}', parsed.netloc) or
        parsed.query or parsed.fragment or '%' in parsed.path):
        return None
    return 'https://' + parsed.netloc + (parsed.path or '/')


TOPIC_TITLES = {
    'https://codes.ohio.gov/ohio-revised-code/chapter-3119': r'3119',
    'https://www.ohiolegalhelp.org/topic/unemployment': r'unemployment',
    'https://www.ohiolegalhelp.org/topic/eviction': r'eviction',
    'https://www.ohiolegalhelp.org/topic/food-SNAP': r'food|snap',
    'https://ohiohome.org/': r'ohio housing finance',
    'https://988lifeline.org/': r'988',
}

def audit(row):
    status, media, body = request(row['url'])
    title = re.search(r'<title[^>]*>([^<]{1,240})</title>', body, re.I | re.S)
    title = ' '.join(title[1].split()) if title else ''
    same_county = re.search(r'\b' + re.escape(row.get('county', '')) + r'\s+County\b', body, re.I) if row.get('county') else False
    court = bool(re.search(r'court|clerk', title, re.I))
    relevant_label = bool(re.search(r'domestic|juvenile|family|common pleas|clerk', row['label'], re.I))
    review = 'discovered'
    reason = 'Endpoint or editorial verification still required'
    if status in {404, 410} or 300 <= status < 400:
        review, reason = 'outdated', 'Listed URL missing or redirects'
    elif status == 200 and 'text/html' in media and row['url'] in TOPIC_TITLES and re.search(TOPIC_TITLES[row['url']], title, re.I):
        review, reason = 'verified', 'Known publisher and topic title matched; resource eligibility and authority still require approval'
    elif status == 200 and 'text/html' in media and title and same_county and court and relevant_label:
        review, reason = 'verified', 'Court title, county and relevant directory label matched; procedures not reviewed'
    elif status == 200 and 'text/html' in media and court and not relevant_label and row.get('county'):
        review, reason = 'rejected', 'Court division falls outside the first-pass family scope'
    return {**row, 'id': 'audit-' + hashlib.sha256((row['county'] + '|' + row['url']).encode()).hexdigest()[:16], 'state': review, 'http': status, 'title': title, 'reason': reason}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    catalog = (ROOT / 'catalog.mjs').read_text()
    counties = set(re.search(r"counties = '([^']+)'", catalog)[1].replace('Van-Wert','Van_Wert').split())
    counties = {county.replace('_', ' ') for county in counties}
    old = json.loads((ROOT / 'county-candidates.mjs').read_text().split('export const countyCandidates = ',1)[1].strip().removesuffix(';'))
    missing = counties - {row['county'] for row in old}
    status, _, html = request(DIRECTORY)
    if status != 200 or not html:
        raise SystemExit('Official directory not available')
    directory = Directory()
    directory.feed(html)
    rows = { (row['county'], row['url']): {**row, 'category':'court', 'discovery':'court-directory'} for row in old }
    for link,label in directory.links:
        county = re.match(r'^(.+?) County\b', label)
        candidate = https_candidate(link)
        if county and county[1] in missing and candidate:
            rows[(county[1], candidate)] = {'county':county[1], 'url':candidate, 'label':label,
              'category':'court', 'discovery':'https-directory-probe'}
    for category, links in RESOURCES.items():
        for url in links:
            rows[('',url)] = {'county':'', 'url':url, 'label':category, 'category':category, 'discovery':'statewide-intake'}
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        audited = list(pool.map(audit, rows.values()))
    payload = {'checked':datetime.now(timezone.utc).date().isoformat(),'directory':DIRECTORY,'resources':audited}
    Path(args.out).write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n')
    print(len(old), 'existing and', len(audited)-len(old), 'additional candidates checked')

if __name__ == '__main__':
    main()
