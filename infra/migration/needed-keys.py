#!/usr/bin/env python3
"""
Build the list of Bunny storage keys the app actually uses, for s3-copy-keys.py --keys.

It scans every text column of the database for Bunny CDN URLs (plain URLs and src="..."/href="..."
inside HTML such as <iframe> embeds), maps them to storage keys and checks them against the zone
inventory. Flipbooks and games are HTML packages, so a referenced .html file pulls in its whole
folder.

  # 1. inventory of the zone (size<TAB>key per line)
  python3 ../bunny-storage-to-s3.py --list-only            # writes bunny-inventory-<zone>.tsv
  # 2. this script, against the database that will be served
  python3 needed-keys.py bunny-inventory-ott-files.tsv -o ott-files-needed-keys.txt \
      --psql "docker exec -i vyoma-ott-postgres psql -U vyoma -d vyoma_ott"

  # a second zone copied with --dest-prefix: same prefix on the output keys
  python3 needed-keys.py bunny-inventory-<zone>.tsv --host vyomalabs-lms.b-cdn.net \
      --key-prefix vyomalabs-lms/ -o lms-needed-keys.txt --psql "..."

--psql is any command that runs psql against the database (default: psql "$DATABASE_URL").
The output is generated data: do not commit it.
"""
import argparse
import collections
import os
import re
import shlex
import subprocess
import sys
import urllib.parse

# One query per text column that contains a Bunny URL, newlines flattened so each row is one line
COLUMNS_SQL = """
select string_agg(format(
  'select %L, regexp_replace(%I::text, E''[\\n\\r\\t]+'', '' '', ''g'') from %I where %I::text like ''%%b-cdn.net%%''',
  table_name || '.' || column_name, column_name, table_name, column_name), ' union all ')
from information_schema.columns
where table_schema = 'public' and data_type in ('text', 'character varying')
"""


def run_psql(psql_cmd, sql):
    out = subprocess.run(shlex.split(psql_cmd) + ["-X", "-q", "-tA", "-F", "\t", "-c", sql],
                         check=True, capture_output=True, text=True)
    return out.stdout


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inventory", help="bunny-inventory-<zone>.tsv from bunny-storage-to-s3.py --list-only")
    ap.add_argument("-o", "--output", default="ott-files-needed-keys.txt")
    ap.add_argument("--host", default="digitalsanskrit.b-cdn.net", help="Bunny pull-zone host of this storage zone")
    ap.add_argument("--psql", default='psql "$DATABASE_URL"', help="command that runs psql against the database")
    ap.add_argument("--key-prefix", default="", help="prefix for output keys (the zone's --dest-prefix in S3)")
    args = ap.parse_args()
    psql_cmd = args.psql.replace('"$DATABASE_URL"', shlex.quote(os.environ.get("DATABASE_URL", "")))

    inventory = {}
    with open(args.inventory) as fh:
        for line in fh:
            size, key = line.rstrip("\r\n").split("\t", 1)
            inventory[key] = int(size)

    union_sql = run_psql(psql_cmd, COLUMNS_SQL).strip()
    rows = run_psql(psql_cmd, union_sql).splitlines() if union_sql else []

    refs = collections.defaultdict(set)  # (host, key) -> columns that reference it
    for row in rows:
        column, _, value = row.partition("\t")
        value = value.strip()
        urls = re.findall(r'(?:src|href)\s*=\s*["\']([^"\']+)["\']', value) or ([value] if value.startswith("http") else [])
        for url in urls:
            m = re.match(r"https?://([a-z0-9-]+\.b-cdn\.net)/+(.*)", url.strip())
            if m:
                path = m.group(2).split("?")[0].split("#")[0]
                refs[(m.group(1), urllib.parse.unquote(path).strip())].add(column)

    ours = {key for host, key in refs if host == args.host}
    # A URL ending in "/" points at a folder (served as its index.html): copy the whole folder
    folder_refs = {k for k in ours if k.endswith("/") and any(i.startswith(k) for i in inventory)}
    found = {k for k in ours if k in inventory}
    missing = sorted(ours - found - folder_refs)
    packages = sorted({k.rsplit("/", 1)[0] + "/" for k in found if k.lower().endswith((".html", ".htm"))} | folder_refs)
    package_files = {k for k in inventory if any(k.startswith(p) for p in packages)}
    needed = {k for k in found if not k.lower().endswith((".html", ".htm"))} | package_files

    with open(args.output, "w") as fh:
        fh.write("".join(args.key_prefix + k + "\n" for k in sorted(needed)))

    print(f"{len(rows)} database values reference Bunny; {len(ours)} distinct paths on {args.host}")
    print(f"{len(packages)} HTML packages (whole folders), {len(missing)} referenced files not in the zone")
    for k in missing:
        print("  MISSING", k)
    other = collections.Counter(h for h, _ in refs if h != args.host)
    if other:
        print("other Bunny hosts referenced (need their own migration):", dict(other))
    total = sum(inventory[k] for k in needed)
    print(f"=> {len(needed)} files, {total / 1e9:.2f} GB written to {args.output}")


if __name__ == "__main__":
    sys.exit(main())
