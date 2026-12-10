"""Optional Chromium end-to-end check; app runtime has no Python dependency."""
import os, subprocess, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

app = Path(__file__).resolve().parents[1]
port = int(os.environ.get("SMOKE_PORT", "3478"))
root = f"http://127.0.0.1:{port}"
env = dict(os.environ, PORT=str(port), HOST="127.0.0.1", DEMO_RESET="1")
proc = subprocess.Popen(["node", str(app / "src/server.mjs")], env=env)
try:
    for _ in range(80):
        if proc.poll() is not None:
            raise RuntimeError("Demo server exited before becoming healthy")
        try:
            with urllib.request.urlopen(root + "/healthz", timeout=.4) as res:
                assert res.status == 200
            break
        except OSError:
            time.sleep(.1)
    else:
        raise RuntimeError("Demo server never became healthy")
    with sync_playwright() as pw:
        browser_bin = os.environ.get("CHROMIUM_BIN")
        browser = pw.chromium.launch(**({"executable_path": browser_bin} if browser_bin else {}))
        desktop = browser.new_page(viewport={"width": 1350, "height": 900})
        mobile = browser.new_page(viewport={"width": 390, "height": 844},
                                  is_mobile=True, has_touch=True, device_scale_factor=1)
        captures = os.environ.get("SMOKE_CAPTURE_DIR")
        if captures:
            Path(captures).mkdir(parents=True, exist_ok=True)
        for i, page in enumerate((desktop, mobile), 1):
            errors = []
            failed = []
            page.on("response", lambda response: failed.append(response.url) if response.status >= 400 and "/api/" not in response.url else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route("**/*", lambda route: route.continue_()
                       if route.request.url.startswith(root + "/") else route.abort())
            page.goto(root)
            selector = page.get_by_label("Demo persona")
            expect(selector).to_have_value("brussels")
            expect(page.locator(".brand")).to_contain_text("cohabs travel")
            assert page.locator(".hero-visual img").evaluate("img => img.complete && img.naturalWidth > 0")
            assert page.locator(".room-art").first.evaluate("img => img.complete && img.naturalWidth > 0")
            axe_path = os.environ.get("AXE_PATH")
            if axe_path:
                page.route(root + "/__local_a11y.js", lambda route: route.fulfill(
                    path=axe_path, content_type="application/javascript"))
                page.add_script_tag(url=root + "/__local_a11y.js")
                audit = page.evaluate("""async () => (await axe.run(document, {runOnly:
                    {type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}))
                    .violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
                assert not audit, audit
            if captures:
                page.screenshot(path=f"{captures}/run-{i}-00-home.png", full_page=False)
            page.get_by_text("Can I earn credits now?", exact=True).focus()
            page.keyboard.press("Enter")
            expect(page.get_by_text("Not in this demo.", exact=False)).to_be_visible()
            page.keyboard.press("Enter")
            expect(page.get_by_text("Not in this demo.", exact=False)).to_be_hidden()
            page.get_by_role("button", name="Reset demo").click()
            expect(page.get_by_text("Demo reset to the seeded Brussels offer.")).to_be_visible()
            page.locator('input[name="end"]').fill("2027-02-18")
            page.get_by_role("button", name="Publish availability").click()
            expect(page.get_by_text("A stay must last 1 to 30 nights.")).to_be_visible()
            page.locator('input[name="end"]').fill("2027-02-22")
            page.get_by_role("button", name="Publish availability").click()
            expect(page.get_by_text("Availability posted.")).to_be_visible()
            expect(page.get_by_text("Feb 19, 2027 to Feb 22, 2027", exact=True)).to_be_visible()
            if captures:
                page.screenshot(path=f"{captures}/run-{i}-01-publish.png", full_page=True)
            selector.select_option("new-york")
            expect(page.get_by_text("Viewing as Jules")).to_be_visible()
            page.get_by_role("button", name="Request reciprocal swap").first.click()
            trips = page.locator("#trips")
            expect(trips.get_by_text("Pending")).to_be_visible()
            expect(trips.get_by_text("Prototype check-in")).to_have_count(0)
            if captures:
                page.screenshot(path=f"{captures}/run-{i}-02-request.png", full_page=True)
            expect(trips.get_by_role("button", name="Accept and confirm")).to_be_disabled()
            trips.get_by_label("I agree to the destination house rules.").check()
            trips.get_by_role("button", name="Accept and confirm").click()
            expect(trips.get_by_text("Accepted: 1 / 2")).to_be_visible()
            selector.select_option("brussels")
            expect(page.get_by_text("Viewing as Mika")).to_be_visible()
            trips.get_by_label("I agree to the destination house rules.").check()
            trips.get_by_role("button", name="Accept and confirm").click()
            expect(trips.get_by_text("Confirmed", exact=True)).to_be_visible()
            expect(trips.get_by_text("Prototype check-in")).to_be_visible()
            if captures:
                trips.screenshot(path=f"{captures}/run-{i}-03-confirm.png")
            trips.get_by_role("button", name="Record mock check-in").click()
            expect(trips.get_by_text("Mock check-in recorded.")).to_be_visible()
            if captures:
                page.screenshot(path=f"{captures}/run-{i}-04-check-in.png", full_page=True)
            selector.select_option("outsider")
            expect(page.get_by_text("Viewing as Camille")).to_be_visible()
            expect(trips.get_by_text("No swaps for this persona.")).to_be_visible()
            expect(trips.get_by_text("Prototype check-in")).to_have_count(0)
            expect(page.get_by_text("Illustrative only.", exact=False)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            assert not errors, errors
            assert not failed, failed
            print(f"PASS Chromium {'desktop' if i == 1 else 'mobile'}: reset, publish, request, both accept, check in, outsider denied, credits preview")
        browser.close()
finally:
    proc.terminate()
    proc.wait(timeout=10)
