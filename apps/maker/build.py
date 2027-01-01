#!/usr/bin/env python3
"""Build the single-file downloadable app from the hosted files.

The hosted site (https://maker.2haks.xyz/) loads index.html + style.css + maker.js.
The "Download the app" link serves public/download/2haks-game-maker.html: the same
app with the CSS and JS inlined, so it runs offline from one HTML file.

Usage: python3 build.py [--check]
  --check  fail if the download file is out of date (do not write it)
"""

from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PUBLIC = HERE / "public"
DOWNLOAD = PUBLIC / "download" / "2haks-game-maker.html"


def build() -> str:
    html = (PUBLIC / "index.html").read_text(encoding="utf-8")
    css = (PUBLIC / "style.css").read_text(encoding="utf-8")
    js = (PUBLIC / "maker.js").read_text(encoding="utf-8")

    # Guard against accidental "</script>" / "</style>" in the sources.
    if "</script" in js.lower():
        raise SystemExit("maker.js contains </script> and cannot be inlined")
    if "</style" in css.lower():
        raise SystemExit("style.css contains </style> and cannot be inlined")

    link = '<link rel="stylesheet" href="./style.css">'
    script = '<script src="./maker.js" defer></script>'
    if link not in html or script not in html:
        raise SystemExit("index.html must contain the style link and maker.js script tags")

    out = html.replace(link, "<style>\n" + css + "\n</style>")
    out = out.replace(script, "")
    # The external script is deferred; inline scripts in <head> would run before the
    # body exists, so move the inlined app to the end of <body>.
    if "</body>" not in out:
        raise SystemExit("index.html has no </body> tag")
    out = out.replace("</body>", "<script>\n" + js + "\n</script>\n</body>", 1)
    marker = "<!-- single-file build: 2haks Game Maker -->"
    return out.replace("<!doctype html>", "<!doctype html>\n" + marker, 1)


def main() -> int:
    out = build()
    if "--check" in sys.argv:
        current = DOWNLOAD.read_text(encoding="utf-8") if DOWNLOAD.exists() else ""
        if current != out:
            print(f"{DOWNLOAD} is out of date; run python3 build.py")
            return 1
        print("download build is up to date")
        return 0
    DOWNLOAD.parent.mkdir(parents=True, exist_ok=True)
    DOWNLOAD.write_text(out, encoding="utf-8")
    print(f"wrote {DOWNLOAD} ({len(out):,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
