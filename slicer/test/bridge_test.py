#!/usr/bin/env python3
"""Runs printer/bridge.py against the stand-in printer and checks every request and answer.
  python3 test/bridge_test.py"""
import hashlib, json, os, socket, subprocess, sys, tempfile, time, queue, threading

HERE = os.path.dirname(os.path.abspath(__file__))
def lines(proc, q):
    for l in proc.stdout:
        l = l.strip()
        if l: q.put(json.loads(l))
def start(args):
    p = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1)
    q = queue.Queue(); threading.Thread(target=lines, args=(p, q), daemon=True).start(); return p, q
def wait(q, test, what, t=10):
    end = time.time() + t; seen = []
    while time.time() < end:
        try: m = q.get(timeout=0.2)
        except queue.Empty: continue
        seen.append(m)
        if test(m): return m
    raise AssertionError("no %s within %ss; saw %s" % (what, t, seen[-6:]))
def send(p, **o): p.stdin.write(json.dumps(o) + "\n"); p.stdin.flush()

ok = 0
def check(cond, what):
    global ok
    if not cond: raise AssertionError(what)
    ok += 1; print("  ok  " + what)

with tempfile.TemporaryDirectory() as d:
    u = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); u.bind(("127.0.0.1", 0)); udp = u.getsockname()[1]; u.close()
    fake, fq = start([sys.executable, os.path.join(HERE, "fake_printer.py"), d, str(udp)])
    ports = fq.get(timeout=20)
    br, bq = start([sys.executable, os.path.join(HERE, "..", "printer", "bridge.py")])
    try:
        check(wait(bq, lambda m: m.get("ev") == "hello", "hello")["version"] == 2, "bridge says hello")
        # the printer is found by its own announcement; other devices' announcements are passed over
        send(br, op="find", seconds=2, ports=[udp], ask=False)
        f = wait(bq, lambda m: m.get("ev") == "found", "the printer's announcement")
        check(f["serial"] == "0309TEST0000001" and f["model"] == "A1" and f["name"] == "Bench A1" and f["mode"] == "lan", "find: hears the printer say who it is (%s, %s)" % (f["model"], f["name"]))
        check(f["host"] == "127.0.0.1", "find: the address is where the announcement came from, not the one written in it")
        check(wait(bq, lambda m: m.get("ev") == "find", "the end of the search")["n"] == 1, "find: one printer, and the search ends by itself")
        # wrong access code is refused, and the bridge says why without printing the code
        send(br, op="connect", host="127.0.0.1", serial="0309TEST0000001", code="00000000", mqtt_port=ports["mqtt"], ftp_port=ports["ftp"])
        e = wait(bq, lambda m: m.get("ev") == "error", "error for a wrong code")
        check("access code" in e["message"] and "00000000" not in json.dumps(e), "wrong access code is reported: " + e["message"])
        wait(bq, lambda m: m.get("ev") == "link" and m["up"] is False, "link down")
        # right code
        send(br, op="connect", host="127.0.0.1", serial="0309TEST0000001", code="12345678", mqtt_port=ports["mqtt"], ftp_port=ports["ftp"])
        wait(bq, lambda m: m.get("ev") == "link" and m["up"] is True, "link up")
        c = wait(fq, lambda m: m.get("ev") == "mqtt-connect" and m["ok"], "printer saw the sign-in")
        check(c["user"] == "bblp" and c["flags"] == 0xC2, "MQTT sign-in is user bblp with a password and a clean session")
        check(wait(fq, lambda m: m.get("ev") == "subscribe", "subscribe")["topic"] == "device/0309TEST0000001/report", "subscribes to the report topic")
        p = wait(fq, lambda m: m.get("ev") == "publish" and "pushing" in m["msg"], "pushall")
        check(p["topic"] == "device/0309TEST0000001/request" and p["msg"]["pushing"]["command"] == "pushall", "asks for the full status on the request topic")
        r = wait(bq, lambda m: m.get("ev") == "report", "status report")
        check(r["print"]["gcode_state"] == "IDLE" and r["print"]["nozzle_temper"] == 24.5, "status reaches the page side")
        # upload
        src = os.path.join(d, "src.bin"); blob = os.urandom(700_000)
        open(src, "wb").write(blob)
        send(br, op="upload", path=src, name="part one.gcode.3mf")
        wait(bq, lambda m: m.get("ev") == "uploaded", "uploaded", 30)
        s = wait(fq, lambda m: m.get("ev") == "stored", "stored")
        check(s["bytes"] == len(blob) and s["md5"] == hashlib.md5(blob).hexdigest(), "file arrives whole over FTP (%d bytes, MD5 matches)" % s["bytes"])
        check(s["tls"] is True and s["session_reused"] is True, "data link is encrypted and reuses the TLS session")
        # print
        send(br, op="print", name="part one.gcode.3mf", title="Part one", md5="ABC", levelling=True, timelapse=False, plate="textured_plate")
        wait(bq, lambda m: m.get("ev") == "sent" and m["what"] == "print", "sent print")
        j = wait(fq, lambda m: m.get("ev") == "publish" and m["msg"].get("print", {}).get("command") == "project_file", "project_file")["msg"]["print"]
        check(j["param"] == "Metadata/plate_1.gcode" and j["url"] == "ftp:///part one.gcode.3mf" and j["file"] == "part one.gcode.3mf", "print request names the plate and the uploaded file")
        check(j["bed_leveling"] is True and j["bed_levelling"] is True and j["use_ams"] is False and j["bed_type"] == "textured_plate" and j["timelapse"] is False and j["sequence_id"].isdigit(), "print options are passed on")
        wait(bq, lambda m: m.get("ev") == "report" and m["print"].get("gcode_state") == "PREPARE", "printer reports it is preparing")
        ok += 1; print("  ok  printer's answer to the print request reaches the page side")
        # pause, resume, stop, jog
        for cmd, state in (("pause", "PAUSE"), ("resume", "RUNNING"), ("stop", "FAILED")):
            send(br, op="cmd", command=cmd)
            wait(fq, lambda m: m.get("ev") == "publish" and m["msg"].get("print", {}).get("command") == cmd, cmd)
            wait(bq, lambda m: m.get("ev") == "report" and m["print"].get("gcode_state") == state, state)
        ok += 1; print("  ok  pause, resume and stop are sent and their states come back")
        send(br, op="gcode", line="G91\nG1 X10 F3000\nG90")
        g = wait(fq, lambda m: m.get("ev") == "publish" and m["msg"].get("print", {}).get("command") == "gcode_line", "gcode_line")["msg"]["print"]
        check(g["param"] == "G91\nG1 X10 F3000\nG90\n", "a jog is sent as G-code lines")
        send(br, op="cmd", command="format-sd-card")
        check("unknown" in wait(bq, lambda m: m.get("ev") == "error", "refusal")["message"], "an unknown command is refused")
        send(br, op="upload", path=src, name="../../etc/passwd")
        wait(bq, lambda m: m.get("ev") == "uploaded", "uploaded 2", 30)
        check(wait(fq, lambda m: m.get("ev") == "stored", "stored 2")["name"] == "passwd", "a path in the file name is reduced to the name")
        send(br, op="quit"); br.wait(timeout=5)
        check(br.returncode == 0, "bridge quits cleanly")
        err = br.stderr.read()
        check("12345678" not in err, "access code is not written to stderr")
    finally:
        for p in (br, fake):
            if p.poll() is None: p.kill()
print("%d checks passed" % ok)
