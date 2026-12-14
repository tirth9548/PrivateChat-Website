"""Tiny local web server for PrivateChat (Python standard library only, nothing to install).

    python app.py          ->  http://localhost:5000
    http://localhost:5000/rules  ->  the Firebase security rules to paste in the console

The chat itself runs in the browser and talks directly to Firebase.
"""
import json
import mimetypes
import os
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", 5000))

# Some Windows setups map .js to text/plain, which breaks ES modules.
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("application/json", ".json")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/rules":
            with open(os.path.join(ROOT, "config.json"), encoding="utf-8") as f:
                body = json.dumps(json.load(f)["databaseRules"], indent=2).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path.endswith(".py"):  # never serve source code
            self.send_error(404)
            return
        super().do_GET()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    url = f"http://localhost:{PORT}"
    print(f"PrivateChat running at {url}   (Ctrl+C to stop)")
    print(f"Firebase rules to paste in the console: {url}/rules")
    try:
        webbrowser.open(url)
    except Exception:
        pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
