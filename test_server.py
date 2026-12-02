import hashlib
import http.cookiejar
import json
import sqlite3
import tempfile
import threading
import time
import unittest
from contextlib import closing
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener

from server import CommunityServer


class CommunityTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        (root / "assets").mkdir()
        (root / "assets" / "banner.mp4").write_bytes(b"0123456789")
        (root / "index.html").write_text("<title>Community test</title>")
        (root / ".git").mkdir()
        (root / ".git" / "config").write_text("private")
        self.server = CommunityServer(("127.0.0.1", 0), root / "events.sqlite3", "review-key", root)
        self.addCleanup(self.server.server_close)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.shutdown)
        self.base = f"http://127.0.0.1:{self.server.server_port}"
        self.owner, self.neighbor, self.board = (
            build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar())) for _ in range(3)
        )
        for client, name, affiliation in (
            (self.owner, "Avery", "Park Volunteers"),
            (self.neighbor, "Jules", ""),
            (self.board, "Morgan", ""),
        ):
            self.request(client, "/api/profile", {"displayName": name, "affiliation": affiliation})

    def request(self, client, route, body=None, status=200, headers=None):
        data = json.dumps(body).encode() if body is not None else None
        request = Request(
            self.base + route,
            data=data,
            headers={"Content-Type": "application/json", **(headers or {})},
        )
        try:
            response = client.open(request, timeout=3)
        except HTTPError as error:
            response = error
        with response:
            self.assertEqual(response.status, status, route)
            return json.load(response)

    def propose(self, **fields):
        return self.request(self.owner, "/api/proposals", {
            "title": "Park cleanup", "date": "2027-05-02", "time": "09:00",
            "endTime": "10:30", "location": "Park visitor center", "host": "Park Volunteers",
            "contact": "organizer@example.org", "description": "Help clear litter along the trail.",
            "accessibility": "Check in at the accessible entrance.", **fields,
        }, status=201)["event"]

    def test_private_review_and_approved_room(self):
        event = self.propose()
        proposal = "/api/proposals/" + event["id"]
        room = "/api/rooms/" + event["id"]
        self.assertEqual(event["status"], "pending")
        self.assertTrue(event["isOwn"])
        self.assertEqual(event["contact"], "organizer@example.org")
        self.assertEqual(self.request(self.neighbor, "/api/community")["proposals"], [])
        self.request(self.neighbor, proposal, status=404)
        self.request(self.neighbor, room, status=404)
        self.request(self.owner, proposal + "/decision", {"decision": "approved"}, status=403)

        session = self.request(self.board, "/api/board", {"key": "review-key"})
        self.assertTrue(session["isBoard"])
        self.request(self.board, proposal + "/messages", {
            "text": "Where should volunteers park?", "visibility": "public",
        }, status=201)
        self.request(self.owner, proposal + "/messages", {"text": "Use the visitor lot."}, status=201)
        review = self.request(self.owner, proposal)
        self.assertEqual(len(review["messages"]), 2)
        self.assertEqual([message["mine"] for message in review["messages"]], [False, True])
        self.assertEqual(review["messages"][0]["author"], "Morgan")
        self.assertTrue(review["messages"][0]["isBoard"])
        self.assertEqual(review["messages"][0]["visibility"], "private")
        self.assertEqual(review["messages"][1]["affiliation"], "Park Volunteers")
        self.assertFalse(self.request(self.board, proposal)["event"]["isOwn"])
        self.request(self.board, proposal + "/decision", {"decision": "approved"})
        self.request(self.board, proposal + "/decision", {"decision": "declined"}, status=409)
        approved = self.request(self.neighbor, room)
        self.assertNotIn("contact", approved["event"])
        self.assertGreater(approved["event"]["scenarioMemberCount"], 30)
        self.assertEqual(approved["event"]["memberCount"], 0)
        self.assertTrue(approved["messages"])
        self.assertTrue(all(message["isGuide"] and message["createdAt"] is None
                            for message in approved["messages"]))
        self.assertFalse(approved["event"]["joined"])

        self.request(self.neighbor, room + "/messages", {"text": "Hello", "channel": "chat"}, status=403)
        self.request(self.neighbor, room + "/join", {})
        self.request(self.neighbor, room + "/join", {})
        self.request(self.neighbor, room + "/messages", {"text": "Invalid", "channel": []}, status=400)
        self.request(self.neighbor, room + "/messages", {
            "text": "I'll come", "channel": "chat", "visibility": "public",
        }, status=201)
        self.request(self.neighbor, room + "/messages", {"text": "New time", "channel": "announcement"}, status=403)
        joined = self.request(self.owner, room + "/join", {})["event"]
        self.assertEqual(joined["memberCount"], 2)
        self.assertEqual(joined["scenarioMemberCount"], approved["event"]["scenarioMemberCount"])
        self.request(self.owner, room + "/messages", {
            "text": "Bring gloves.", "channel": "announcement", "visibility": "public",
        }, status=201)
        conversation = [message for message in self.request(self.neighbor, room)["messages"]
                        if not message["isGuide"]]
        self.assertEqual({row["channel"] for row in conversation}, {"chat", "announcement"})
        self.assertEqual([message["mine"] for message in conversation], [True, False])
        self.assertEqual([message["author"] for message in conversation], ["Jules", "Avery"])
        self.assertTrue(all("sender" not in message for message in conversation))
        self.assertNotIn("Where should volunteers park?", [row["text"] for row in conversation])
        older_write = self.request(self.neighbor, room + "/messages", {
            "text": "Written from an older page", "channel": "chat",
        }, status=201)["message"]
        self.assertEqual(older_write["visibility"], "members")
        self.assertIn(older_write["text"], [message["text"] for message in self.request(self.owner, room)["messages"]])
        guest = self.request(self.board, room)
        self.assertFalse(guest["event"]["joined"])
        self.assertNotIn("contact", guest["event"])
        guest_posts = [message for message in guest["messages"] if not message["isGuide"]]
        self.assertEqual([message["text"] for message in guest_posts], ["I'll come", "Bring gloves."])
        self.assertTrue(all(message["visibility"] == "public" for message in guest_posts))
        self.request(self.board, room + "/messages", {"text": "Still not a member", "channel": "chat"}, status=403)
        self.assertFalse(self.request(self.board, "/api/board/logout", {})["isBoard"])
        self.request(self.board, proposal, status=404)

    def test_decline_invalid_input_and_seeds(self):
        event = self.propose()
        board = "/api/board"
        proposal = "/api/proposals/" + event["id"]
        self.request(self.board, board, {"key": "wrong"}, status=403)
        self.request(self.board, board, {"key": "review-key"})
        self.request(self.board, proposal + "/decision", {"decision": []}, status=400)
        self.request(self.board, proposal + "/messages", {"text": "bad \ud800 text"}, status=400)
        self.request(self.board, proposal + "/decision", {"decision": "declined"})
        self.assertEqual(self.request(self.owner, proposal)["event"]["status"], "declined")
        self.request(self.owner, "/api/rooms/" + event["id"], status=404)
        self.request(self.owner, "/api/proposals", {"title": "Missing everything"}, status=400)
        self.request(self.owner, proposal + "/messages", {"text": "Forbidden"},
                     status=403, headers={"Sec-Fetch-Site": "cross-site"})
        rooms = self.request(self.neighbor, "/api/community")["rooms"]
        self.assertEqual({room["id"] for room in rooms if room["source"] == "township-listing"}, {
            "council-public-meeting", "noise-ordinance-hearing", "concord-holiday-celebration",
            "miss-brooke-music", "conditional-use-hearing",
        })
        self.assertTrue(all("contact" not in room and room["memberCount"] == 0 for room in rooms))
        self.assertTrue(all(room["scenarioMemberCount"] > 30 for room in rooms))

        later = [room for room in rooms if room["date"] > "2026-12-08"]
        self.assertGreaterEqual(len(later), 8)
        self.assertTrue(all(room["source"] in {"observance", "community-planning"} for room in later))
        self.assertEqual(later[-1]["date"], "2026-12-31")
        walk = self.request(self.neighbor, "/api/rooms/winter-trail-planning")
        self.assertEqual(walk["event"]["source"], "community-planning")
        self.assertFalse(walk["event"]["time"])
        self.assertFalse(walk["event"]["location"])
        self.assertIn("online planning", walk["event"]["description"])
        self.assertTrue(all(message["isGuide"] and message["createdAt"] is None for message in walk["messages"]))
        self.assertTrue(any("trail" in message["text"].lower() for message in walk["messages"]))


    def test_profile_required_and_persistent(self):
        visitor = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))
        room = "/api/rooms/council-public-meeting"
        self.assertFalse(self.request(visitor, "/api/session")["hasProfile"])
        self.request(visitor, room + "/join", {}, status=409)
        self.request(visitor, "/api/proposals", {}, status=409)
        self.request(visitor, "/api/profile", {"displayName": "  "}, status=400)
        saved = self.request(visitor, "/api/profile", {"displayName": " Casey  Reed "})
        self.assertEqual(saved, {
            "displayName": "Casey Reed", "affiliation": "", "hasProfile": True, "isBoard": False,
        })
        self.assertEqual(self.request(visitor, "/api/community")["session"], saved)
        self.assertEqual(self.request(visitor, room + "/join", {})["event"]["memberCount"], 1)
        self.assertEqual(self.request(visitor, room + "/join", {})["event"]["memberCount"], 1)
        self.assertEqual(self.request(self.neighbor, room)["event"]["memberCount"], 1)

    def test_legacy_profiles_migrate_without_losing_memberships_or_messages(self):
        root = Path(self.temp.name)
        database = root / "legacy.sqlite3"
        legacy_token = "a" * 43
        legacy_id = hashlib.sha256(legacy_token.encode()).hexdigest()
        with closing(sqlite3.connect(database)) as legacy, legacy:
            legacy.executescript("""
                CREATE TABLE sessions (id TEXT PRIMARY KEY, name TEXT NOT NULL, expires INTEGER NOT NULL);
                CREATE TABLE members (event TEXT NOT NULL, session TEXT NOT NULL, PRIMARY KEY(event, session));
                CREATE TABLE messages (
                    id INTEGER PRIMARY KEY, event TEXT NOT NULL, author TEXT NOT NULL,
                    isBoard INTEGER NOT NULL, text TEXT NOT NULL, channel TEXT NOT NULL, createdAt TEXT NOT NULL
                );
            """)
            legacy.execute("INSERT INTO sessions VALUES (?, ?, ?)", (legacy_id, "Neighbor 123456", int(time.time()) + 300))
            legacy.execute("INSERT INTO members VALUES (?, ?)", ("council-public-meeting", legacy_id))
            legacy.execute("INSERT INTO messages VALUES (1, ?, ?, 0, ?, 'chat', ?)", (
                "council-public-meeting", "Neighbor 123456", "Original message", "2026-12-01T12:00:00Z",
            ))
        server = CommunityServer(("127.0.0.1", 0), database, "review-key", root)
        self.addCleanup(server.server_close)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.shutdown)
        self.base = f"http://127.0.0.1:{server.server_port}"
        visitor = build_opener()
        headers = {"Cookie": "concord_session=" + legacy_token}
        room = "/api/rooms/council-public-meeting"

        profile = self.request(visitor, "/api/session", headers=headers)
        self.assertFalse(profile["hasProfile"])
        self.assertEqual(profile["displayName"], "Neighbor 123456")
        existing = self.request(visitor, room, headers=headers)
        self.assertTrue(existing["event"]["joined"])
        self.assertEqual(existing["event"]["memberCount"], 1)
        legacy_message = next(message for message in existing["messages"] if not message["isGuide"])
        self.assertEqual(legacy_message["text"], "Original message")
        self.assertEqual(legacy_message["visibility"], "members")
        self.assertFalse(legacy_message["mine"])
        guest = self.request(build_opener(), room)
        self.assertTrue(guest["messages"])
        self.assertTrue(all(message["isGuide"] for message in guest["messages"]))
        self.request(visitor, room + "/messages", {"text": "Missing a profile", "channel": "chat"},
                     status=409, headers=headers)
        self.request(visitor, "/api/profile", {"displayName": "Taylor"}, headers=headers)
        self.request(visitor, room + "/messages", {
            "text": "New message", "channel": "chat", "visibility": "public",
        }, status=201, headers=headers)
        migrated = [message for message in self.request(visitor, room, headers=headers)["messages"]
                    if not message["isGuide"]]
        self.assertEqual([message["author"] for message in migrated], ["Neighbor 123456", "Taylor"])
        self.assertEqual([message["mine"] for message in migrated], [False, True])
        public = self.request(build_opener(), room)["messages"]
        self.assertEqual([message["text"] for message in public if not message["isGuide"]], ["New message"])

    def test_static_files_and_video_ranges(self):
        for route in ("/.git/config", "/events.sqlite3", "/test_server.py", "/assets/"):
            with self.assertRaises(HTTPError) as result:
                self.owner.open(self.base + route, timeout=3)
            self.assertEqual(result.exception.status, 404)
        request = Request(self.base + "/assets/banner.mp4", headers={"Range": "bytes=2-5"})
        with self.owner.open(request, timeout=3) as response:
            self.assertEqual(response.status, 206)
            self.assertEqual(response.headers["Content-Range"], "bytes 2-5/10")
            self.assertEqual(response.read(), b"2345")


if __name__ == "__main__":
    unittest.main()
