#!/usr/bin/env bash
# 幂等唤醒脚本：缺 MC 服务端就拉起 Paper，缺公网隧道就拉起 natnps 守护进程。
# 被 website/app.py 的 /api/wake 与服务自启动时调用；也可在沙箱里手动执行。
#
# 公网隧道演进：bore（控制口被封）→ pinggy（境外节点、地址随机、国内超时）
# → natnps 国内腾讯云节点 zj2，固定地址 ecade08d38.zj2.natnps.cn:43307，国内直连低延迟。
cd "$(dirname "$0")" || exit 1
mkdir -p logs

JAVA_BIN="${JAVA_BIN:-/opt/java/jdk25/bin/java}"
PY_BIN="${PY_BIN:-python3}"
ADDR_FILE="logs/tunnel-address.txt"

mc_listening() { (echo > /dev/tcp/127.0.0.1/25565) >/dev/null 2>&1; }
paper_running() { pgrep -f "paper-26.3-249.jar" >/dev/null 2>&1; }
tunnel_running() {
  for d in /proc/[0-9]*; do
    [ -r "$d/cmdline" ] || continue
    c=$(tr '\0' ' ' < "$d/cmdline" 2>/dev/null) || continue
    case "$c" in *"-server=zj2.natnps.cn:8024"*"ecade08d38"*) return 0 ;; esac
  done
  return 1
}
tunnel_ready() { [ -s "$ADDR_FILE" ]; }

echo "[wake] 开始检查 $(date '+%H:%M:%S')"

# --- 1) MC 服务端 ---
if mc_listening; then
  echo "[wake] MC 服务端已在监听 25565，跳过"
else
  if paper_running; then
    echo "[wake] Paper 进程存在但端口尚未就绪，等待启动完成"
  else
    if [ ! -x "$JAVA_BIN" ]; then
      echo "[wake] 错误：未找到 Java 25 ($JAVA_BIN)"
    else
      echo "[wake] 启动 Paper 26.3 服务端..."
      nohup ./start.sh > logs/live-server.log 2>&1 &
      echo "[wake] 已提交启动，等待端口就绪"
    fi
  fi
fi

# --- 2) 公网隧道（natnps 国内节点，固定地址，自动重连）---
if tunnel_running; then
  echo "[wake] natnps 客户端已连接，公网地址 $(cat "$ADDR_FILE")"
else
  echo "[wake] 建立 natnps 隧道（zj2 国内节点）..."
  nohup bash natnps-daemon.sh > logs/natnps-daemon-nohup.log 2>&1 &
  echo "[wake] 守护进程已提交"
fi

# --- 3) 等待就绪（最多 150 秒）---
ready=0
for i in $(seq 1 75); do
  if mc_listening && tunnel_ready; then ready=1; break; fi
  sleep 2
done

if [ "$ready" = "1" ]; then
  echo "[wake] ✅ 服务端与隧道均已就绪，公网地址 $(cat "$ADDR_FILE")"
else
  echo "[wake] ⚠️ 等待超时：MC=$([ "$(mc_listening; echo $?)" = 0 ] && echo 就绪 || echo 未就绪) 隧道=$([ "$(tunnel_ready; echo $?)" = 0 ] && echo 就绪 || echo 未就绪)"
fi

# --- 4) 输出最终状态 ---
printf "[wake] 状态 MC=%s 隧道=%s 地址=%s\n" \
  "$(mc_listening && echo OK || echo DOWN)" \
  "$(tunnel_ready && echo OK || echo DOWN)" \
  "$(cat "$ADDR_FILE" 2>/dev/null || echo 未分配)"
exit 0
