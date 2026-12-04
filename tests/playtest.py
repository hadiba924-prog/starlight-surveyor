"""Playtest + screenshot driver for STARLIGHT SURVEYOR (webapp-testing skill:
reconnaissance-then-action with Playwright, headless Chromium).

Serves game/ on localhost, then:
  1. loads each ?shot= mode and captures the real render as a screenshot
  2. plays the game live: launch, thrust, scan, click-to-navigate
  3. records console errors and any network request (must be zero: the
     game is fully offline; the only request is the page itself)
Usage: python3 playtest.py --game-dir <dir> --out <screenshots dir>
"""
import argparse
import json
import os
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

SHOTS = [
    ("cover", "1-cover.jpg"),
    ("title", "2-title.jpg"),
    ("scan", "3-scan.jpg"),
    ("atlas", "4-atlas.jpg"),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--game-dir", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--port", type=int, default=8901)
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    server = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(args.port), "--bind", "127.0.0.1"],
        cwd=args.game_dir,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(1.0)
    result = {"console_errors": [], "requests": [], "shots": {}, "play": {}}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("console", lambda m: result["console_errors"].append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: result["console_errors"].append(str(e)))
            page.on("request", lambda r: result["requests"].append(r.url))

            # 1. Screenshot modes (real renders of the game's own code).
            for shot, name in SHOTS:
                page.goto(f"http://127.0.0.1:{args.port}/index.html?shot={shot}&seed=1")
                page.wait_for_timeout(1200)
                path = os.path.join(args.out, name)
                page.screenshot(path=path)
                result["shots"][name] = {"bytes": os.path.getsize(path)}
                print(f"shot {shot}: {path} {os.path.getsize(path)} bytes")

            # 2. Live playtest: title -> launch -> thrust -> scan -> navigate.
            page.goto(f"http://127.0.0.1:{args.port}/index.html")
            page.wait_for_timeout(600)
            title_visible = page.locator("#overlay-title").is_visible()
            result["play"]["title_visible"] = title_visible
            page.keyboard.press("Space")  # launch
            page.wait_for_timeout(400)
            result["play"]["launched"] = not page.locator("#overlay-title").is_visible()
            hud_before = page.locator("#fuel-text").inner_text()
            page.keyboard.down("KeyD")
            page.keyboard.down("KeyW")
            page.wait_for_timeout(2500)
            page.keyboard.up("KeyD")
            page.keyboard.up("KeyW")
            hud_after = page.locator("#fuel-text").inner_text()
            result["play"]["fuel_before"] = hud_before
            result["play"]["fuel_after_thrust"] = hud_after
            # Scan (Space) and check the log gains a line.
            log_before = page.locator("#log-list").inner_text()
            page.keyboard.press("Space")
            page.wait_for_timeout(800)
            log_after = page.locator("#log-list").inner_text()
            result["play"]["log_grew_on_scan"] = len(log_after) > len(log_before)
            result["play"]["log_after_scan"] = log_after[-200:]
            # Click-to-navigate: click centre of the canvas.
            page.mouse.click(640, 360)
            page.wait_for_timeout(1500)
            log_nav = page.locator("#log-list").inner_text()
            result["play"]["nav_logged"] = "Course set" in log_nav or "Waypoint" in log_nav
            # Pause and resume.
            page.keyboard.press("KeyP")
            page.wait_for_timeout(300)
            result["play"]["pause_visible"] = page.locator("#overlay-pause").is_visible()
            page.keyboard.press("KeyP")
            page.wait_for_timeout(300)
            result["play"]["resumed"] = not page.locator("#overlay-pause").is_visible()
            # HUD figures present.
            result["play"]["atlas_text"] = page.locator("#atlas-text").inner_text()
            result["play"]["clock_text"] = page.locator("#clock-text").inner_text()
            result["play"]["samples_text"] = page.locator("#samples-text").inner_text()
            browser.close()
    finally:
        server.terminate()

    print(json.dumps(result, indent=2))
    with open(os.path.join(args.out, "playtest-result.json"), "w") as f:
        json.dump(result, f, indent=2)


if __name__ == "__main__":
    main()
