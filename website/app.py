#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
AuroraCraft 服务器简介站 —— 带「唤醒沙箱」能力的在线服务。

机制：
  1. 本服务由发布平台配置为自启动。沙箱休眠后，只要有人访问本页（或点击唤醒按钮），
     请求就会打到沙箱，触发平台恢复沙箱并把本服务重新拉起。
  2. 本服务启动时在后台自动执行一次 wake.sh：缺 MC 服务端就拉起 Paper，缺隧道就拉起
     natnps 国内节点隧道（固定地址 ecade08d38.zj2.natnps.cn:43307）。
  3. 前端调用 /api/wake 触发后台唤醒，再轮询 /api/status 显示实时进度与日志。

纯 Python 标准库实现，无第三方依赖。
"""
import json
import os
import socket
import subprocess
import sys
import threading
import time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
SERVER_DIR = os.path.dirname(ROOT)
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", "3000"))
WAKE_SCRIPT = os.path.join(SERVER_DIR, "wake.sh")
# 公网地址由 natnps 固定隧道写入该文件（ecade08d38.zj2.natnps.cn:43307）；网页实时读取。
ADDR_FILE = os.path.join(SERVER_DIR, "logs", "tunnel-address.txt")
IP_FILE = os.path.join(SERVER_DIR, "logs", "tunnel-ip.txt")
FALLBACK_ADDRESS = "获取中…"
MC_PORT = 25565

_lock = threading.Lock()
_wake = {"running": False, "steps": [], "startedAt": None, "finishedAt": None}


def port_open(port, host="127.0.0.1", timeout=0.7):
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def process_alive(needle):
    """遍历 /proc 判断某进程是否存活，避免依赖 pgrep 的匹配误差。"""
    for pid in os.listdir("/proc"):
        if not pid.isdigit():
            continue
        try:
            with open("/proc/%s/cmdline" % pid, "rb") as f:
                cmd = f.read().replace(b"\0", b" ").decode("utf-8", "ignore")
            if needle in cmd:
                return True
        except OSError:
            continue
    return False


def mc_alive():
    return port_open(MC_PORT) or process_alive("paper-26.3-249.jar")


def tunnel_alive():
    # natnps 客户端进程（-server=zj2.natnps.cn:8024）存活且有地址文件，才视为隧道就绪。
    natnps_up = process_alive("-server=zj2.natnps.cn:8024") or process_alive("natnps-daemon.sh")
    return natnps_up and os.path.isfile(ADDR_FILE) and os.path.getsize(ADDR_FILE) > 0


def current_address():
    """读取隧道守护进程写入的实时公网地址。"""
    try:
        with open(ADDR_FILE, "r", encoding="utf-8") as f:
            addr = f.read().strip()
        if addr and ":" in addr and not addr.startswith("tcp://"):
            return addr
    except OSError:
        pass
    return FALLBACK_ADDRESS


def current_ip():
    """读取 IP 直连地址（国内运营商 DNS 解析不了 pinggy 域名时用）。"""
    try:
        with open(IP_FILE, "r", encoding="utf-8") as f:
            ipaddr = f.read().strip()
        if ipaddr and ":" in ipaddr:
            return ipaddr
    except OSError:
        pass
    # 兜底：现场解析一次域名
    addr = current_address()
    if addr and ":" in addr:
        host, _, port = addr.partition(":")
        try:
            return "%s:%s" % (socket.gethostbyname(host), port)
        except OSError:
            pass
    return ""


def status():
    mc, tunnel = mc_alive(), tunnel_alive()
    with _lock:
        waking = _wake["running"]
        steps = list(_wake["steps"][-14:])
        started = _wake["startedAt"]
    if waking:
        state, label = "waking", "正在唤醒沙箱 · 拉起服务中…"
    elif mc and tunnel:
        state, label = "online", "在线 · 公网可访问"
    elif mc or tunnel:
        state, label = "partial", "正在恢复 · 部分服务就绪"
    else:
        state, label = "offline", "沙箱休眠中 · 点击唤醒"
    return {
        "ok": True,
        "state": state,
        "label": label,
        "sandbox": True,          # 本服务能响应，说明沙箱已被唤醒
        "mcServer": mc,
        "tunnel": tunnel,
        "waking": waking,
        "steps": steps,
        "startedAt": started,
        "address": current_address(),
        "ipAddress": current_ip(),
        "checkedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
    }


def do_wake(reason="manual"):
    """在后台线程执行幂等唤醒脚本，逐行收集日志供前端轮询。"""
    with _lock:
        if _wake["running"]:
            return False
        _wake["running"] = True
        _wake["steps"] = ["[%s] 收到唤醒请求（%s）" % (time.strftime("%H:%M:%S"), reason)]
        _wake["startedAt"] = time.strftime("%H:%M:%S")
        _wake["finishedAt"] = None

    def append(line):
        with _lock:
            _wake["steps"].append(line)

    def worker():
        try:
            p = subprocess.Popen(
                ["bash", WAKE_SCRIPT],
                cwd=SERVER_DIR,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            for line in p.stdout:
                line = line.strip()
                if line:
                    append(line)
            p.wait(timeout=10)
        except Exception as e:
            append("[wake] 异常：%s: %s" % (type(e).__name__, e))
        finally:
            with _lock:
                _wake["running"] = False
                _wake["finishedAt"] = time.strftime("%H:%M:%S")
                _wake["steps"].append("[%s] 唤醒流程结束" % time.strftime("%H:%M:%S"))

    threading.Thread(target=worker, daemon=True).start()
    return True


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/status":
            return self._json(status())
        if path == "/api/wake":
            started = do_wake("页面请求")
            return self._json({"ok": True, "started": started, "status": status()})
        if path == "/api/health":
            return self._json({"ok": True, "pong": True})
        return super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/wake":
            started = do_wake("网页按钮")
            return self._json({"ok": True, "started": started, "status": status()})
        return self._json({"ok": False, "error": "not found"}, 404)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def log_message(self, fmt, *args):
        # 静默常规访问日志，避免刷屏；仅保留 4xx/5xx
        try:
            code = str(args[1]) if len(args) > 1 else ""
            if code.startswith(("4", "5")):
                sys.stderr.write("[http] " + (fmt % args) + "\n")
        except Exception:
            pass


def auto_wake_on_boot():
    """服务被平台拉起（= 沙箱恢复）后，自动补齐 MC 服务端与隧道。"""
    time.sleep(1.5)
    try:
        if not (mc_alive() and tunnel_alive()):
            do_wake("服务自启动")
    except Exception as e:
        sys.stderr.write("[auto-wake] %s: %s\n" % (type(e).__name__, e))


if __name__ == "__main__":
    threading.Thread(target=auto_wake_on_boot, daemon=True).start()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    sys.stderr.write("[auroracraft] serving %s on 0.0.0.0:%d\n" % (ROOT, PORT))
    server.serve_forever()
