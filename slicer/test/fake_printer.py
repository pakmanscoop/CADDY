#!/usr/bin/env python3
"""A stand-in for the printer, for tests: MQTT over TLS and FTP over implicit TLS on local ports, with a
throwaway certificate. It checks the sign-in, keeps what it is sent, and answers like a printer would.

  python3 fake_printer.py <dir> [udp port]     prints {"mqtt":port,"ftp":port} and then one JSON line per event

With a UDP port it also says who it is, as a printer does on the network, to that port on this machine.
"""
import json, os, socket, ssl, subprocess, sys, threading, hashlib, time

SERIAL, CODE = "0309TEST0000001", "12345678"
out_lock = threading.Lock()
def say(**o):
    with out_lock:
        sys.stdout.write(json.dumps(o) + "\n"); sys.stdout.flush()

def context(d):
    key, crt = os.path.join(d, "k.pem"), os.path.join(d, "c.pem")
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt, "-days", "1", "-subj", "/CN=fake-printer"],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(crt, key); return c

def take(s, n):
    b = bytearray()
    while len(b) < n:
        c = s.recv(n - len(b))
        if not c: raise ConnectionError
        b += c
    return bytes(b)

def read_packet(s):
    h = take(s, 1)[0]; n = shift = 0
    while True:
        d = take(s, 1)[0]; n |= (d & 127) << shift; shift += 7
        if not d & 128: break
    return h, take(s, n)

def varint(n):
    b = bytearray()
    while True:
        d, n = n & 127, n >> 7; b.append(d | (128 if n else 0))
        if not n: return bytes(b)

def strs(body, i):
    n = int.from_bytes(body[i:i + 2], "big"); return body[i + 2:i + 2 + n], i + 2 + n

def mqtt_client(s):
    def publish(obj):
        t = ("device/%s/report" % SERIAL).encode(); p = len(t).to_bytes(2, "big") + t + json.dumps(obj).encode()
        s.sendall(b"\x30" + varint(len(p)) + p)
    try:
        h, body = read_packet(s)
        proto, i = strs(body, 0); level, flags = body[i], body[i + 1]; i += 4
        cid, i = strs(body, i); user, i = strs(body, i); pw, i = strs(body, i)
        ok = proto == b"MQTT" and level == 4 and user == b"bblp" and pw == CODE.encode()
        say(ev="mqtt-connect", ok=ok, user=user.decode(), flags=flags)
        s.sendall(b"\x20\x02\x00" + (b"\x00" if ok else b"\x04"))
        if not ok: return
        while True:
            h, body = read_packet(s); kind = h & 0xF0
            if kind == 0x80:
                pid = body[:2]; topic, _ = strs(body, 2); say(ev="subscribe", topic=topic.decode()); s.sendall(b"\x90\x03" + pid + b"\x00")
            elif kind == 0xC0: s.sendall(b"\xD0\x00"); say(ev="ping")
            elif kind == 0x30:
                topic, i = strs(body, 0); msg = json.loads(body[i:]); say(ev="publish", topic=topic.decode(), msg=msg)
                if "pushing" in msg:
                    publish({"print": {"command": "push_status", "gcode_state": "IDLE", "nozzle_temper": 24.5, "bed_temper": 23.0, "mc_percent": 0, "layer_num": 0, "total_layer_num": 0, "wifi_signal": "-41dBm"}})
                elif msg.get("print", {}).get("command") == "project_file":
                    publish({"print": {"command": "project_file", "result": "success", "sequence_id": msg["print"]["sequence_id"]}})
                    publish({"print": {"gcode_state": "PREPARE", "subtask_name": msg["print"]["subtask_name"], "mc_percent": 0}})
                elif msg.get("print", {}).get("command") in ("pause", "resume", "stop"):
                    publish({"print": {"gcode_state": {"pause": "PAUSE", "resume": "RUNNING", "stop": "FAILED"}[msg["print"]["command"]]}})
            elif kind == 0xE0: return
    except (ConnectionError, OSError): pass
    finally: s.close()

def ftp_client(s, ctx, d):
    def tell(t): s.sendall((t + "\r\n").encode())
    f = s.makefile("rb"); tell("220 fake printer"); authed = False; pasv = None; prot = False
    try:
        while True:
            line = f.readline()
            if not line: return
            cmd, _, arg = line.decode().strip().partition(" "); cmd = cmd.upper()
            if cmd == "USER": tell("331 password please" if arg == "bblp" else "530 no")
            elif cmd == "PASS": authed = arg == CODE; say(ev="ftp-login", ok=authed); tell("230 in" if authed else "530 wrong")
            elif not authed: tell("530 sign in first")
            elif cmd == "PBSZ": tell("200 ok")
            elif cmd == "PROT": prot = arg == "P"; tell("200 ok")
            elif cmd == "TYPE": tell("200 ok")
            elif cmd in ("PASV", "EPSV"):
                pasv = socket.socket(); pasv.bind(("127.0.0.1", 0)); pasv.listen(1); p = pasv.getsockname()[1]
                tell("227 Entering Passive Mode (127,0,0,1,%d,%d)" % (p >> 8, p & 255) if cmd == "PASV" else "229 Entering Extended Passive Mode (|||%d|)" % p)
            elif cmd == "STOR":
                tell("150 go"); conn, _ = pasv.accept(); pasv.close()
                reused = None
                if prot:
                    conn = ctx.wrap_socket(conn, server_side=True); reused = conn.session_reused
                h = hashlib.md5(); n = 0
                with open(os.path.join(d, os.path.basename(arg)), "wb") as o:
                    while True:
                        try: b = conn.recv(65536)
                        except (ssl.SSLError, OSError): break
                        if not b: break
                        o.write(b); h.update(b); n += len(b)
                conn.close(); say(ev="stored", name=arg, bytes=n, md5=h.hexdigest(), tls=prot, session_reused=reused); tell("226 done")
            elif cmd == "QUIT": tell("221 bye"); return
            else: tell("502 not here")
    except (ConnectionError, OSError): pass
    finally: s.close()

def serve(sock, ctx, handler, *extra):
    while True:
        raw, _ = sock.accept()
        try: s = ctx.wrap_socket(raw, server_side=True)
        except (ssl.SSLError, OSError): raw.close(); continue
        threading.Thread(target=handler, args=(s,) + extra, daemon=True).start()

NOTICE = ("NOTIFY * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nServer: UPnP/1.0\r\nLocation: 10.9.8.7\r\nNT: urn:bambulab-com:device:3dprinter:1\r\n"
          "USN: " + SERIAL + "\r\nCache-Control: max-age=1800\r\nDevModel.bambu.com: N2S\r\nDevName.bambu.com: Bench A1\r\nDevSignal.bambu.com: -41\r\n"
          "DevConnect.bambu.com: lan\r\nDevBind.bambu.com: free\r\nDevseclink.bambu.com: secure\r\n\r\n").encode()
def announce(port):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    while True:
        try: s.sendto(b"NOTIFY * HTTP/1.1\r\nNT: upnp:rootdevice\r\nUSN: 0000000000000000\r\n\r\n", ("127.0.0.1", port)); s.sendto(NOTICE, ("127.0.0.1", port))
        except OSError: pass
        time.sleep(0.3)

def main():
    d = sys.argv[1]; ctx = context(d)
    if len(sys.argv) > 2: threading.Thread(target=announce, args=(int(sys.argv[2]),), daemon=True).start()
    a = socket.socket(); a.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); a.bind(("127.0.0.1", 0)); a.listen(4)
    b = socket.socket(); b.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); b.bind(("127.0.0.1", 0)); b.listen(4)
    say(mqtt=a.getsockname()[1], ftp=b.getsockname()[1])
    threading.Thread(target=serve, args=(a, ctx, mqtt_client), daemon=True).start()
    threading.Thread(target=serve, args=(b, ctx, ftp_client, ctx, d), daemon=True).start()
    sys.stdin.read()

if __name__ == "__main__":
    main()
