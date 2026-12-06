"""Dev helper: creates/reuses a Clerk test user and prints a session JWT (and sign-in ticket with --ticket)."""
import os, sys, json, urllib.request, urllib.error, urllib.parse
from dotenv import load_dotenv; load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]
EMAIL = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "worker+clerk_test@example.com"
def bapi(path, body=None, method="POST"):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, data=json.dumps(body).encode() if body is not None else None, method=method,
        headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))
users = bapi(f"/users?email_address={urllib.parse.quote(EMAIL)}", method="GET") if True else []
import urllib.parse
user = users[0] if users else bapi("/users", {"email_address": [EMAIL], "first_name": "Test", "last_name": "Worker", "skip_password_checks": True, "skip_password_requirement": True})
if "--ticket" in sys.argv:
    print(bapi("/sign_in_tokens", {"user_id": user["id"], "expires_in_seconds": 1800})["token"])
else:
    s = bapi("/sessions", {"user_id": user["id"]})
    print(bapi(f"/sessions/{s['id']}/tokens", {"expires_in_seconds": 3000})["jwt"])
