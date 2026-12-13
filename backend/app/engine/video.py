"""LLM-guided programmatic video generation (local, CPU).

Storyboard (JSON, template- or Gemini-authored) -> strict validation -> deterministic SVG scene templates rendered to frames
(Chromium via Playwright) -> local narration (Windows SAPI when available, else silent) -> FFmpeg -> MP4 + SRT.
Manim is NOT used in this build (not installed): the renderer uses preprogrammed SVG templates instead; see docs.
No model-written code is ever executed.
"""
from __future__ import annotations

import html
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from pydantic import BaseModel, Field, model_validator


class Scene(BaseModel):
    component: str = Field(pattern="^(title|object_groups|sequence)$")
    narration: str = Field(min_length=1, max_length=240)
    text: str = Field(default="", max_length=120)
    groups: list[int] = Field(default_factory=list, max_length=3)
    steps: list[str] = Field(default_factory=list, max_length=4)
    source_ref: str = "BOOK_DEMO_001"

    @model_validator(mode="after")
    def _chk(self):
        if self.component == "object_groups" and (not self.groups or any(g < 1 or g > 20 for g in self.groups)):
            raise ValueError("object_groups needs 1..3 groups of 1..20 objects")
        return self


class Storyboard(BaseModel):
    title: str
    language: str = "fr"
    animations_used: bool = False
    scenes: list[Scene] = Field(min_length=1, max_length=8)
    provenance: str = "deterministic_template"


def addition_storyboard(a: int, b: int) -> Storyboard:
    """Lesson example (use numbers different from the child's homework to avoid giving away its answer)."""
    return Storyboard(title=f"Additionner : {a} + {b}", scenes=[
        Scene(component="title", text="Additionner, c'est réunir", narration="Additionner, c'est réunir deux quantités."),
        Scene(component="object_groups", groups=[a], text=f"{a} pommes", narration=f"Voici {a} pommes."),
        Scene(component="object_groups", groups=[a, b], text=f"{a} pommes et {b} pommes", narration=f"On ajoute {b} pommes."),
        Scene(component="sequence", steps=[f"Je prends {a}.", f"J'ajoute {b}.", "Je compte tout."], narration="Je compte tout pour trouver le total."),
    ])


def validate_storyboard(sb: Storyboard, *, animations_allowed: bool) -> list[str]:
    errs = []
    if sb.animations_used and not animations_allowed:
        errs.append("animations non autorisées par le profil")
    for i, sc in enumerate(sb.scenes):
        if re.search(r"<|import |exec\(|eval\(", sc.narration + sc.text):
            errs.append(f"scène {i}: contenu non autorisé")
    return errs


def _svg(sc: Scene) -> str:
    cols = ["#7565BD", "#66B79B", "#91B9E6"]
    body = ""
    if sc.component == "object_groups":
        x = 80
        for gi, n in enumerate(sc.groups):
            for i in range(n):
                body += f'<circle cx="{x + (i % 5) * 70}" cy="{200 + (i // 5) * 70}" r="28" fill="{cols[gi]}"/>'
            body += f'<text x="{x + 120}" y="{200 + ((n - 1) // 5 + 1) * 70 + 20}" font-size="40" text-anchor="middle">{n}</text>'
            x += 420
    if sc.component == "sequence":
        for i, s in enumerate(sc.steps):
            body += f'<rect x="120" y="{140 + i * 110}" width="1040" height="90" rx="20" fill="#EDE9FA"/><text x="160" y="{200 + i * 110}" font-size="44">{i + 1}. {html.escape(s)}</text>'
    title = html.escape(sc.text)
    return (f'<html><body style="margin:0;background:#FAF7F0;font-family:Arial,sans-serif;color:#25234D"><svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg">'
            f'<text x="640" y="90" font-size="56" font-weight="700" text-anchor="middle">{title}</text>{body}</svg></body></html>')


def _srt_time(s: float) -> str:
    h, rem = divmod(s, 3600); m, sec = divmod(rem, 60)
    return f"{int(h):02d}:{int(m):02d}:{int(sec):02d},{int((sec % 1) * 1000):03d}"


def _tts(text: str, out: Path) -> bool:
    """Local TTS via Windows SAPI (System.Speech). Returns False when unavailable (caller falls back to silence)."""
    if not shutil.which("powershell"):
        return False
    script = ("Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer;"
              "try { $s.SelectVoiceByHints('NotSet','NotSet',0,[Globalization.CultureInfo]'fr-FR') } catch {};"
              f"$s.SetOutputToWaveFile('{out}'); $s.Speak([Console]::In.ReadToEnd()); $s.Dispose()")
    try:
        subprocess.run(["powershell", "-NoProfile", "-Command", script], input=text.encode("utf-8"), check=True, timeout=60, capture_output=True)
        return out.exists() and out.stat().st_size > 1000
    except Exception:  # noqa: BLE001
        return False


def _duration(path: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return float(r.stdout.strip())


def render(sb: Storyboard, out_dir: Path, *, animations_allowed: bool = True) -> dict:
    errs = validate_storyboard(sb, animations_allowed=animations_allowed)
    if errs:
        raise ValueError("storyboard invalide: " + "; ".join(errs))
    if not shutil.which("ffmpeg"):
        raise RuntimeError("FFmpeg introuvable : installez-le (winget install Gyan.FFmpeg) puis relancez.")
    from playwright.sync_api import sync_playwright
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp())
    segs, srt, t, narrated = [], [], 0.0, True
    with sync_playwright() as p:
        br = p.chromium.launch()
        pg = br.new_page(viewport={"width": 1280, "height": 720})
        for i, sc in enumerate(sb.scenes):
            png = tmp / f"s{i}.png"
            pg.set_content(_svg(sc)); pg.screenshot(path=str(png))
            wav = tmp / f"s{i}.wav"
            ok = _tts(sc.narration, wav)
            narrated &= ok
            if not ok:
                subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=22050:cl=mono", "-t", str(max(3.0, len(sc.narration) / 12)), str(wav)], check=True, capture_output=True)
            seg = tmp / f"s{i}.mp4"
            subprocess.run(["ffmpeg", "-y", "-loop", "1", "-i", str(png), "-i", str(wav), "-c:v", "libx264", "-tune", "stillimage", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-shortest", "-vf", "scale=1280:720", str(seg)], check=True, capture_output=True)
            d = _duration(seg)
            srt.append(f"{i + 1}\n{_srt_time(t)} --> {_srt_time(t + d)}\n{sc.narration}\n")
            t += d; segs.append(seg)
        br.close()
    lst = tmp / "list.txt"
    lst.write_text("\n".join(f"file '{s.as_posix()}'" for s in segs), encoding="utf-8")
    mp4, srt_path = out_dir / "lesson.mp4", out_dir / "lesson.srt"
    srt_path.write_text("\n".join(srt), encoding="utf-8")
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(mp4)], check=True, capture_output=True)
    return {"mp4": str(mp4), "srt": str(srt_path), "duration_s": round(t, 2), "scenes": len(sb.scenes),
            "narration": "local TTS (Windows SAPI)" if narrated else "silent (no local TTS available) — subtitles only",
            "renderer": "svg-templates + chromium + ffmpeg (Manim not used)", "storyboard_provenance": sb.provenance}
