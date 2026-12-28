#!/usr/bin/env bash
# Paper 26.3 启动脚本（要求 Java 25+）
cd "$(dirname "$0")" || exit 1

JAVA_BIN="${JAVA_BIN:-/opt/java/jdk25/bin/java}"
if [ ! -x "$JAVA_BIN" ]; then
  echo "[!] 未找到 Java 25，请设置 JAVA_BIN 环境变量指向 java 可执行文件"
  exit 1
fi

exec "$JAVA_BIN" \
  -Xms2G -Xmx4G \
  -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 \
  -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC \
  -XX:+PerfDisableSharedMem \
  --add-modules=jdk.incubator.vector \
  -jar paper-26.3-249.jar --nogui
