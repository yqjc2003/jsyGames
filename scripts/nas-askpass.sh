#!/bin/sh
case "$1" in
  *"password:"*) printf '%s\n' "$JSYGAMES_ASKPASS" ;;
  *) exit 1 ;;
esac
