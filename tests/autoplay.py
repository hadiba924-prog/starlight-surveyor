"""Autoplay test for STARLIGHT SURVEYOR (v2): drives the real game the way
a player would — click a wonder on the chart to set a course and let the
autopilot fly there, scan periodically, and report whether surveys complete
and an end state is reached. Reads positions only through
window.__surveyor (debug handle).
Usage: python3 autoplay.py --game-dir <dir> --port 8902
"""
import argparse
import json
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright


def read_state(page):
    return page.evaluate(
        """() => {
          const s = window.__surveyor.state;
          const sites = [...s.world.planets, ...s.world.anomalies]
            .filter(w => w.revealed && !w.surveyed)
            .map(w => ({name: w.name, x: w.x, y: w.y, r: w.radius}));
          return {phase: s.phase, x: s.ship.x, y: s.ship.y,
                  vx: s.ship.vx, vy: s.ship.vy, fuel: s.ship.fuel,
                  hull: s.ship.hull, clock: s.clock, samples: s.samples,
                  nav: s.navTarget ? s.navTarget.label : null,
                  sites};
        }"""
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--game-dir", required=True)
    ap.add_argument("--port", type=int, default=8902)
    args = ap.parse_args()

    server = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(args.port), "--bind", "127.0.0.1"],
        cwd=args.game_dir, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    time.sleep(1.0)
    out = {"surveys": 0, "end_phase": None, "errors": []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("pageerror", lambda e: out["errors"].append(str(e)))
            page.goto(f"http://127.0.0.1:{args.port}/index.html")
            page.wait_for_timeout(500)
            page.keyboard.press("Space")  # launch
            page.wait_for_timeout(300)
            surveys = 0
            last_samples = 0
            for tick in range(240):  # up to 120s of play
                st = read_state(page)
                if st["phase"] == "over":
                    out["end_phase"] = "over"
                    out["end_reason"] = page.evaluate("() => window.__surveyor.state.endReason")
                    break
                # Low fuel: fly home, dock, buy a tank upgrade, undock.
                if st["phase"] == "shop":
                    btns = page.locator(".shop-btn:not([disabled])")
                    if btns.count() > 0:
                        btns.first.click()
                        out["bought_upgrade"] = True
                    page.keyboard.press("KeyE")
                    page.wait_for_timeout(300)
                    continue
                if st["fuel"] < 35 and st["phase"] == "playing":
                    bx, by = -1450, 750
                    mx = 10 + (bx + 2100) / 4200 * 220
                    my = 54 + (by + 1400) / 2800 * 150
                    page.mouse.click(mx, my)
                    dist_home = ((st["x"] - bx) ** 2 + (st["y"] - by) ** 2) ** 0.5
                    if dist_home < 130:
                        page.keyboard.press("KeyE")
                        page.wait_for_timeout(300)
                    page.wait_for_timeout(500)
                    continue
                if tick % 16 == 0:
                    page.keyboard.press("Space")  # scan now and then
                # Nothing revealed nearby: patrol the chart. The minimap
                # shows "?" where wonders hide, so fly a tour of regions
                # and scan as you go.
                if not st["sites"]:
                    patrol = [(0, 0), (900, -700), (-800, -900), (1500, 500),
                              (-1600, 300), (600, 1100), (-400, 1300),
                              (300, -1150), (1150, 1050), (1850, -350)]
                    wx, wy = patrol[(tick // 8) % len(patrol)]
                    mx = 10 + (wx + 2100) / 4200 * 220
                    my = 54 + (wy + 1400) / 2800 * 150
                    page.mouse.click(mx, my)
                    if tick % 4 == 0:
                        page.keyboard.press("Space")
                    page.wait_for_timeout(500)
                    st2 = read_state(page)
                    if st2["samples"] > last_samples:
                        surveys += 1
                        last_samples = st2["samples"]
                    out["surveys"] = surveys
                    out["last"] = {k: st2[k] for k in ("phase", "fuel", "hull", "clock", "samples")}
                    out["last"]["atlas"] = page.evaluate("() => window.__surveyor.atlas()")
                    if tick % 20 == 0:
                        print(f"tick {tick}: PATROL clock {st2['clock']:.0f} fuel {st2['fuel']:.0f} samples {st2['samples']} nav {st2['nav']}", flush=True)
                    if surveys >= 6:
                        break
                    continue
                target = min(st["sites"], key=lambda s: (s["x"] - st["x"]) ** 2 + (s["y"] - st["y"]) ** 2)
                # Click the wonder on the chart every few ticks (autopilot);
                # off-screen wonders are reached through the minimap chart.
                if tick % 4 == 0 or st["nav"] != target["name"]:
                    sx = target["x"] - (st["x"] - 640)
                    sy = target["y"] - (st["y"] - 360)
                    if 0 <= sx < 1280 and 0 <= sy < 720:
                        page.mouse.click(sx, sy)
                    else:
                        mx = 10 + (target["x"] + 2100) / 4200 * 220
                        my = 54 + (target["y"] + 1400) / 2800 * 150
                        page.mouse.click(mx, my)
                page.wait_for_timeout(500)
                st2 = read_state(page)
                if st2["samples"] > last_samples:
                    surveys += 1
                    last_samples = st2["samples"]
                if tick % 20 == 0:
                    print(f"tick {tick}: clock {st2['clock']:.0f} fuel {st2['fuel']:.0f} samples {st2['samples']} nav {st2['nav']}", flush=True)
                out["surveys"] = surveys
                out["last"] = {k: st2[k] for k in ("phase", "fuel", "hull", "clock", "samples")}
                out["last"]["atlas"] = page.evaluate("() => window.__surveyor.atlas()")
                if surveys >= 6:
                    break
            browser.close()
    finally:
        server.terminate()
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
