#!/usr/bin/env python3
"""My day on your computer, with ChatGPT answering directly.

It opens the app at http://127.0.0.1:18455, on this computer only. The app's files come from your own web address, each is
checked, and a copy stays here, so it also opens without a connection. You sign in with ChatGPT on OpenAI's own page;
this program keeps that sign-in in a file only you can read, and the page never gets it. A question goes to OpenAI only
when the app asks one.

Start:             python3 my-day.py              Stop: Ctrl+C
Icon on Windows:   python3 my-day.py --install    (copies the program and puts "My day" on your desktop)

It needs Python 3.8 or later and nothing else. It follows OpenAI's guide for apps that run locally:
https://developers.openai.com/siwc/token-sharing-open-source
"""
import base64, hashlib, hmac, json, os, re, secrets, shutil, subprocess, sys, threading, time, uuid
import urllib.error, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ISSUER = "https://auth.openai.com"
AUTHORIZE = ISSUER + "/api/accounts/authorize"
TOKEN = ISSUER + "/api/accounts/oauth/token"
REVOKE = ISSUER + "/api/accounts/oauth/revoke"
KEYS = ISSUER + "/.well-known/jwks.json"
API = "https://api.openai.com/v1"
RESOURCE = "https://api.openai.com/v1"
WEB = "https://kshtjpndy.github.io/my-day/"
NEEDED = "chatgpt.tokens.use.direct"
SCOPES = "openid profile email offline_access resource.invoke " + NEEDED
APP = "My day"
PORT = 18455  # always the same: the browser keeps the notes under this address
FOLDER = Path.home() / ".config" / "my-day-chatgpt"
PROGRAM = 2
KINDS = {"html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "png": "image/png", "webmanifest": "application/manifest+json", "txt": "text/plain; charset=utf-8"}


class Trouble(Exception):
    """Something went wrong. `code` is a fixed word that is safe to show and to copy."""

    def __init__(self, code, text):
        super().__init__(text)
        self.code, self.text = code, text


SAID = {
    "subscription_sharing_user_not_eligible": "OpenAI doesn't let this ChatGPT account or plan be used in other apps.",
    "subscription_sharing_usage_limit_exceeded": "Your ChatGPT plan has reached a limit for now. Look at your usage in ChatGPT and try again later.",
    "subscription_sharing_usage_unavailable": "OpenAI couldn't check your usage just now. Try again in a few minutes.",
    "subscription_sharing_user_unavailable": "OpenAI couldn't look up your account just now. Try again in a few minutes.",
    "subscription_sharing_invalid_user": "OpenAI didn't accept this sign-in any more. Sign in again.",
}


# ---- Talking to OpenAI ----
def send(url, form=None, body=None, token=None, timeout=60):
    """One request. Gives back the open answer; every fault becomes a Trouble without any secret in it."""
    head = {"Accept": "application/json", "User-Agent": "my-day-local"}
    data = None
    if form is not None:
        data, head["Content-Type"] = urllib.parse.urlencode(form).encode(), "application/x-www-form-urlencoded"
    if body is not None:
        data, head["Content-Type"], head["Accept"] = json.dumps(body).encode(), "application/json", "text/event-stream"
    if token:
        head["Authorization"] = "Bearer " + token
    try:
        return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=head), timeout=timeout)
    except urllib.error.HTTPError as wrong:
        raise fault(wrong.code, wrong.read(20000)) from None
    except (urllib.error.URLError, OSError) as wrong:
        if "CERTIFICATE" in str(wrong).upper():
            raise Trouble("certificate", "This computer or its network changes safe connections, so I stopped. A company computer often does this.") from None
        raise Trouble("no_connection", "OpenAI can't be reached from this computer. Check the internet connection.") from None


def word(value):
    """Only fixed words of OpenAI's own go into messages and the report, never free text."""
    value = str(value or "")
    return value if 0 < len(value) < 80 and all(c.isalnum() or c in "_.-" for c in value) else ""


def fault(status, raw):
    try:
        got = json.loads(raw)
    except ValueError:
        got = {}
    err = got.get("error") if isinstance(got, dict) else None
    code = word(err.get("code") or err.get("type")) if isinstance(err, dict) else word(err)
    text = SAID.get(code) or {
        401: "OpenAI didn't accept the sign-in.",
        403: "OpenAI doesn't allow this for your account, your plan or your country.",
        429: "Too many questions for now. Try again later.",
        503: "OpenAI's direct way is switched off or busy just now. Try again later.",
    }.get(status, "OpenAI answered with a fault.")
    return Trouble("%s %s" % (status, code) if code else str(status), text)


def read_json(answer):
    try:
        with answer:
            got = json.loads(answer.read(4000000))
    except (ValueError, OSError):
        got = None
    if not isinstance(got, dict):
        raise Trouble("unreadable", "OpenAI's answer couldn't be read.")
    return got


# ---- Checking who signed in ----
def unb64(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def b64(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def rsa_ok(message, signature, key):
    """RS256: PKCS#1 v1.5 with SHA-256, compared as a whole block."""
    n, e = int.from_bytes(unb64(key["n"]), "big"), int.from_bytes(unb64(key["e"]), "big")
    size = (n.bit_length() + 7) // 8
    if n.bit_length() < 2048 or len(signature) != size or int.from_bytes(signature, "big") >= n:
        return False
    tail = bytes.fromhex("3031300d060960864801650304020105000420") + hashlib.sha256(message).digest()
    want = b"\x00\x01" + b"\xff" * (size - len(tail) - 3) + b"\x00" + tail
    return hmac.compare_digest(pow(int.from_bytes(signature, "big"), e, n).to_bytes(size, "big"), want)


def check_id(token, client, nonce=None):
    """The ID token's signature, sender, receiver, time and nonce. Gives back what it says."""
    bad = Trouble("id_token", "The proof of who signed in isn't right, so I stopped.")
    try:
        first, second, third = token.split(".")
        head, said = json.loads(unb64(first)), json.loads(unb64(second))
        signature = unb64(third)
        if head.get("alg") != "RS256":
            raise bad
        keys = [k for k in read_json(send(KEYS)).get("keys", []) if k.get("kty") == "RSA" and k.get("kid") == head.get("kid")]
        if not any(rsa_ok((first + "." + second).encode(), signature, k) for k in keys):
            raise bad
        aud = said.get("aud") if isinstance(said.get("aud"), list) else [said.get("aud")]
        if said.get("iss") != ISSUER or client not in aud or not said.get("sub"):
            raise bad
        if nonce is not None and not hmac.compare_digest(str(said.get("nonce", "")), nonce):
            raise bad
        if float(said.get("exp", 0)) < time.time() - 300:
            raise Trouble("clock", "The sign-in looks too old. Check that the clock of this computer is right.")
        return said
    except (ValueError, KeyError, TypeError, AttributeError):
        raise bad from None


# ---- What stays on this computer ----
def own_folder():
    FOLDER.mkdir(parents=True, exist_ok=True)
    os.chmod(FOLDER, 0o700)


def save(name, value):
    own_folder()
    part = FOLDER / (name + "." + secrets.token_hex(4))
    with os.fdopen(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
        json.dump(value, file)
    os.replace(part, FOLDER / name)


def load(name):
    try:
        got = json.loads((FOLDER / name).read_text())
        return got if isinstance(got, dict) else {}
    except (OSError, ValueError):
        return {}


def host_id():
    got = load("host.json").get("id")
    if not got:
        got = "urn:uuid:" + str(uuid.uuid4())
        save("host.json", {"id": got})
    return got


# ---- The app's files ----
class App:
    """The two newest whole versions of the app. Every file is compared with its fingerprint each time it is handed out; a damaged one is mended first."""

    def __init__(self):
        self.place, self.versions, self.lock, self.looked = FOLDER / "app", [], threading.Lock(), 0
        for folder in sorted(self.folders(), key=lambda x: x.stat().st_mtime, reverse=True):
            got = self.read(folder)
            if got:
                self.versions.append(got)

    def folders(self, name=r"[0-9a-f]{12}"):
        try:
            return [x for x in self.place.iterdir() if re.fullmatch(name, x.name) and x.is_dir()]
        except OSError:
            return []

    @staticmethod
    def list_of(text):
        """What sw.js says: the version, and the fingerprint of each file. The version is the fingerprint of that list, so a damaged list shows."""
        got = re.search(r'VERSION = "([0-9a-f]{12})", FILES = (\{[^{}]*\})', text)
        try:
            files = json.loads(got.group(2)) if got else {}
        except ValueError:
            files = {}
        if not files.get("index.html") or not all(re.fullmatch(r"(?:vendor/)?[\w][\w.-]*", name) and re.fullmatch(r"[0-9a-f]{64}", str(value)) for name, value in files.items()) or hashlib.sha256(json.dumps(files, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()[:12] != got.group(1):
            raise Trouble("app_list", "The app's list of files couldn't be read.")
        return got.group(1), files

    def read(self, folder):
        """A version that lies here already. What the page can't start without must be right; the large extra files are looked at when they are asked for."""
        try:
            raw = (folder / "sw.js").read_bytes()
            version, files = self.list_of(raw.decode("utf-8", "replace"))
            files["sw.js"] = (folder / "sw.print").read_text("ascii").strip() if (folder / "sw.print").is_file() else hashlib.sha256(raw).hexdigest()
            return (version, files, folder) if version == folder.name and all(name.startswith("vendor/") or self.right(folder / name, want) for name, want in files.items()) else None
        except (OSError, ValueError, Trouble):
            return None

    @staticmethod
    def right(file, want):
        """The file's content, or nothing when it is gone or damaged."""
        try:
            body = file.read_bytes()
        except OSError:
            return None
        return body if hashlib.sha256(body).hexdigest() == want else None

    def get(self, name, want, version, timeout=120):
        """One file with the right fingerprint: from any version on this computer, else from the web address."""
        for folder in self.folders():
            body = self.right(folder / name, want)
            if body is not None:
                return body
        with send(WEB + urllib.parse.quote(name) + "?v=" + version, timeout=timeout) as answer:
            body = answer.read(60000000)
        if hashlib.sha256(body).hexdigest() != want:
            raise Trouble("app_file", "A file of the app didn't arrive whole. Try again in a few minutes.")
        return body

    @staticmethod
    def put(file, body):
        """Whole or not at all, also when the computer is switched off in the middle."""
        file.parent.mkdir(parents=True, exist_ok=True)
        part = file.with_name(file.name + "." + secrets.token_hex(4))
        try:
            part.write_bytes(body)
            os.replace(part, file)
        finally:
            if part.exists():
                part.unlink()

    def fetch(self, say=lambda n, of: None):
        """Take the version that the web address has now, also when it went back to an earlier one. Until all of it is here and right, nothing changes."""
        with self.lock:
            with send(WEB + "sw.js?at=%d" % time.time(), timeout=20) as answer:
                raw = answer.read(1000000)
            version, files = self.list_of(raw.decode("utf-8", "replace"))
            if self.versions and self.versions[0][0] == version:
                return False
            own_folder()
            final = self.place / version
            if any(version == one for one, _, _ in self.versions):  # it is here already: only what is damaged is fetched, and open pages keep their files
                for name, want in files.items():
                    if self.right(final / name, want) is None:
                        self.put(final / name, self.get(name, want, version))
                self.seal(final, raw)
                os.utime(final)  # the newest of the folders is the one to start with next time
            else:
                part = self.place / ("part-" + secrets.token_hex(4))
                try:
                    for n, (name, want) in enumerate(files.items()):
                        say(n, len(files))
                        self.put(part / name, self.get(name, want, version))
                    self.seal(part, raw)
                    shutil.rmtree(final, ignore_errors=True)
                    os.replace(part, final)
                finally:
                    shutil.rmtree(part, ignore_errors=True)
            self.versions = [(version, dict(files, **{"sw.js": hashlib.sha256(raw).hexdigest()}), final)] + [x for x in self.versions if x[0] != version][:1]
            for folder in self.folders(r"[0-9a-f]{12}|part-[0-9a-f]{8}"):
                if folder not in [x[2] for x in self.versions]:
                    shutil.rmtree(folder, ignore_errors=True)
            return True

    def seal(self, folder, raw):
        self.put(folder / "sw.js", raw)
        self.put(folder / "sw.print", hashlib.sha256(raw).hexdigest().encode())

    def look(self):
        """Is there another version? Every ten minutes at most, in the background."""
        if time.time() - self.looked < 540:
            return None
        self.looked = time.time()

        def newer():
            try:
                self.fetch()
            except (Trouble, OSError, ValueError):
                pass
        looking = threading.Thread(target=newer, daemon=True)
        looking.start()
        return looking

    def file(self, name, mark):
        """One file, always with the right fingerprint. A page of the version before still gets its own files."""
        name = name or "index.html"
        for version, files, folder in list(self.versions):
            if name in files and (not mark or mark == version or files[name].startswith(mark)):
                body = self.right(folder / name, files[name])
                if body is None:
                    body = self.mend(version, files, folder, name)
                if body is not None:
                    return body
                if not name.startswith("vendor/"):  # without this file the version can't run: the one before takes over
                    self.versions = [x for x in self.versions if x[0] != version]
        return None

    def mend(self, version, files, folder, name):
        """A damaged file is fetched again. If the web address has another version by now, that one is taken soon."""
        try:
            body = self.get(name, files[name], version, 20)
            self.put(folder / name, body)
            return body
        except (Trouble, OSError, ValueError):
            self.looked = 0
            return None


# ---- Signing in and asking ----
class Chat:
    def __init__(self):
        self.lock, self.renewing, self.pending, self.wrong, self.port = threading.Lock(), threading.Lock(), None, None, 0

    @property
    def back(self):
        return "http://127.0.0.1:%d/auth/callback" % self.port

    def state(self):
        kept = load("sign-in.json")
        return {"app": "my-day", "program": PROGRAM, "signed": bool(kept.get("refresh_token")), "allowed": bool(kept.get("refresh_token") and kept.get("allowed")),
                "wrong": {"code": self.wrong.code, "text": self.wrong.text} if self.wrong else None}

    def begin(self):
        """The address of OpenAI's own page, with fresh secrets for this one try."""
        kept, proof = load("sign-in.json"), secrets.token_urlsafe(64)
        old = kept.get("client_id")
        ask = {"client_id": old or "dynamic_agent_client", "ext_agent_host_id": host_id(), "response_type": "code",
               "redirect_uri": self.back, "scope": SCOPES, "resource": RESOURCE, "state": secrets.token_urlsafe(32),
               "nonce": secrets.token_urlsafe(32), "code_challenge_method": "S256",
               "code_challenge": b64(hashlib.sha256(proof.encode()).digest())}
        if old:
            if kept.get("id_token"):
                ask["id_token_hint"] = kept["id_token"]
            if not kept.get("allowed", True):
                ask["prompt"] = "consent"
        else:
            ask["agent_name_hint"] = APP
        with self.lock:
            self.pending = {"state": ask["state"], "nonce": ask["nonce"], "proof": proof, "back": self.back, "client": old, "sub": kept.get("sub"), "at": time.time()}
            self.wrong = None
        return AUTHORIZE + "?" + urllib.parse.urlencode(ask)

    def come_back(self, got):
        """OpenAI sends the browser back here. The state is good for one use."""
        with self.lock:
            want = self.pending
            if not want or not hmac.compare_digest(got.get("state", "").encode(), want["state"].encode()) or time.time() - want["at"] > 1800:
                self.wrong = Trouble("too_old", "This sign-in was too old or already used. Please begin again.")
                return
            self.pending = None
        try:
            self.finish(want, got)
            self.wrong = None
        except Trouble as wrong:
            self.wrong = wrong

    def finish(self, want, got):
        if got.get("iss") and got["iss"] != ISSUER:
            raise Trouble("issuer", "The answer didn't come from OpenAI, so I stopped.")
        if got.get("error"):
            if got["error"] == "access_denied":
                raise Trouble("access_denied", "The sign-in was stopped, or your ChatGPT plan wasn't allowed on OpenAI's page.")
            raise Trouble("sign_in " + (word(got["error"]) or "error"), "OpenAI's page answered with a fault.")
        client = want["client"] or got.get("client_id")
        if not client or client == "dynamic_agent_client" or (got.get("client_id") and got["client_id"] != client) or not got.get("code"):
            raise Trouble("registration", "OpenAI didn't finish the sign-in.")
        tokens = read_json(send(TOKEN, {"grant_type": "authorization_code", "client_id": client, "code": got["code"], "code_verifier": want["proof"], "redirect_uri": want["back"], "resource": RESOURCE}))
        said = check_id(str(tokens.get("id_token", "")), client, want["nonce"])
        if want["sub"] and want["sub"] != said["sub"]:
            raise Trouble("other_account", "This is another ChatGPT account than before. Sign out here first, then sign in with the new one.")
        if not self.keep(tokens, client, said["sub"], tokens.get("id_token"))["allowed"]:
            raise Trouble("not_allowed", "You are signed in, but your ChatGPT plan may not be used here. Either you left it out on OpenAI's page, or your plan doesn't include it.")

    def keep(self, tokens, client, sub, id_token):
        if not tokens.get("access_token"):
            raise Trouble("no_token", "OpenAI didn't finish the sign-in.")
        kept = load("sign-in.json")
        one = {"client_id": client, "sub": sub, "id_token": id_token, "access_token": tokens["access_token"],
               "refresh_token": tokens.get("refresh_token") or kept.get("refresh_token"),
               "allowed": NEEDED in str(tokens["scope"]).split() if "scope" in tokens else bool(kept.get("allowed")),
               "until": time.time() + float(tokens.get("expires_in") or 3600)}
        save("sign-in.json", one)
        return one

    def token(self, fresh=False):
        """A key for one question, renewed when it is old. Only one at a time, because each renewal ends the one before."""
        with self.renewing:
            kept = load("sign-in.json")
            if not kept.get("refresh_token"):
                raise Trouble("signed_out", "You aren't signed in with ChatGPT.")
            if not kept.get("allowed"):
                raise Trouble("not_allowed", "Your ChatGPT plan may not be used here.")
            if fresh or kept.get("until", 0) < time.time() + 120 or not kept.get("access_token"):
                try:
                    tokens = read_json(send(TOKEN, {"grant_type": "refresh_token", "client_id": kept["client_id"], "refresh_token": kept["refresh_token"], "resource": RESOURCE}))
                except Trouble as wrong:
                    if wrong.code.split(" ")[-1] in ("invalid_grant", "invalid_refresh_token", "token_expired", "refresh_token_expired", "refresh_token_invalidated", "refresh_token_reused"):
                        save("sign-in.json", {k: kept[k] for k in ("client_id", "sub", "id_token", "allowed") if k in kept})
                        raise Trouble("signed_out", "The sign-in has run out. Sign in once more.") from None
                    raise
                kept = self.keep(tokens, kept["client_id"], kept.get("sub"), tokens.get("id_token") or kept.get("id_token"))
            return kept["access_token"]

    def to_openai(self, *a, **more):
        """One request with the key. If the key isn't taken, it is renewed once."""
        try:
            return send(*a, token=self.token(), **more)
        except Trouble as wrong:
            if not wrong.code.startswith("401"):
                raise
        return send(*a, token=self.token(True), **more)

    def models(self):
        got = read_json(self.to_openai(API + "/models")).get("models")
        shown = [{"id": m["slug"], "name": str(m.get("display_name") or m["slug"])[:60]} for m in got if isinstance(m, dict) and m.get("visibility") == "list" and word(m.get("slug"))] if isinstance(got, list) else []
        if not shown:
            raise Trouble("no_model", "OpenAI offers no model for this account.")
        return shown[:30]

    def ask(self, talk, model):
        """The answer in pieces: {"text"} for words, {"wait"} while it thinks, and {"end"} only when OpenAI says it is complete."""
        shown = [m["id"] for m in self.models()]
        model = model if model in shown else shown[0]
        try:
            with self.to_openai(API + "/responses", body={"model": model, "input": talk, "store": False, "stream": True}, timeout=180) as answer:
                yield {"wait": True}
                for line in answer:
                    if not line.startswith(b"data:"):
                        continue
                    try:
                        event = json.loads(line[5:])
                    except ValueError:
                        continue
                    kind = event.get("type") if isinstance(event, dict) else None
                    if kind == "response.output_text.delta":
                        yield {"text": str(event.get("delta", ""))}
                    elif kind == "response.completed":
                        yield {"end": True}
                        return
                    elif kind == "response.incomplete":
                        yield {"end": True, "short": True}
                        return
                    elif kind in ("response.failed", "error"):
                        err = (event.get("response") or {}).get("error") or event.get("error") or event
                        code = word(err.get("code")) if isinstance(err, dict) else ""
                        raise Trouble(code or "failed", SAID.get(code, "ChatGPT stopped before the answer was complete."))
                    else:
                        yield {"wait": True}
        except OSError:
            pass
        raise Trouble("broken_off", "The answer broke off. Try again.")

    def sign_out(self):
        """Ends it at OpenAI and here. Says whether OpenAI confirmed it."""
        kept, sure = load("sign-in.json"), True
        if kept.get("refresh_token"):
            try:
                send(REVOKE, {"token": kept["refresh_token"], "token_type_hint": "refresh_token", "client_id": kept.get("client_id", "")}).close()
            except Trouble:
                sure = False
        try:
            (FOLDER / "sign-in.json").unlink()
        except FileNotFoundError:
            pass
        with self.lock:
            self.pending = self.wrong = None
        return sure


def talk_of(sent):
    """Only plain words from the two sides of a talk may go out."""
    talk = sent.get("talk") if isinstance(sent, dict) else None
    if not isinstance(talk, list) or not 0 < len(talk) <= 200 or not all(isinstance(x, dict) and x.get("role") in ("user", "assistant") and isinstance(x.get("content"), str) and x["content"] for x in talk) or talk[-1]["role"] != "user":
        raise Trouble("question", "This question has no form I know.")
    return [{"role": x["role"], "content": x["content"]} for x in talk]


# ---- This computer's own address ----
def handler(chat, app):
    class Page(BaseHTTPRequestHandler):
        server_version, sys_version = "my-day", ""

        def log_message(self, *_):  # addresses hold sign-in codes, so nothing is written down
            pass

        def head(self, status, kind, size=None, where=None):
            self.send_response(status)
            for name, value in (("Content-Type", kind), ("Cache-Control", "no-store" if kind.startswith("application/json") or where else "no-cache"), ("Referrer-Policy", "no-referrer"), ("X-Frame-Options", "DENY"), ("X-Content-Type-Options", "nosniff"), ("Cross-Origin-Resource-Policy", "same-origin")):
                self.send_header(name, value)
            if size is not None:
                self.send_header("Content-Length", str(size))
            if where:
                self.send_header("Location", where)
            self.end_headers()

        def out(self, status, body=b"", kind="text/plain; charset=utf-8", where=None):
            self.head(status, kind, len(body), where)
            self.wfile.write(body)

        def tell(self, what, status=200):
            self.out(status, json.dumps(what).encode(), "application/json; charset=utf-8")

        def mine(self):
            """Only this computer's own address, so that no web page can reach in under another name."""
            here = "127.0.0.1:%d" % chat.port
            if self.headers.get("Host") == here and self.headers.get("Origin", "http://" + here) == "http://" + here:
                return True
            self.out(403)
            return False

        def do_GET(self):
            if self.headers.get("Host") == "localhost:%d" % chat.port:
                return self.out(302, where="http://127.0.0.1:%d/my-day/" % chat.port)
            if not self.mine():
                return None
            at = urllib.parse.urlsplit(self.path)
            asked = {k: v[0] for k, v in urllib.parse.parse_qs(at.query).items()}
            if at.path in ("/", "/my-day"):
                return self.out(302, where="/my-day/")
            if at.path.startswith("/my-day/"):
                name = urllib.parse.unquote(at.path[8:])
                if name == "sw.js":
                    looking = app.look()
                    if looking:  # then the page hears of a new version at once
                        looking.join(8)
                body = app.file(name, asked.get("v"))
                if body is None and name in ("", "index.html"):
                    return self.out(503, b"The app's files on this computer are damaged, and its web address can't be reached just now. Connect to the internet and open this page again.\nYour notes are not in these files. They stay in your browser.")
                return self.out(404) if body is None else self.out(200, body, KINDS.get((name or "index.html").rsplit(".", 1)[-1], "application/octet-stream"))
            if at.path == "/auth/callback":
                chat.come_back(asked)
                return self.out(303, where="/my-day/?chatgpt")
            if at.path == "/helper/state":
                return self.tell(chat.state())
            return self.out(404)

        def do_POST(self):
            """The page's own questions. The extra header can't be sent by another web page without asking first, and nobody gets that yes."""
            size = self.headers.get("Content-Length") or ""
            if not self.mine():
                return None
            if self.headers.get("X-My-Day") != "1" or not size.isdigit() or int(size) > 4000000:
                self.close_connection = True
                return self.out(403)
            try:
                sent = json.loads(self.rfile.read(int(size)) or b"{}")
                if self.path == "/helper/sign-in":
                    return self.tell({"go": chat.begin()})
                if self.path == "/helper/sign-out":
                    return self.tell({"sure": chat.sign_out()})
                if self.path == "/helper/models":
                    return self.tell({"models": chat.models()})
                if self.path == "/helper/ask":
                    return self.answer(chat.ask(talk_of(sent), sent.get("model")))
                return self.out(404)
            except ValueError:
                return self.out(400)
            except Trouble as wrong:
                return self.tell({"wrong": {"code": wrong.code, "text": wrong.text}})

        def answer(self, pieces):
            self.head(200, "application/x-ndjson; charset=utf-8")
            try:
                try:
                    for piece in pieces:
                        self.line(piece)
                except Trouble as wrong:
                    self.line({"wrong": {"code": wrong.code, "text": wrong.text}})
            except OSError:  # the person stopped it: then the question to OpenAI ends too
                pieces.close()

        def line(self, piece):
            self.wfile.write(json.dumps(piece).encode() + b"\n")
            self.wfile.flush()

    return Page


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, *_):  # a browser that goes away is no fault, and nothing is written down
        pass


def serve(port=PORT):
    chat, app = Chat(), App()
    server = Server(("127.0.0.1", port), handler(chat, app))
    chat.port = server.server_address[1]
    return server, chat, app


def running():
    """Is it open already?"""
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open("http://127.0.0.1:%d/helper/state" % PORT, timeout=3) as answer:
            return json.loads(answer.read(10000)).get("app") == "my-day"
    except (OSError, ValueError, AttributeError):
        return False


# ---- Windows around it ----
def in_wsl():
    try:
        return "microsoft" in Path("/proc/version").read_text().lower()
    except OSError:
        return False


def show(url):
    """Open the browser. From WSL that is the browser of Windows."""
    try:
        if in_wsl():
            subprocess.run(["powershell.exe", "-NoProfile", "-Command", "Start-Process '%s'" % url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
            return
    except (OSError, subprocess.SubprocessError):
        pass
    try:
        import webbrowser
        webbrowser.open(url)
    except Exception:
        pass


def install():
    """The program in a fixed place, and "My day" on the desktop of Windows. Nothing else is changed, and nothing starts by itself."""
    here = FOLDER / "my-day.py"
    own_folder()
    if Path(__file__).resolve() != here.resolve():
        shutil.copyfile(__file__, here)
    if not in_wsl():
        return "The program is saved. Start it with:\n\n    python3 %s" % here
    name = os.environ.get("WSL_DISTRO_NAME", "")
    try:
        said = subprocess.run(["powershell.exe", "-NoProfile", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Environment]::GetFolderPath('Desktop')"], capture_output=True, timeout=30, check=True).stdout.decode("utf-8", "replace").strip()
        desk = Path(subprocess.run(["wslpath", "-u", said], capture_output=True, timeout=10, check=True).stdout.decode().strip())
        if not said or not desk.is_dir() or not re.fullmatch(r"[\w.-]+", name) or not re.fullmatch(r"[\w./-]+", str(here) + sys.executable):
            raise OSError
        with open(desk / "My day.cmd", "w", newline="", encoding="ascii") as file:
            file.write('@echo off\r\nrem Opens My day on this computer. Close the small window "My day" to stop it.\r\nstart "My day" /min wsl.exe -d %s -e %s %s\r\n' % (name, sys.executable, here))
    except (OSError, subprocess.SubprocessError):
        return "The program is saved, but the icon couldn't be put on your desktop. Start it here with:\n\n    python3 %s" % here
    return 'Done. "My day" is on your desktop now. A double-click opens it.'


def main():
    if "--install" in sys.argv[1:]:
        print("\n" + install() + "\n")
    address = "http://127.0.0.1:%d/my-day/" % PORT
    try:
        server, chat, app = serve()
    except OSError:
        if running():
            print("\nMy day is open already. I show it in your browser.\n")
            return show(address)
        print("\nSomething else uses this program's place, perhaps the sign-in test from before.\nClose its window (or press Ctrl and C in it) and start My day again.\n")
        return sys.exit(1)
    if not app.versions:
        print("\nThe first time, the app's files are fetched. This takes a moment.", flush=True)
        try:
            app.fetch(lambda n, of: print("  file %d of %d" % (n + 1, of), end="\r", flush=True))
        except Trouble as wrong:
            print("\n%s\n" % (wrong.text.replace("OpenAI can't", "The app's web address can't") if wrong.code == "no_connection" else wrong.text))
            return sys.exit(1)
        app.looked = time.time()
    else:  # open at once with what is here
        app.look()
    print("\nMy day is ready. If no page opens, open this address in your browser:\n\n    %s\n\nLeave this window open while you use it. To stop, close the window or press Ctrl and C.\n" % address, flush=True)
    threading.Thread(target=show, args=(address,), daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
