#!/bin/zsh
# release.sh [STATS]  makes the file for CodinGame from src/bin/bot.rs (no settings from outside)
sed "s/STATS = 0.0/STATS = ${1:-0}.0/; s/std::env::var(\"V\").ok()/None::<String>/" src/bin/bot.rs
