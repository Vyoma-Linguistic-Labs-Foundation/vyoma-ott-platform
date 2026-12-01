#!/usr/bin/env python3
"""
Point media URLs stored in the database at CloudFront instead of Bunny.

Scans every text column of the public schema (episode/course URLs, <iframe> HTML, thumbnails,
settings, ...) and replaces `http(s)://<host>/` (and `//<host>/`, and repeated slashes after the
host) with the new base URL.
Paths are kept as they are: S3 keys equal the Bunny storage paths (see bunny-storage-to-s3.py).

Dry run by default (counts and an example per column); --apply changes everything in one
transaction. Take a snapshot/backup first for production databases.

  # dev: main zone and the games zone (copied with --dest-prefix vyomalabs-lms/)
  python3 rewrite-media-urls.py \\
      --map digitalsanskrit.b-cdn.net=https://d1azwhygpfyubs.cloudfront.net \\
      --map vyomalabs-lms.b-cdn.net=https://d1azwhygpfyubs.cloudfront.net/vyomalabs-lms \\
      --psql "psql \\"\\$DATABASE_URL\\""          # add --apply to write

--psql is any command that runs psql against the target database.
To undo, run again with the mapping reversed only if no other URLs use the new base; prefer
restoring the backup.
"""
import argparse
import re
import shlex
import subprocess
import sys


def literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def ident(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def psql(cmd, sql, stdin=None):
    args = shlex.split(cmd) + ["-X", "-q", "-tA", "-F", "\t", "-v", "ON_ERROR_STOP=1"]
    if stdin is None:
        args += ["-c", sql]
    out = subprocess.run(args, input=stdin, check=True, capture_output=True, text=True)
    return out.stdout


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--map", action="append", required=True, metavar="HOST=BASE_URL",
                    help="e.g. digitalsanskrit.b-cdn.net=https://dxxxx.cloudfront.net (repeatable)")
    ap.add_argument("--psql", default='psql "$DATABASE_URL"', help="command that runs psql against the database")
    ap.add_argument("--apply", action="store_true", help="write the changes (default: dry run)")
    args = ap.parse_args()

    mappings = []
    for m in args.map:
        host, sep, base = m.partition("=")
        host, base = host.strip().lower(), base.strip().rstrip("/")
        if not sep or not host or not re.match(r"^https://[^/]+", base):
            sys.exit(f"Bad --map {m!r}: expected HOST=https://new-host[/folder]")
        # http://host/, https://host/ and protocol-relative //host/ - plus any extra slashes after the
        # host (Bunny serves "host//Audio/x.mp3", but on S3 "/Audio/x.mp3" is a different key)
        mappings.append((host, base, r"(https?:)?//" + re.escape(host) + "/+"))

    target = psql(args.psql, "select current_database() || ' on ' || coalesce(inet_server_addr()::text, 'local socket')").strip()
    print(f"Database: {target}  ({'APPLY' if args.apply else 'dry run'})")

    columns = [line.split("\t") for line in psql(args.psql, """
        select table_name, column_name from information_schema.columns
        where table_schema = 'public' and data_type in ('text', 'character varying')
          and table_name <> '_prisma_migrations'
        order by 1, 2""").splitlines() if line]

    updates, total = [], 0
    for table, column in columns:
        for host, base, pattern in mappings:
            where = f"{ident(column)} ilike {literal('%' + host + '%')}"
            n = int(psql(args.psql, f"select count(*) from public.{ident(table)} where {where}").strip() or 0)
            if not n:
                continue
            total += n
            sample = psql(args.psql, f"select left({ident(column)}, 400) from public.{ident(table)} where {where} limit 1").strip()
            match = re.search(pattern + r"[^\s\"'<>]*", sample, re.I)
            before = match.group(0) if match else sample[:160]
            after = re.sub(pattern, base + "/", before, flags=re.I)
            print(f"  {table}.{column}: {n} row(s) with {host}\n      {before[:150]}\n   -> {after[:150]}")
            updates.append(
                f"update public.{ident(table)} set {ident(column)} = "
                f"regexp_replace({ident(column)}, {literal(pattern)}, {literal(base + '/')}, 'gi') where {where};")

    if not updates:
        print("Nothing to change.")
        return
    print(f"{total} value(s) in {len(updates)} column/host combination(s).")
    if not args.apply:
        print("Dry run only - nothing written. Re-run with --apply.")
        return

    psql(args.psql, None, stdin="begin;\n" + "\n".join(updates) + "\ncommit;\n")
    left = sum(int(psql(args.psql, f"select count(*) from public.{ident(t)} where {ident(c)} ilike {literal('%' + h + '%')}").strip() or 0)
               for t, c in columns for h, _, _ in mappings)
    print(f"Applied. Values still containing the old hosts: {left}")


if __name__ == "__main__":
    main()
