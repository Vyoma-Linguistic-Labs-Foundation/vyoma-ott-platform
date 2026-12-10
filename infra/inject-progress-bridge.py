#!/usr/bin/env python3
"""
Adds the Vyoma progress bridge to every eBook and game package in a media bucket.

The bridge (public/vyoma-progress.js, served by the site) reports the visible flipbook pages or the
current Storyline slide to the watch page, which turns them into checkpoints (src/lib/checkpoints.ts).
This script inserts one line into each package's start page:

    <script src="https://<site>/vyoma-progress.js" defer></script>

Start pages found:
  - Flip PDF Professional: .../index.html next to mobile/javascript/config.js
  - Articulate Storyline:  .../story_html5.html next to html5/data/js/data.js
Pages that already have the line are skipped, so it is safe to run again after new uploads.

Uses the AWS CLI (no boto3 needed). Dry run by default.

  python3 infra/inject-progress-bridge.py vyoma-ott-dev-media-delivery https://dev.digitalsanskrit.com
  python3 infra/inject-progress-bridge.py vyoma-ott-dev-media-delivery https://dev.digitalsanskrit.com --apply --distribution E1GVKUHB9EO816
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from urllib.parse import quote

MARKER = b'vyoma-progress.js'


def aws(*args, capture=True):
    res = subprocess.run(['aws', *args], capture_output=capture, check=True)
    return res.stdout


def list_keys(bucket, prefix=''):
    out = aws('s3api', 'list-objects-v2', '--bucket', bucket, '--prefix', prefix, '--query', 'Contents[].Key', '--output', 'json')
    return json.loads(out or b'[]') or []


def start_pages(keys):
    present = set(keys)
    pages = []
    for k in keys:
        base = k.rsplit('/', 1)[0] + '/' if '/' in k else ''
        if k.endswith('/index.html') and base + 'mobile/javascript/config.js' in present:
            pages.append(('flipbook', k))
        elif k.endswith('story_html5.html') and base + 'html5/data/js/data.js' in present:
            pages.append(('storyline', k))
    return sorted(pages, key=lambda p: p[1])


def with_bridge(html, tag):
    if MARKER in html:
        return None
    for closing in (rb'</head>', rb'</body>'):
        m = re.search(closing, html, re.I)
        if m:
            return html[:m.start()] + tag + b'\n' + html[m.start():]
    return html + b'\n' + tag + b'\n'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('bucket', help='media bucket, e.g. vyoma-ott-dev-media-delivery')
    ap.add_argument('site', help='site origin that serves /vyoma-progress.js, e.g. https://dev.digitalsanskrit.com')
    ap.add_argument('--apply', action='store_true', help='write the changes (default: dry run)')
    ap.add_argument('--distribution', help='CloudFront distribution id to invalidate after --apply')
    ap.add_argument('--prefix', default='', help='only packages under this key prefix')
    args = ap.parse_args()

    site = args.site.rstrip('/')
    if not re.match(r'^https://[a-z0-9.-]+$', site):
        sys.exit('site must look like https://dev.digitalsanskrit.com')
    tag = f'<script src="{site}/vyoma-progress.js" defer></script>'.encode()

    keys = list_keys(args.bucket, args.prefix)
    pages = start_pages(keys)
    print(f'{len(pages)} package start pages in s3://{args.bucket}/{args.prefix}')

    changed, skipped = [], 0
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, 'page.html')
        for kind, key in pages:
            aws('s3', 'cp', '--only-show-errors', f's3://{args.bucket}/{key}', path)
            with open(path, 'rb') as f:
                html = f.read()
            new = with_bridge(html, tag)
            if new is None:
                skipped += 1
                continue
            changed.append(key)
            print(f'  {"add" if args.apply else "would add"} [{kind}] {key}')
            if args.apply:
                with open(path, 'wb') as f:
                    f.write(new)
                aws('s3', 'cp', '--only-show-errors', path, f's3://{args.bucket}/{key}',
                    '--content-type', 'text/html; charset=utf-8', '--cache-control', 'no-cache')

    print(f'{len(changed)} to change, {skipped} already have the bridge')
    if args.apply and changed and args.distribution:
        paths = ['/' + quote(k, safe='/') for k in changed]
        # One invalidation call takes many paths; CloudFront bills per path after the first 1,000 a month.
        batch = {'Paths': {'Quantity': len(paths), 'Items': paths}, 'CallerReference': f'bridge-{os.getpid()}'}
        aws('cloudfront', 'create-invalidation', '--distribution-id', args.distribution,
            '--invalidation-batch', json.dumps(batch))
        print(f'Invalidated {len(paths)} pages on {args.distribution}')
    elif not args.apply:
        print('Dry run: nothing written. Add --apply to write.')


if __name__ == '__main__':
    main()
