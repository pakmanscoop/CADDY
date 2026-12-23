#!/usr/bin/env python3
"""Slicer A1 printer bridge: talks to a Bambu Lab printer on the local network.

The page cannot open network sockets itself, so its desktop app starts this helper and exchanges one JSON
object per line with it over stdin and stdout. Python 3.8+ standard library only.

The printer must be in LAN-only mode with Developer Mode on. It offers
  MQTT over TLS on port 8883 (user "bblp", password = the access code shown on the printer's screen)
  FTP over implicit TLS on port 990 (same user and password)
and signs its own certificate, so the certificate is not checked. Use it on a network you trust.

Lines in:
  {"op":"connect","host":"192.168.1.50","serial":"0309...","code":"12345678"}
  {"op":"upload","path":"/abs/file.gcode.3mf","name":"file.gcode.3mf"}
  {"op":"print","name":"file.gcode.3mf","title":"Part","md5":"...","levelling":true,"flow":false,"vibration":false,"timelapse":false,
   "plate":"textured_plate","ams":null}          ams: null = the spool holder, 0 to 3 = that AMS slot
  {"op":"cmd","command":"pause" | "resume" | "stop"}
  {"op":"gcode","line":"G28\\n"}
  {"op":"find"}                      listen for printers saying who they are ("seconds", "ports" and "ask" may be given)
  {"op":"pushall"}   {"op":"quit"}
Lines out:
  {"ev":"hello","version":2}
  {"ev":"found","host":"192.168.1.50","serial":"0309...","model":"A1","name":"...","mode":"lan" | "cloud"}
  {"ev":"find","n":1}                the search is over: n printers were heard
  {"ev":"link","up":true}            {"ev":"link","up":false,"why":"..."}
  {"ev":"report","print":{...}}      the printer's status, as it sends it (the A1 sends changes only)
  {"ev":"upload","k":0.42}           {"ev":"uploaded","name":"..."}
  {"ev":"sent","what":"print"}       {"ev":"error","op":"upload","message":"..."}
The access code is never written to stdout, stderr or disk.
"""
import ftplib
import json
import os
import re
import select
import socket
import ssl
import sys
import threading
import time

OUT = threading.Lock()


def say(**o):
    with OUT:
        sys.stdout.write(json.dumps(o, separators=(",", ":")) + "\n")
        sys.stdout.flush()


def tls():
    c = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    c.check_hostname = False
    c.verify_mode = ssl.CERT_NONE
    return c


# ---------------------------------------------------------------- MQTT 3.1.1, QoS 0, just enough

def varint(n):
    b = bytearray()
    while True:
        d, n = n & 127, n >> 7
        b.append(d | (128 if n else 0))
        if not n:
            return bytes(b)


def field(s):
    s = s if isinstance(s, bytes) else s.encode()
    return len(s).to_bytes(2, "big") + s


def packet(kind, body):
    return bytes([kind]) + varint(len(body)) + body


class Mqtt:
    def __init__(self, host, port, serial, code):
        self.host, self.port, self.serial, self.code = host, port, serial, code
        self.sock, self.lock, self.alive, self.seq = None, threading.Lock(), False, 0

    def connect(self):
        raw = socket.create_connection((self.host, self.port), timeout=10)
        s = tls().wrap_socket(raw, server_hostname=self.host)
        cid = "slicer-a1-" + os.urandom(4).hex()
        head = field("MQTT") + bytes([4, 0xC2]) + (60).to_bytes(2, "big")      # user + password + clean session, keep-alive 60 s
        s.sendall(packet(0x10, head + field(cid) + field("bblp") + field(self.code)))
        kind, body = self.read(s)
        if kind != 0x20 or len(body) < 2:
            raise OSError("the printer did not answer the sign-in")
        if body[1]:
            raise PermissionError({4: "wrong access code", 5: "not allowed: check the access code and that LAN-only and Developer Mode are on"}.get(body[1], "sign-in refused (%d)" % body[1]))
        s.sendall(packet(0x82, (1).to_bytes(2, "big") + field("device/%s/report" % self.serial) + b"\0"))
        s.settimeout(None)
        self.sock, self.alive = s, True
        threading.Thread(target=self.reader, daemon=True).start()
        threading.Thread(target=self.pinger, daemon=True).start()

    @staticmethod
    def read(s):
        def take(n):
            b = bytearray()
            while len(b) < n:
                c = s.recv(n - len(b))
                if not c:
                    raise ConnectionError("the printer closed the link")
                b += c
            return bytes(b)
        h = take(1)[0]
        n, shift = 0, 0
        while True:
            d = take(1)[0]
            n |= (d & 127) << shift
            shift += 7
            if not d & 128:
                break
            if shift > 28:
                raise ConnectionError("bad packet length")
        return h & 0xF0, take(n)

    def reader(self):
        s = self.sock
        try:
            while self.alive:
                kind, body = self.read(s)
                if kind != 0x30 or len(body) < 2:
                    continue
                n = int.from_bytes(body[:2], "big")
                try:
                    msg = json.loads(body[2 + n:].decode("utf-8", "replace"))
                except ValueError:
                    continue
                if isinstance(msg, dict) and isinstance(msg.get("print"), dict):
                    say(ev="report", **{"print": msg["print"]})
        except Exception as e:                                                   # noqa: BLE001
            if self.alive:
                self.alive = False
                say(ev="link", up=False, why=str(e))

    def pinger(self):
        while self.alive:
            time.sleep(25)
            try:
                with self.lock:
                    self.sock.sendall(b"\xC0\x00")
            except Exception:                                                    # noqa: BLE001
                return

    def publish(self, obj):
        if not self.alive:
            raise ConnectionError("not connected to the printer")
        topic = field("device/%s/request" % self.serial)
        with self.lock:
            self.sock.sendall(packet(0x30, topic + json.dumps(obj, separators=(",", ":")).encode()))

    def send(self, key, **body):
        self.seq += 1
        body["sequence_id"] = str(self.seq)
        self.publish({key: body})

    def close(self):
        self.alive = False
        try:
            self.sock.sendall(b"\xE0\x00")
            self.sock.close()
        except Exception:                                                        # noqa: BLE001
            pass


# ---------------------------------------------------------------- FTP over implicit TLS

class Ftps(ftplib.FTP_TLS):
    """The printer speaks TLS from the first byte (port 990) and wants the data link to reuse the session."""

    def __init__(self):
        super().__init__(context=tls())
        self._sock = None

    @property
    def sock(self):
        return self._sock

    @sock.setter
    def sock(self, value):
        if value is not None and not isinstance(value, ssl.SSLSocket):
            value = self.context.wrap_socket(value, server_hostname=self.host)
        self._sock = value

    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if self._prot_p:
            conn = self.context.wrap_socket(conn, server_hostname=self.host, session=self.sock.session)
        return conn, size


def finish(conn):
    """End the data link so that nothing sent is lost: say goodbye, wait a moment for the printer's own
    goodbye (some firmware never sends one), then read whatever is left before closing. Closing with unread
    bytes waiting would reset the link and can cut the file short."""
    conn.settimeout(3)
    try:
        conn.unwrap()
    except Exception:                                                            # noqa: BLE001
        pass
    try:
        conn.shutdown(socket.SHUT_WR)
        while conn.recv(4096):
            pass
    except Exception:                                                            # noqa: BLE001
        pass
    conn.close()


def upload(host, port, code, path, name, progress):
    size = os.path.getsize(path)
    f = Ftps()
    f.connect(host, port, timeout=20)
    try:
        f.login("bblp", code)
        f.prot_p()
        f.voidcmd("TYPE I")
        done, last = 0, 0.0
        with open(path, "rb") as src:
            conn = f.transfercmd("STOR " + name)
            try:
                while True:
                    block = src.read(65536)
                    if not block:
                        break
                    conn.sendall(block)
                    done += len(block)
                    now = time.time()
                    if now - last > 0.25:
                        last = now
                        progress(done / max(size, 1))
            finally:
                finish(conn)
        f.voidresp()
    finally:
        try:
            f.quit()
        except Exception:                                                        # noqa: BLE001
            f.close()


# ---------------------------------------------------------------- finding printers on the network

KIND = "urn:bambulab-com:device:3dprinter:1"
MODELS = {"N2S": "A1", "N1": "A1 mini", "C11": "P1P", "C12": "P1S", "C13": "X1E", "BL-P001": "X1 Carbon", "BL-P002": "X1",
          "3DPrinter-X1-Carbon": "X1 Carbon", "3DPrinter-X1": "X1", "O1D": "H2D"}
ASK = ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 3\r\nST: " + KIND + "\r\n\r\n").encode()


def plain(text, most=48):
    """Text from the network, made safe to show: printable characters only, and not too many."""
    return "".join(c for c in str(text) if c.isprintable())[:most].strip()


def notice(data, sender):
    """One announcement -> {"host", "serial", "model", "name", "mode"}, or None if it is not a Bambu printer's.
    A printer says who it is every few seconds in an SSDP-style NOTIFY sent to UDP ports 2021 and 1990, and
    answers an M-SEARCH in the same words. The address is taken from where the packet came from, not from
    what the packet says, so an announcement cannot point the page at another machine."""
    lines = data[:2048].decode("utf-8", "replace").replace("\r", "").split("\n")
    if not (lines[0].startswith("NOTIFY ") or lines[0].startswith("HTTP/1.1 200")):
        return None
    head = {}
    for line in lines[1:]:
        key, colon, value = line.partition(":")
        if colon:
            head[key.strip().lower()] = value.strip()
    if KIND not in (head.get("nt"), head.get("st")):
        return None
    serial = head.get("usn", "")
    if not re.fullmatch(r"[0-9A-Za-z]{8,32}", serial):
        return None
    code = plain(head.get("devmodel.bambu.com", ""), 24)
    mode = head.get("devconnect.bambu.com", "").lower()
    return {"host": sender, "serial": serial, "model": MODELS.get(code, code), "name": plain(head.get("devname.bambu.com", "")),
            "mode": mode if mode in ("lan", "cloud") else ""}


def find(seconds, ports, ask, found):
    """Listen on the UDP ports for `seconds`, asking once as well when `ask` is set. Calls found() for each
    printer heard, once, and returns how many there were. Ports already open in Bambu Studio are shared."""
    socks = []
    for port in ports:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            if hasattr(socket, "SO_REUSEPORT"):
                try:
                    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEPORT, 1)
                except OSError:
                    pass
            s.bind(("", port))
            try:
                s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, socket.inet_aton("239.255.255.250") + socket.inet_aton("0.0.0.0"))
            except OSError:
                pass
            socks.append(s)
        except OSError:
            s.close()
    if ask:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.bind(("", 0))
            s.sendto(ASK, ("239.255.255.250", 1990))
            socks.append(s)
        except OSError:
            s.close()
    if not socks:
        raise OSError("could not listen for printers on this computer")
    seen, end = set(), time.time() + seconds
    try:
        while True:
            left = end - time.time()
            if left <= 0:
                break
            ready, _, _ = select.select(socks, [], [], min(left, 0.5))
            for s in ready:
                try:
                    data, sender = s.recvfrom(4096)
                except OSError:
                    continue
                p = notice(data, sender[0])
                if p and p["serial"] not in seen:
                    seen.add(p["serial"])
                    found(p)
    finally:
        for s in socks:
            s.close()
    return len(seen)


# ---------------------------------------------------------------- commands

def clean_name(name):
    name = os.path.basename(str(name)).replace("\\", "_")
    if not name or name.startswith(".") or any(ord(c) < 32 for c in name):
        raise ValueError("bad file name")
    return name


def main():
    st = {"m": None, "host": None, "code": None, "ports": (8883, 990)}
    say(ev="hello", version=2)

    def need():
        if not st["m"] or not st["m"].alive:
            raise ConnectionError("not connected to the printer")
        return st["m"]

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        op = "?"
        try:
            c = json.loads(line)
            op = c.get("op", "?")
            if op == "connect":
                if st["m"]:
                    st["m"].close()
                host, serial, code = str(c["host"]).strip(), str(c["serial"]).strip(), str(c["code"]).strip()
                if not host or not serial or not code:
                    raise ValueError("printer address, serial number and access code are all needed")
                st["ports"] = (int(c.get("mqtt_port", 8883)), int(c.get("ftp_port", 990)))
                m = Mqtt(host, st["ports"][0], serial, code)
                m.connect()
                st.update(m=m, host=host, code=code)
                say(ev="link", up=True)
                m.send("pushing", command="pushall", version=1, push_target=1)
            elif op == "find":
                secs = min(30.0, max(0.2, float(c.get("seconds", 7))))
                ports = [int(p) for p in c.get("ports", (2021, 1990))][:4]

                def search(secs=secs, ports=ports, ask=bool(c.get("ask", True))):
                    try:
                        say(ev="find", n=find(secs, ports, ask, lambda p: say(ev="found", **p)))
                    except Exception as e:                                       # noqa: BLE001
                        say(ev="error", op="find", message=str(e) or e.__class__.__name__)
                threading.Thread(target=search, daemon=True).start()
            elif op == "pushall":
                need().send("pushing", command="pushall", version=1, push_target=1)
            elif op == "upload":
                need()
                name = clean_name(c["name"])
                upload(st["host"], st["ports"][1], st["code"], c["path"], name, lambda k: say(ev="upload", k=round(k, 3)))
                say(ev="uploaded", name=name)
            elif op == "print":
                name = clean_name(c["name"])
                lev = bool(c.get("levelling", True))
                ams = c.get("ams")
                need().send("print", command="project_file", param="Metadata/plate_1.gcode", url=c.get("url") or "ftp:///" + name,
                            file=name, md5=str(c.get("md5", "")), subtask_name=str(c.get("title") or name), project_id="0", profile_id="0", task_id="0", subtask_id="0",
                            bed_type=str(c.get("plate", "auto")), bed_leveling=lev, bed_levelling=lev, flow_cali=bool(c.get("flow", False)),
                            vibration_cali=bool(c.get("vibration", False)), layer_inspect=False, timelapse=bool(c.get("timelapse", False)),
                            use_ams=ams is not None, ams_mapping=[int(ams) if ams is not None else 0])
                say(ev="sent", what="print")
            elif op == "cmd":
                if c.get("command") not in ("pause", "resume", "stop"):
                    raise ValueError("unknown command")
                need().send("print", command=c["command"], param="")
                say(ev="sent", what=c["command"])
            elif op == "gcode":
                text = str(c["line"])
                if len(text) > 2000:
                    raise ValueError("too long")
                need().send("print", command="gcode_line", param=text if text.endswith("\n") else text + "\n")
                say(ev="sent", what="gcode")
            elif op == "quit":
                break
            else:
                raise ValueError("unknown request")
        except Exception as e:                                                   # noqa: BLE001
            say(ev="error", op=op, message=str(e) or e.__class__.__name__)
            if op == "connect":
                say(ev="link", up=False, why=str(e) or e.__class__.__name__)
    if st["m"]:
        st["m"].close()


if __name__ == "__main__":
    main()
