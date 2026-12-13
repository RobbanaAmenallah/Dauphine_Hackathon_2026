"""Render the demo lesson video locally:  python scripts/render_demo_video.py"""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from pathlib import Path
from app.engine.video import addition_storyboard, render

out = Path(__file__).resolve().parents[2] / "docs" / "demo-video"
print(json.dumps(render(addition_storyboard(3, 4), out), indent=2, ensure_ascii=False))
