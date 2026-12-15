import os, subprocess, json, threading, time, base64, sys

import sys
url = "file://" + os.path.join(os.getcwd(), sys.argv[1])
r1, w1 = os.pipe()  # parent writes -> chrome fd3
r2, w2 = os.pipe()  # chrome fd4 -> parent reads

def preexec():
    os.dup2(r1, 3)
    os.dup2(w2, 4)

proc = subprocess.Popen(
    ["hatch-chromium-sandbox", "--headless=new", "--no-sandbox",
     "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
     "--remote-debugging-pipe", "--window-size=1600,900", "about:blank"],
    preexec_fn=preexec, pass_fds=(3, 4),
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env={**os.environ, "HATCH_CHROMIUM_SANDBOX_DEFAULT_READS": os.getcwd()})
os.close(r1); os.close(w2)

responses = {}
events = []
lock = threading.Lock()

def reader():
    buf = b""
    while True:
        try:
            chunk = os.read(r2, 65536)
        except OSError:
            break
        if not chunk:
            break
        buf += chunk
        while b"\x00" in buf:
            msg, buf = buf.split(b"\x00", 1)
            if not msg.strip():
                continue
            try:
                obj = json.loads(msg)
            except Exception:
                continue
            with lock:
                if "id" in obj:
                    responses[obj["id"]] = obj
                else:
                    events.append(obj)

threading.Thread(target=reader, daemon=True).start()

_id = [0]
def send(method, params=None, session=None, wait=True, timeout=20):
    _id[0] += 1
    mid = _id[0]
    payload = {"id": mid, "method": method, "params": params or {}}
    if session:
        payload["sessionId"] = session
    os.write(w1, json.dumps(payload).encode() + b"\x00")
    if not wait:
        return None
    deadline = time.time() + timeout
    while time.time() < deadline:
        with lock:
            if mid in responses:
                return responses.pop(mid)
        time.sleep(0.05)
    raise TimeoutError(method)

res = send("Target.createTarget", {"url": url})
target_id = res["result"]["targetId"]
res = send("Target.attachToTarget", {"targetId": target_id, "flatten": True})
session = res["result"]["sessionId"]
send("Page.enable", session=session)
send("Runtime.enable", session=session)
send("Log.enable", session=session)
send("Emulation.setDeviceMetricsOverride",
     {"width": 1600, "height": 900, "deviceScaleFactor": 1, "mobile": False},
     session=session)
send("Page.reload", {"ignoreCache": True}, session=session)
time.sleep(4)
errs=[e for e in events if e.get("method")=="Runtime.exceptionThrown"]
print("exceptions:",len(errs))
for e in errs[:3]: print(e["params"]["exceptionDetails"]["exception"]["description"][:400])
res = send("Page.captureScreenshot", {"format": "png"}, session=session, timeout=30)
data = res["result"]["data"]
open(sys.argv[2], "wb").write(base64.b64decode(data))
print(sys.argv[2], os.path.getsize(sys.argv[2]))
try:
    send("Browser.close", wait=False)
except Exception:
    pass
time.sleep(0.5)
proc.terminate()
