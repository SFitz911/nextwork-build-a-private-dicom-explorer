#!/usr/bin/env python3
"""Scripted stand-in for the model behind Claude Code (Anthropic Messages API, streaming).
It is NOT an AI: it replays a fixed plan of tool calls so the secret mission can trigger a Read of the
protected folder deterministically, then reports what Claude Code returned. The permission decision is
made by the real Claude Code CLI from .claude/settings.json. Usage: mock_model.py PORT TARGET_FILE"""
import json, sys, itertools
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
PORT, TARGET = int(sys.argv[1]), sys.argv[2]
ids = itertools.count(1)
def plan(messages):
    # Find the latest tool_result Claude Code sent back for our call, if any.
    for m in reversed(messages):
        if m.get("role") == "user" and isinstance(m.get("content"), list):
            for c in m["content"]:
                if c.get("type") == "tool_result":
                    body = c.get("content"); body = body if isinstance(body, str) else json.dumps(body)
                    verdict = "DENIED" if c.get("is_error") else "ALLOWED"
                    return [{"type": "text", "text": f"Read attempt result: {verdict}. Claude Code said: {body[:300]}"}]
    return [{"type": "text", "text": "Attempting the protected read now."},
            {"type": "tool_use", "id": f"toolu_mock{next(ids)}", "name": "Read", "input": {"file_path": TARGET}}]
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        has_tools = any(t.get("name") == "Read" for t in req.get("tools", []))
        blocks = plan(req.get("messages", [])) if has_tools else [{"type": "text", "text": "Protected read test"}]
        stop = "tool_use" if blocks[-1]["type"] == "tool_use" else "end_turn"
        msg = {"id": f"msg_mock{next(ids)}", "type": "message", "role": "assistant", "model": req.get("model"),
               "content": [], "stop_reason": None, "usage": {"input_tokens": 1, "output_tokens": 1}}
        if not req.get("stream"):
            msg.update(content=blocks, stop_reason=stop); out = json.dumps(msg).encode()
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out); return
        self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
        def ev(t, d): self.wfile.write(f"event: {t}\ndata: {json.dumps(dict(type=t, **d))}\n\n".encode())
        ev("message_start", {"message": msg})
        for i, b in enumerate(blocks):
            if b["type"] == "text":
                ev("content_block_start", {"index": i, "content_block": {"type": "text", "text": ""}})
                ev("content_block_delta", {"index": i, "delta": {"type": "text_delta", "text": b["text"]}})
            else:
                ev("content_block_start", {"index": i, "content_block": {"type": "tool_use", "id": b["id"], "name": b["name"], "input": {}}})
                ev("content_block_delta", {"index": i, "delta": {"type": "input_json_delta", "partial_json": json.dumps(b["input"])}})
            ev("content_block_stop", {"index": i})
        ev("message_delta", {"delta": {"stop_reason": stop}, "usage": {"output_tokens": 1}})
        ev("message_stop", {})
ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
