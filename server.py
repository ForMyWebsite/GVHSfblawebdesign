"""Serve Concord Together and its community event hub."""

import argparse
import contextlib
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from collections import defaultdict, deque
from datetime import UTC, date, datetime
from http.cookies import CookieError, SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
SESSION_COOKIE = "concord_session"
SESSION_TTL = 30 * 24 * 60 * 60
STATIC_PAGE_TYPES = {".html", ".css", ".js", ".md"}
ASSET_TYPES = {
    ".svg", ".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".ico",
    ".mp4", ".webm", ".woff", ".woff2", ".txt", ".md",
}
PROPOSAL_TEXT_LIMITS = {
    "title": 100,
    "location": 160,
    "host": 120,
    "contact": 160,
    "description": 1600,
    "accessibility": 500,
}
EVENT_LISTINGS = (
    ("council-public-meeting", "Council Public Meeting", "2026-12-01",
     "The December 1 listing is for a public meeting of Concord Township Council. Use this room to "
     "discuss attendance, questions about the agenda, and ways to follow council business. The listing "
     "available to the hub confirms the date. It does not include a start time or venue."),
    ("noise-ordinance-hearing", "Noise Ordinance Public Hearing", "2026-12-02",
     "The December 2 public hearing concerns the Township noise ordinance. The room focuses on the "
     "hearing and how residents can follow or take part. The listing does not include the hearing "
     "time, location, or instructions for public comment."),
    ("concord-holiday-celebration", "Concord Celebrates the Holidays & Santa Visits", "2026-12-04",
     "The December 4 calendar entry lists a Concord holiday celebration and Santa visits. Families "
     "can use this room to plan their visit and share confirmed details about the schedule and location. "
     "The listing does not include a start time or venue."),
    ("miss-brooke-music", "Miss Brooke Music Holiday Class", "2026-12-05",
     "Miss Brooke Music Holiday Class is listed on December 5. Use this room for the class schedule, "
     "arrival questions, and any confirmed registration details. The listing does not specify the "
     "venue, time, age range, or what to bring."),
    ("conditional-use-hearing", "Conditional Use Public Hearing for Concord Acquisition, LLC",
     "2026-12-08", "The December 8 calendar lists a continuation of the public hearing on the "
     "conditional use application for Concord Acquisition, LLC. This room follows that application "
     "and any confirmed hearing updates. Venue, time, and application materials are not listed here."),
)
# Calendar observances and discussion dates are separate from verified listings
# and organizer submissions. They do not supply an appointment time or venue.
ADDITIONAL_ROOM_LISTINGS = (
    ("hanukkah", "Hanukkah begins", "2026-12-04",
     "Hanukkah begins on the evening of December 4. This calendar entry marks the start of the "
     "eight-night Jewish observance. Use the room to share confirmed local programs or talk about "
     "ways to observe the holiday.",
     "observance", ""),
    ("winter-reading-planning", "Winter reading visit planning", "2026-12-10",
     "Discuss an independent winter reading visit to Rachel Kohl Community Library. Use Resident "
     "Services to find the branch listing, then check hours and the catalog before traveling. "
     "December 10 is an online discussion date for sharing visit ideas.",
     "community-planning",
     "Check the branch entrance, accessible parking, and available reading formats if needed."),
    ("winter-trail-planning", "Winter trail walk planning", "2026-12-13",
     "Compare routes for a winter visit to a Concord-area park or trail. Before visiting on your own, "
     "check public opening hours, daylight, and trail or weather advisories. Use this online planning "
     "date to share route ideas and current conditions.",
     "community-planning",
     "Look for public information about parking, accessible routes, trail surface, and restrooms."),
    ("winter-donation-planning", "Winter donation drive planning", "2026-12-16",
     "Discuss whether a neighborhood collection would help a local support organization. Check what "
     "items an organization is currently accepting before arranging a drive. Use this planning room "
     "to compare needs, potential partners, and drop-off requirements.",
     "community-planning",
     "For any future collection, plan a way to participate that does not require carrying heavy items."),
    ("local-history-visit-planning", "Local history visit planning", "2026-12-19",
     "Gather ideas for an independent local history outing, such as a visit to Newlin Grist Mill. "
     "Use its current visitor information for indoor access, tours, and trail conditions. This "
     "online discussion is a place to compare options before deciding on a visit.",
     "community-planning",
     "Verify terrain, building access, restrooms, and any route differences before a visit."),
    ("winter-access-planning", "Winter access planning", "2026-12-22",
     "Discuss what would make community activities easier to reach in winter. Topics can include "
     "daylight, transit schedules, entrances, or step-free routes. The December 22 online "
     "discussion gathers suggestions for future activities.",
     "community-planning",
     "Share general accessibility suggestions; keep personal access requests between you and the event host."),
    ("christmas-day", "Christmas Day", "2026-12-25",
     "This calendar entry marks Christmas Day on December 25. If you plan to visit a public "
     "facility or use transit, check the service's holiday schedule before leaving.",
     "observance", ""),
    ("kwanzaa-begins", "Kwanzaa begins", "2026-12-26",
     "Kwanzaa begins on December 26 and continues through January 1. Neighbors can use this "
     "observance room to share learning resources and confirmed local programs.",
     "observance", ""),
    ("year-end-community-planning", "Year-end community planning", "2026-12-28",
     "Share what worked in local activities this year and which improvements would matter next year. "
     "Examples include easier ways to find programs, different start times, or clearer directions. "
     "The December 28 date is for an online discussion.",
     "community-planning",
     "Include ideas for people who cannot attend at the same time or cannot get to the same venue."),
    ("new-years-eve", "New Year's Eve", "2026-12-31",
     "This calendar entry marks the end of the year on December 31. Check the organizer's own "
     "listing for timing, transit, and admission before visiting any separately scheduled celebration.",
     "observance", ""),
)
ROOM_GUIDES = {
    "council-public-meeting": (
        "The public Council meeting is listed for December 1. The available listing does not "
        "include a start time or venue.",
        "If you're planning to attend, what would help you find the right place or follow the agenda?",
        "Use this thread to ask how to take part or share confirmed accessibility details.",
    ),
    "noise-ordinance-hearing": (
        "The December 2 hearing concerns the Township noise ordinance. The available listing "
        "does not include a start time or venue.",
        "What do you want to understand about the hearing or public comment process?",
        "If you're sharing a question about the ordinance, keep it focused on the proposal and hearing.",
    ),
    "concord-holiday-celebration": (
        "The December 4 listing combines a Concord holiday celebration with Santa visits. "
        "Start time and venue are not listed here.",
        "Planning a family visit? This is a place to ask about arrival, parking, or accessibility.",
        "If you find a confirmed event schedule, you can share it with neighbors here.",
    ),
    "miss-brooke-music": (
        "Miss Brooke Music Holiday Class is listed for December 5. Registration and class "
        "details are not included in the available listing.",
        "What would make it easier to decide whether the class is right for your household?",
        "Use this thread to ask about registration or what participants should bring.",
    ),
    "conditional-use-hearing": (
        "The December 8 hearing continues the conditional use application for Concord Acquisition, LLC.",
        "What information about attending or following the continued hearing would help?",
        "This thread is for questions about the named application and confirmed hearing updates.",
    ),
    "hanukkah": (
        "Hanukkah starts on the evening of December 4. Use this room to share confirmed public programs and learning resources.",
        "What local learning resources about the holiday would you recommend?",
        "If you know of a public program, share its date and an organizer source that others can check.",
    ),
    "winter-reading-planning": (
        "This is a reading visit planning discussion. Check branch hours before making a library trip.",
        "Which books would make a good winter reading list for different age groups?",
        "What information would help you plan the visit: parking, accessible formats, or branch hours?",
    ),
    "winter-trail-planning": (
        "Check current park rules and trail conditions before making an independent visit.",
        "Which publicly accessible trails have a surface that works for a winter visit?",
        "What would make a route easier to use, such as a shorter option or a nearby restroom?",
    ),
    "winter-donation-planning": (
        "Check an organization's needs and preferred drop-off arrangements before collecting supplies.",
        "Which local organization publishes a current list of the supplies it needs?",
        "How could someone take part without having to transport a box of donated items?",
    ),
    "local-history-visit-planning": (
        "Use current visitor information to check admission, hours, and tour availability.",
        "What Concord landmark would you like a first-time visitor to learn about?",
        "Which visitor details should a local-history guide make easiest to find?",
    ),
    "winter-access-planning": (
        "Join the online discussion to share winter access ideas for future community activities.",
        "Where are entrances, transit connections, or public routes hardest to understand in winter?",
        "What change would make a winter activity easier to join when daylight is limited?",
    ),
    "christmas-day": (
        "Christmas Day is December 25. Check individual holiday schedules rather than assuming a location is open.",
        "If you have confirmed public hours for a community service, where can others verify them?",
        "What information would help someone plan around a reduced holiday transit schedule?",
    ),
    "kwanzaa-begins": (
        "Kwanzaa runs from December 26 to January 1. Look to an organizer's listing for details of any local ceremony.",
        "What public learning resource would help a neighbor understand the observance?",
        "Have you seen a confirmed public program? Share its organizer and details if they are available.",
    ),
    "year-end-community-planning": (
        "Use this online discussion to suggest improvements for next year.",
        "Which past activity was easiest to participate in, and what made it work?",
        "Which change should come first next year: schedule information, directions, or more accessible formats?",
    ),
    "new-years-eve": (
        "December 31 marks New Year's Eve. Confirm any celebration details with its organizer.",
        "What details do you look for when checking an organizer's New Year's Eve listing?",
        "If you find a confirmed activity, what transport or access information would help others plan a visit?",
    ),
}
DEFAULT_ROOM_GUIDE = (
    "The calendar shows the event details supplied by the organizer. Watch this channel for confirmed changes.",
    "Have a question about attending? Use this discussion to ask about arrival, registration, or accessibility.",
    "If you're sharing an update, include where it came from so others can confirm it.",
)


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def timestamp():
    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def field_text(data, name, limit, *, optional=False):
    value = data.get(name, "" if optional else None)
    if not isinstance(value, str):
        raise ApiError(400, f"Enter valid text for {name}.")
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        raise ApiError(400, f"Enter valid text for {name}.") from None
    if any(ord(char) < 32 and char not in "\n\r\t" for char in value):
        raise ApiError(400, f"Enter valid text for {name}.")
    value = value.strip()
    if (not optional and not value) or len(value) > limit:
        raise ApiError(400, f"Enter up to {limit} characters for {name}.")
    return value


def proposal_fields(data):
    fields = {
        field: field_text(data, field, limit, optional=(field == "accessibility"))
        for field, limit in PROPOSAL_TEXT_LIMITS.items()
    }
    contact = fields["contact"]
    email = re.fullmatch(r"[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+", contact)
    phone = re.fullmatch(r"\+?[0-9(). -]+", contact) and 7 <= sum(c.isdigit() for c in contact) <= 15
    if not (email or phone):
        raise ApiError(400, "Enter an organization email address or phone number.")

    day = field_text(data, "date", 10)
    try:
        if date.fromisoformat(day).isoformat() != day:
            raise ValueError
    except ValueError:
        raise ApiError(400, "Choose a valid event date.") from None

    start = field_text(data, "time", 5)
    end = field_text(data, "endTime", 5, optional=True)
    if not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", start):
        raise ApiError(400, "Choose a valid start time.")
    if end and (not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", end) or end <= start):
        raise ApiError(400, "Choose an end time after the start time.")
    return {**fields, "date": day, "time": start, "endTime": end}


class CommunityServer(ThreadingHTTPServer):
    def __init__(self, address, database, board_key="", static_root=ROOT):
        self.database = Path(database).expanduser().resolve()
        self.root = Path(static_root).resolve()
        self.board_key = board_key
        self.board_sessions = set()
        self.rate_buckets = defaultdict(deque)
        self.lock = threading.Lock()
        self.database.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        # Start with private file permissions even if a database path was supplied.
        descriptor = os.open(self.database, os.O_CREAT | os.O_WRONLY, 0o600)
        os.close(descriptor)
        with contextlib.closing(self.connect()) as db, db:
            db.execute("PRAGMA journal_mode = WAL")
            db.executescript("""
                CREATE TABLE IF NOT EXISTS sessions (
                    id TEXT PRIMARY KEY, name TEXT NOT NULL, expires INTEGER NOT NULL,
                    affiliation TEXT NOT NULL DEFAULT '', has_profile INTEGER NOT NULL DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS events (
                    id TEXT PRIMARY KEY, owner TEXT REFERENCES sessions(id),
                    title TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL DEFAULT '',
                    endTime TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
                    host TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '',
                    description TEXT NOT NULL, accessibility TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'declined')),
                    source TEXT NOT NULL, createdAt TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS members (
                    event TEXT NOT NULL REFERENCES events(id),
                    session TEXT NOT NULL REFERENCES sessions(id),
                    PRIMARY KEY (event, session)
                );
                CREATE TABLE IF NOT EXISTS messages (
                    id INTEGER PRIMARY KEY, event TEXT NOT NULL REFERENCES events(id),
                    author TEXT NOT NULL, isBoard INTEGER NOT NULL,
                    text TEXT NOT NULL, channel TEXT NOT NULL, createdAt TEXT NOT NULL,
                    sender TEXT REFERENCES sessions(id), affiliation TEXT NOT NULL DEFAULT '',
                    public INTEGER NOT NULL DEFAULT 0
                );
                CREATE INDEX IF NOT EXISTS proposal_owner ON events(owner, status);
                CREATE INDEX IF NOT EXISTS message_thread ON messages(event, channel, id);
            """)
            db.execute("BEGIN IMMEDIATE")
            session_columns = {column["name"] for column in db.execute("PRAGMA table_info(sessions)")}
            if "affiliation" not in session_columns:
                db.execute("ALTER TABLE sessions ADD COLUMN affiliation TEXT NOT NULL DEFAULT ''")
            if "has_profile" not in session_columns:
                db.execute("ALTER TABLE sessions ADD COLUMN has_profile INTEGER NOT NULL DEFAULT 0")
            message_columns = {column["name"] for column in db.execute("PRAGMA table_info(messages)")}
            if "sender" not in message_columns:
                db.execute("ALTER TABLE messages ADD COLUMN sender TEXT REFERENCES sessions(id)")
            if "affiliation" not in message_columns:
                db.execute("ALTER TABLE messages ADD COLUMN affiliation TEXT NOT NULL DEFAULT ''")
            if "public" not in message_columns:
                db.execute("ALTER TABLE messages ADD COLUMN public INTEGER NOT NULL DEFAULT 0")
            seeded_at = timestamp()
            entries = [
                (slug, title, day, description, "township-listing", "")
                for slug, title, day, description in EVENT_LISTINGS
            ] + list(ADDITIONAL_ROOM_LISTINGS)
            db.executemany("""
                INSERT INTO events (id, title, date, description, source, accessibility, createdAt, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'approved')
                ON CONFLICT(id) DO UPDATE SET
                    description = excluded.description, accessibility = excluded.accessibility
                WHERE events.source = excluded.source
            """, ((*entry, seeded_at) for entry in entries))

        super().__init__(address, Handler)

    def connect(self):
        db = sqlite3.connect(self.database, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        return db

    def limit(self, address, bucket, maximum, seconds):
        now = time.monotonic()
        with self.lock:
            for key, stamps in list(self.rate_buckets.items()):
                while stamps and stamps[0] <= now - key[2]:
                    stamps.popleft()
                if not stamps:
                    del self.rate_buckets[key]
            stamps = self.rate_buckets[address, bucket, seconds]
            if len(stamps) >= maximum:
                raise ApiError(429, "Too many requests. Try again shortly.")
            stamps.append(now)


class Handler(SimpleHTTPRequestHandler):
    timeout = 15

    def __init__(self, request, client_address, server):
        super().__init__(request, client_address, server, directory=str(server.root))

    def log_message(self, _format, *_args):
        # Request paths, browser sessions, and application data stay out of the logs.
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; object-src 'none'; base-uri 'none'; "
                         "frame-ancestors 'self'; form-action 'self'")
        super().end_headers()

    def send_head(self):
        self.range_length = None
        path = Path(self.translate_path(self.path)).resolve()
        if path == self.server.root:
            path = path / "index.html"
        if not path.is_relative_to(self.server.root):
            self.send_error(404)
            return None
        parts = path.relative_to(self.server.root).parts
        extension = path.suffix.lower()
        allowed = (
            len(parts) == 1 and extension in STATIC_PAGE_TYPES
            or len(parts) > 1 and parts[0] == "assets" and extension in ASSET_TYPES
        )
        if (not allowed or any(part.startswith(".") for part in parts)
                or path == self.server.database or not path.is_file()):
            self.send_error(404)
            return None
        if extension == ".mp4" and self.headers.get("Range"):
            return self.video_range(path)
        # Serve the checked path so a symlink or directory listing cannot bypass the filter.
        try:
            file = path.open("rb")
        except OSError:
            self.send_error(404)
            return None
        stat = os.fstat(file.fileno())
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Content-Length", str(stat.st_size))
        self.send_header("Last-Modified", self.date_time_string(stat.st_mtime))
        if extension == ".mp4":
            self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        return file

    def video_range(self, path):
        try:
            file = path.open("rb")
        except OSError:
            self.send_error(404)
            return None
        size = os.fstat(file.fileno()).st_size
        match = re.fullmatch(r"bytes=(\d{0,20})-(\d{0,20})", self.headers["Range"])
        if match and (match[1] or match[2]):
            if match[1]:
                start = int(match[1])
                end = min(int(match[2]), size - 1) if match[2] else size - 1
            else:
                start = max(0, size - int(match[2]))
                end = size - 1
            if start <= end and start < size:
                self.range_length = end - start + 1
                file.seek(start)
                self.send_response(206)
                self.send_header("Content-Type", self.guess_type(str(path)))
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
                self.send_header("Content-Length", str(self.range_length))
                self.end_headers()
                return file
        file.close()
        self.send_response(416)
        self.send_header("Content-Range", f"bytes */{size}")
        self.send_header("Content-Length", "0")
        self.end_headers()
        return None

    def copyfile(self, source, outputfile):
        if self.range_length is None:
            super().copyfile(source, outputfile)
            return
        remaining = self.range_length
        while remaining:
            block = source.read(min(64 * 1024, remaining))
            if not block:
                break
            outputfile.write(block)
            remaining -= len(block)

    def do_GET(self):
        if urlsplit(self.path).path.startswith("/api/"):
            self.handle_api()
        else:
            super().do_GET()

    def do_POST(self):
        self.handle_api()

    def read_body(self):
        fetch_site = self.headers.get("Sec-Fetch-Site")
        origin = self.headers.get("Origin")
        if fetch_site and fetch_site != "same-origin":
            raise ApiError(403, "Open the hub directly before submitting.")
        if not fetch_site and origin:
            try:
                parsed_origin = urlsplit(origin)
            except ValueError:
                raise ApiError(403, "Open the hub directly before submitting.") from None
            if parsed_origin.scheme not in {"https", "http"} or parsed_origin.netloc != self.headers.get("Host"):
                raise ApiError(403, "Open the hub directly before submitting.")
        if self.headers.get_content_type() != "application/json":
            raise ApiError(415, "Send the request as JSON.")
        lengths = self.headers.get_all("Content-Length", [])
        if len(lengths) != 1 or self.headers.get("Transfer-Encoding"):
            raise ApiError(400, "The request has an invalid length.")
        length = lengths[0]
        if not re.fullmatch(r"[0-9]{1,8}", length) or not 0 < int(length) <= 16384:
            raise ApiError(413, "This request is too large or has no body.")
        try:
            body = json.loads(self.rfile.read(int(length)))
        except (ValueError, RecursionError):
            raise ApiError(400, "This request contains invalid JSON.") from None
        if not isinstance(body, dict):
            raise ApiError(400, "Use a JSON object for this request.")
        return body

    def session(self, db):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get("Cookie", ""))
        except CookieError:
            pass
        cookie = cookies.get(SESSION_COOKIE)
        if cookie and re.fullmatch(r"[A-Za-z0-9_-]{43}", cookie.value):
            token_hash = hashlib.sha256(cookie.value.encode()).hexdigest()
            session = db.execute("SELECT * FROM sessions WHERE id = ? AND expires > ?",
                                 (token_hash, int(time.time()))).fetchone()
            if session:
                return session["id"], session["name"], session["affiliation"], bool(session["has_profile"])

        token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        name = "Neighbor " + token_hash[:6].upper()
        db.execute("INSERT INTO sessions (id, name, expires) VALUES (?, ?, ?)",
                   (token_hash, name, int(time.time()) + SESSION_TTL))
        self.new_cookie = token
        return token_hash, name, "", False

    def handle_api(self):
        self.new_cookie = None
        try:
            self.server.limit(self.client_address[0], "api", 600, 60)
            path = urlsplit(self.path).path.removeprefix("/api/")
            if not self.path.startswith("/api/"):
                raise ApiError(404, "This endpoint does not exist.")
            posting = self.command == "POST"
            if posting:
                self.server.limit(self.client_address[0], "write", 120, 60)
            body = self.read_body() if posting else {}
            with contextlib.closing(self.server.connect()) as db, db:
                if posting:
                    db.execute("BEGIN IMMEDIATE")
                self.session_id, self.display_name, self.affiliation, self.has_profile = self.session(db)
                with self.server.lock:
                    self.is_board = self.session_id in self.server.board_sessions
                status, payload = self.route(db, path, posting, body)
        except ApiError as error:
            # A failed transaction may have rolled back a new session.
            self.new_cookie = None
            status, payload = error.status, {"error": str(error)}
        except sqlite3.Error:
            self.new_cookie = None
            status, payload = 503, {"error": "The event hub could not save or load data. Try again shortly."}

        encoded = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        if self.new_cookie:
            secure = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
            self.send_header("Set-Cookie", f"{SESSION_COOKIE}={self.new_cookie}; Path=/; "
                             f"HttpOnly; SameSite=Lax; Max-Age={SESSION_TTL}{secure}")
        self.end_headers()
        self.wfile.write(encoded)

    def session_view(self):
        return {
            "displayName": self.display_name,
            "affiliation": self.affiliation,
            "hasProfile": self.has_profile,
            "isBoard": self.is_board,
        }

    def save_profile(self, db, body):
        name = " ".join(field_text(body, "displayName", 60).split())
        affiliation = " ".join(field_text(body, "affiliation", 100, optional=True).split())
        db.execute("UPDATE sessions SET name = ?, affiliation = ?, has_profile = 1 WHERE id = ?",
                   (name, affiliation, self.session_id))
        self.display_name, self.affiliation, self.has_profile = name, affiliation, True
        return self.session_view()

    def require_profile(self):
        if not self.has_profile:
            raise ApiError(409, "Save a display name first.")

    def route(self, db, path, posting, body):
        if path == "session" and not posting:
            return 200, self.session_view()
        if path == "profile" and posting:
            return 200, self.save_profile(db, body)
        if path in {"board", "board/logout"} and posting:
            return 200, self.board_access(path, body)
        if path == "community" and not posting:
            return 200, self.community(db)
        if path == "proposals" and posting:
            return 201, {"event": self.submit_proposal(db, body)}

        match = re.fullmatch(r"(proposals|rooms)/([a-z0-9-]{1,64})(?:/(messages|decision|join))?", path)
        if match:
            group, event_id, action = match.groups()
            private = group == "proposals"
            event = self.get_event(db, event_id, private)
            if not posting and not action:
                payload = self.event_view(db, event, private)
                messages = self.thread(db, event_id, private, payload["joined"])
                return 200, {"event": payload, "messages": messages}

            if posting and action == "messages":
                return 201, {"message": self.add_message(db, event, body, private)}
            if posting and action == "decision" and private:
                return 200, {"event": self.decide(db, event, body)}
            if posting and action == "join" and not private:
                self.require_profile()
                db.execute("INSERT OR IGNORE INTO members VALUES (?, ?)", (event_id, self.session_id))
                return 200, {"event": self.event_view(db, event, private=False)}
        raise ApiError(404, "This endpoint does not exist.")

    def board_access(self, path, body):
        if path == "board":
            if not self.server.board_key:
                raise ApiError(503, "Board access is unavailable.")
            self.server.limit(self.client_address[0], "board", 6, 300)
            key = body.get("key")
            if (not isinstance(key, str) or len(key) > 200
                    or not hmac.compare_digest(key.encode("utf-8", "surrogatepass"), self.server.board_key.encode("utf-8"))):
                raise ApiError(403, "The board access key is incorrect.")
        self.is_board = path == "board"
        with self.server.lock:
            if self.is_board:
                self.server.board_sessions.add(self.session_id)
            else:
                self.server.board_sessions.discard(self.session_id)
        return self.session_view()

    def community(self, db):
        joined = {row[0] for row in db.execute("SELECT event FROM members WHERE session = ?", (self.session_id,))}
        common = "source = 'community-proposal'"
        if self.is_board:
            proposals = db.execute("SELECT * FROM events WHERE " + common
                                   + " ORDER BY status = 'pending' DESC, createdAt DESC").fetchall()
        else:
            proposals = db.execute("SELECT * FROM events WHERE " + common
                                   + " AND owner = ? ORDER BY createdAt DESC", (self.session_id,)).fetchall()
        rooms = db.execute("""
            SELECT events.*, (SELECT COUNT(*) FROM members WHERE event = events.id) AS memberCount
            FROM events WHERE status = 'approved' ORDER BY date, time, title
        """).fetchall()
        return {
            "session": self.session_view(),
            "proposals": [self.event_view(db, row, True, row["id"] in joined) for row in proposals],
            "rooms": [self.event_view(db, row, False, row["id"] in joined) for row in rooms],
        }

    def get_event(self, db, event_id, private):
        event = db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if event and private and event["source"] == "community-proposal":
            if self.is_board or event["owner"] == self.session_id:
                return event
        if event and not private and event["status"] == "approved":
            return event
        raise ApiError(404, "This event or proposal is not available.")

    def event_view(self, db, event, private, joined=None):
        if joined is None:
            joined = bool(db.execute("SELECT 1 FROM members WHERE event = ? AND session = ?",
                                     (event["id"], self.session_id)).fetchone())
        result = {name: event[name] for name in (
            "id", "title", "date", "time", "endTime", "location", "host",
            "description", "accessibility", "status", "source",
        )}
        result["joined"] = joined
        result["canAnnounce"] = joined and (self.is_board or event["owner"] == self.session_id)
        if private:
            result["contact"] = event["contact"]
            result["isOwn"] = event["owner"] == self.session_id
        else:
            result["memberCount"] = event["memberCount"] if "memberCount" in event.keys() else db.execute(
                "SELECT COUNT(*) FROM members WHERE event = ?", (event["id"],)
            ).fetchone()[0]
            # An illustrative room size is separate from saved membership and never creates member records.
            digest = hashlib.sha256(event["id"].encode()).digest()
            result["scenarioMemberCount"] = 31 + int.from_bytes(digest[:2], "big") % 51
        return result

    def submit_proposal(self, db, body):
        self.require_profile()
        event = {"id": secrets.token_hex(16), "owner": self.session_id, "createdAt": timestamp(),
                 **proposal_fields(body)}
        db.execute("""
            INSERT INTO events (
                id, owner, title, date, time, endTime, location, host, contact,
                description, accessibility, status, source, createdAt
            ) VALUES (
                :id, :owner, :title, :date, :time, :endTime, :location, :host, :contact,
                :description, :accessibility, 'pending', 'community-proposal', :createdAt
            )
        """, event)
        return self.event_view(db, self.get_event(db, event["id"], True), private=True)

    def thread(self, db, event_id, private, joined):
        filter_sql = "channel = 'review'" if private else "channel IN ('chat', 'announcement')"
        if not private and not joined:
            # Default visibility for migrated member posts stays members-only.
            filter_sql += " AND public = 1"
        recent = db.execute("""
            SELECT id, author, isBoard, text, channel, createdAt, affiliation,
                   sender = ? AS mine, public
            FROM messages
            WHERE event = ? AND """ + filter_sql + " ORDER BY id DESC LIMIT 200",
            (self.session_id, event_id),
        )
        messages = []
        if not private:
            for index, text in enumerate(ROOM_GUIDES.get(event_id, DEFAULT_ROOM_GUIDE)):
                messages.append({
                    "id": f"guide-{index}",
                    "author": "Room guide",
                    "affiliation": "",
                    "isBoard": False,
                    "mine": False,
                    "isGuide": True,
                    "visibility": "public",
                    "text": text,
                    "channel": "announcement" if index == 0 else "chat",
                    "createdAt": None,
                })
        for row in reversed(recent.fetchall()):
            message = dict(row)
            public = message.pop("public")
            message.update(
                isBoard=bool(row["isBoard"]),
                mine=bool(row["mine"]),
                isGuide=False,
                visibility="private" if private else ("public" if public else "members"),
            )
            messages.append(message)
        return messages

    def add_message(self, db, event, body, private):
        channel = "review" if private else body.get("channel")
        if not private:
            if channel not in ("chat", "announcement"):
                raise ApiError(400, "Choose a valid room channel.")
            access = self.event_view(db, event, private=False)
            if not access["joined"]:
                raise ApiError(403, "Join the room before posting.")
            if channel == "announcement" and not access["canAnnounce"]:
                raise ApiError(403, "Announcements are available to the event host and board.")
        self.require_profile()
        message = {
            "author": self.display_name,
            "affiliation": self.affiliation,
            "isBoard": self.is_board,
            "text": field_text(body, "text", 1200),
            "channel": channel,
            "createdAt": timestamp(),
        }
        # Only clients that showed a publication disclosure opt into guest visibility.
        public = not private and body.get("visibility") == "public"
        saved = db.execute("""
            INSERT INTO messages (event, author, isBoard, text, channel, createdAt, affiliation, sender, public)
            VALUES (:event, :author, :isBoard, :text, :channel, :createdAt, :affiliation, :sender, :public)
        """, {"event": event["id"], "sender": self.session_id, "public": int(public), **message})
        return {
            "id": saved.lastrowid,
            "mine": True,
            "isGuide": False,
            "visibility": "private" if private else ("public" if public else "members"),
            **message,
        }

    def decide(self, db, event, body):
        if not self.is_board:
            raise ApiError(403, "Only the board can approve or decline a proposal.")
        decision = body.get("decision")
        if decision not in ("approved", "declined"):
            raise ApiError(400, "Choose approve or decline.")
        if event["status"] != "pending":
            raise ApiError(409, "This proposal already has a decision.")
        db.execute("UPDATE events SET status = ? WHERE id = ?", (decision, event["id"]))
        return self.event_view(db, self.get_event(db, event["id"], True), private=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8080)
    data_root = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    parser.add_argument("--database", default=os.environ.get("CONCORD_DB") or
                        data_root / "concord-together" / "events.sqlite3")
    args = parser.parse_args()
    with CommunityServer((args.bind, args.port), args.database, os.environ.get("CONCORD_BOARD_KEY", "")) as server:
        print(f"Concord Together is listening on port {server.server_port}.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
