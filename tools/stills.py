"""Takes the pictures for browsers that can't show the 3D, and the one for links.

    npm run build && npx vite preview --port 4173 &
    python3 tools/stills.py            # needs playwright and pillow
"""
import io, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:4173/?still"
OUT = Path(__file__).resolve().parent.parent / "public"
RUN = "for (let i = 0; i < n; i++) t.update(1 / 30, i / 30, false)"
# what each thing is doing when its picture is taken
POSES = {
    "entrance": "t.swing = 0.03",
    "tiffin": "t.line.jump(true); t.pose()",
    "cooker": f"t.press(true); while (t.whistles < 1) t.update(1 / 30, 0, false); const n = 16; {RUN}",
    "lattu": f"t.press(); const n = 66; {RUN}",
    "diya": f"for (let i = 0; i < 6; i++) t.press(); const n = 90; {RUN}",
    "radio": f"t.go(3); const n = 140; {RUN}",
    "switch": "0",
}
only = sys.argv[1:]

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    for shape, w, h, scale in (("wide", 1440, 900, 1.25), ("tall", 390, 844, 2)):
        page = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale, has_touch=shape == "tall", is_mobile=shape == "tall").new_page()
        page.on("pageerror", lambda e: print("error:", e))
        page.goto(URL, wait_until="commit")
        page.wait_for_function("document.documentElement.dataset.state === 'ready'", timeout=240_000)
        page.wait_for_timeout(900)
        page.evaluate("() => { stage.frame = () => {}; document.querySelectorAll('main, nav, #sound').forEach((e) => e.remove()); }")
        for i, (name, pose) in enumerate(POSES.items()):
            if only and name not in only:
                continue
            page.evaluate("([i, pose]) => { const t = stage.things[i]; (0, eval)('(t) => {' + pose + '}')(t); stage.at = i; for (let k = 0; k < 24; k++) stage.step(1 / 30); stage.draw(); }", [i, pose])
            page.wait_for_timeout(250)
            shot = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
            shot.save(OUT / "stills" / f"{name}-{shape}.webp", quality=74, method=6)
            if name == "entrance" and shape == "wide":  # the picture for links, 1200 by 630
                k = shot.crop((0, 0, shot.width, round(shot.width * 630 / 1200))).resize((1200, 630), Image.LANCZOS)
                k.save(OUT / "card.jpg", quality=84)
            print(name, shape)
        page.context.close()
    browser.close()
