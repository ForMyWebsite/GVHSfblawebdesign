import http.cookiejar
import json
import tempfile
import threading
import unittest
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
        self.assertEqual(event["contact"], "organizer@example.org")
        self.assertEqual(self.request(self.neighbor, "/api/community")["proposals"], [])
        self.request(self.neighbor, proposal, status=404)
        self.request(self.neighbor, room, status=404)
        self.request(self.owner, proposal + "/decision", {"decision": "approved"}, status=403)

        session = self.request(self.board, "/api/board", {"key": "review-key"})
        self.assertTrue(session["isBoard"])
        self.request(self.board, proposal + "/messages", {"text": "Where should volunteers park?"}, status=201)
        self.request(self.owner, proposal + "/messages", {"text": "Use the visitor lot."}, status=201)
        self.assertEqual(len(self.request(self.owner, proposal)["messages"]), 2)
        self.request(self.board, proposal + "/decision", {"decision": "approved"})
        self.request(self.board, proposal + "/decision", {"decision": "declined"}, status=409)
        approved = self.request(self.neighbor, room)
        self.assertNotIn("contact", approved["event"])
        self.assertEqual(approved["messages"], [])
        self.assertFalse(approved["event"]["joined"])

        self.request(self.neighbor, room + "/messages", {"text": "Hello", "channel": "chat"}, status=403)
        self.request(self.neighbor, room + "/join", {})
        self.request(self.neighbor, room + "/join", {})
        self.request(self.neighbor, room + "/messages", {"text": "Invalid", "channel": []}, status=400)
        self.request(self.neighbor, room + "/messages", {"text": "I'll come", "channel": "chat"}, status=201)
        self.request(self.neighbor, room + "/messages", {"text": "New time", "channel": "announcement"}, status=403)
        self.request(self.owner, room + "/join", {})
        self.request(self.owner, room + "/messages", {
            "text": "Bring gloves.", "channel": "announcement",
        }, status=201)
        conversation = self.request(self.neighbor, room)["messages"]
        self.assertEqual({row["channel"] for row in conversation}, {"chat", "announcement"})
        self.assertNotIn("Where should volunteers park?", [row["text"] for row in conversation])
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
        self.assertEqual({room["id"] for room in rooms}, {
            "council-public-meeting", "noise-ordinance-hearing", "concord-holiday-celebration",
            "miss-brooke-music", "conditional-use-hearing",
        })
        self.assertTrue(all(room["source"] == "township-listing" and "contact" not in room for room in rooms))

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
