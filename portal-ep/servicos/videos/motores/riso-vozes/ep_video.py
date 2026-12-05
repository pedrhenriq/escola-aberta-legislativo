#!/usr/bin/env python3
"""Atalho: roda ../_comum/ep_video.py com este motor (o código é um só para todos os motores)."""
import os, runpy, sys
from pathlib import Path
os.environ.setdefault("MOTOR", str(Path(__file__).resolve().parent))
sys.argv[0] = str(Path(__file__).resolve().parent.parent / "_comum" / "ep_video.py")
runpy.run_path(sys.argv[0], run_name="__main__")
