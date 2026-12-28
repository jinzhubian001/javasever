#!/usr/bin/env bash
# natnps 隧道守护进程 —— 保活 npc 客户端，断线自动重连。
# 相比旧 pinggy：国内腾讯云节点（低延迟、国内玩家不跨境）、固定端口 43307、地址不再随机漂移。
# 由 wake.sh 在沙箱唤醒/服务自启动时拉起；npc 进程消失即刻重启。
cd "$(dirname "$0")" || exit 1
mkdir -p logs

NPC_DIR="natnps/linux_amd64_client"
NPC_BIN="$NPC_DIR/npc"
SERVER="zj2.natnps.cn:8024"
VKEY="ecade08d38"

log() { echo "[$(date '+%F %T')] $*" >> logs/natnps-daemon.log; }

# 判断 npc 是否已连接（按 /proc 精确匹配 server+vkey，避免 pgrep 误伤自身）
npc_connected() {
  for d in /proc/[0-9]*; do
    [ -r "$d/cmdline" ] || continue
    c=$(tr '\0' ' ' < "$d/cmdline" 2>/dev/null) || continue
    case "$c" in
      *"-server=$SERVER"*"$VKEY"*) return 0 ;;
    esac
  done
  return 1
}

log "natnps 守护启动 server=$SERVER vkey=$VKEY"

while true; do
  if ! npc_connected; then
    log "未检测到 npc 连接，正在拉起..."
    "$NPC_BIN" -server="$SERVER" -vkey="$VKEY" >> logs/natnps-client.log 2>&1 &
    sleep 3
    if npc_connected; then
      log "npc 已连接，公网地址 ecade08d38.zj2.natnps.cn:43307"
    fi
  fi
  sleep 20
done
