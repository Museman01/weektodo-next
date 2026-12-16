import argparse
import functools
import http.server
import pathlib
import webbrowser

parser = argparse.ArgumentParser(description="Start WeekToDo Next on this computer.")
parser.add_argument("--port", default=8765, type=int)
parser.add_argument("--no-browser", action="store_true")
args = parser.parse_args()
site = pathlib.Path(__file__).resolve().parent / "site"
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(site))
with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"WeekToDo Next: {url}", flush=True)
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
