"""Optional Chromium end-to-end check; app runtime does not depend on Python."""
import os, subprocess, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

app = Path(__file__).resolve().parents[1]
port = int(os.environ.get("SMOKE_PORT", "3478"))
root = f"http://127.0.0.1:{port}"
env = dict(os.environ, PORT=str(port), HOST="127.0.0.1", DEMO_RESET="1")
proc = subprocess.Popen(["node", str(app / "src/server.mjs")], env=env)
def nav(page, name):
    return page.get_by_role("navigation", name="App navigation").get_by_role("link", name=name, exact=True)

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
        sizes = [(1350, 900), (390,844), (320,736)]
        captures = os.environ.get("SMOKE_CAPTURE_DIR")
        if captures: Path(captures).mkdir(parents=True, exist_ok=True)
        for i, (w,h) in enumerate(sizes,1):
            page = browser.new_page(viewport={"width":w,"height":h},is_mobile=i>1,has_touch=i>1)
            errors=[]; failed=[]; outside=[]
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("response", lambda r: failed.append(r.url) if r.status>=400 and "/api/" not in r.url else None)
            def restrict(route):
                if route.request.url.startswith(root + "/"): route.continue_()
                else: outside.append(route.request.url); route.abort()
            page.route("**/*", restrict)
            page.goto(root)
            selector = page.get_by_label("Demo persona")
            expect(selector).to_have_value("brussels")
            assert page.locator("#community-view .feature-card img").evaluate("img => img.complete && img.naturalWidth > 0")
            axe_path = os.environ.get("AXE_PATH")
            if axe_path:
                page.route(root + "/__local_a11y.js", lambda route: route.fulfill(path=axe_path,content_type="application/javascript"))
                page.add_script_tag(url=root + "/__local_a11y.js")
            def audit():
                if axe_path:
                    violations = page.evaluate("""async () => (await axe.run(document, {runOnly:
                      {type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}))
                      .violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
                    assert not violations, violations
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            def capture(name):
                if captures: page.screenshot(path=f"{captures}/run-{i}-{name}.png", full_page=False)
            def as_member(member,label):
                nav(page,"You").click(); selector.select_option(member)
                expect(page.locator("#who")).to_contain_text(label)
            nav(page,"You").click()
            page.get_by_role("button",name="Reset demo").click()
            expect(page.get_by_text("Demo reset.",exact=True)).to_be_visible()
            if captures and i==2: expect(page.locator("#feedback")).to_be_hidden(timeout=5500)
            audit()
            capture("01-community")
            page.get_by_role("link", name="Travel", exact=True).click()
            expect(page.get_by_role("heading",name="Cohabs Travel",exact=True)).to_be_visible()
            expect(nav(page,"Community")).to_have_attribute("aria-current","page")
            expect(page.locator("#listings .room-card")).to_have_count(1)
            assert page.locator("#listings .room-art").first.evaluate("img => img.complete && img.naturalWidth > 0")
            audit()
            capture("02-travel")
            page.get_by_role("link",name="Offer your room",exact=True).first.click()
            page.locator('input[name="end"]').fill("2027-02-18")
            page.get_by_role("button",name="Publish availability").click()
            expect(page.get_by_text("A stay must last 1 to 30 nights.")).to_be_visible()
            page.locator('input[name="end"]').fill("2027-02-22")
            page.get_by_role("button",name="Publish availability").click()
            expect(page.get_by_text("Feb 19, 2027 – Feb 22, 2027",exact=True)).to_be_visible()
            as_member("new-york","Jules")
            nav(page,"Community").click()
            page.get_by_role("link",name="Travel",exact=True).click()
            page.locator("#listings a").filter(has_text="Feb 12, 2027").click()
            expect(page.get_by_role("heading",name="Room details")).to_be_visible()
            audit()
            capture("03-room")
            page.get_by_role("button",name="Request reciprocal swap").click()
            trips=page.locator("#trips-view")
            expect(trips.get_by_text("Pending",exact=True)).to_be_visible()
            expect(trips.get_by_text("Prototype check-in")).to_have_count(0)
            expect(trips.get_by_role("button",name="Accept swap")).to_be_disabled()
            trips.get_by_label("I agree to the destination house rules.").check()
            trips.get_by_role("button",name="Accept swap").click()
            expect(trips.get_by_text("Accepted: 1 / 2")).to_be_visible()
            as_member("brussels","Mika")
            page.locator("#you-view").get_by_role("link",name="My swaps",exact=True).click()
            trips.get_by_label("I agree to the destination house rules.").check()
            trips.get_by_role("button",name="Accept swap").click()
            expect(trips.get_by_text("Confirmed",exact=True)).to_be_visible()
            expect(trips.get_by_text("Prototype check-in")).to_be_visible()
            audit()
            if captures and i==2: expect(page.locator("#feedback")).to_be_hidden(timeout=5500)
            capture("04-confirmed")
            trips.get_by_role("button",name="Record mock check-in").click()
            expect(trips.locator(".checkin").get_by_text("Mock check-in recorded.")).to_be_visible()
            nav(page,"Chat").click()
            expect(page.get_by_text("Swap confirmed:",exact=False)).to_be_visible()
            as_member("outsider","Camille")
            expect(page.get_by_role("button",name="Reset demo")).to_be_hidden()
            page.locator("#you-view").get_by_role("link",name="My swaps",exact=True).click()
            expect(trips.get_by_text("No swaps for this persona.")).to_be_visible()
            expect(trips.get_by_text("Prototype check-in")).to_have_count(0)
            trips.get_by_role("link",name="Credits",exact=True).click()
            expect(page.get_by_role("heading",name="Travel credits")).to_be_visible()
            expect(page.get_by_text("+3 nights",exact=True)).to_be_visible()
            audit()
            capture("05-credits")
            assert not errors, errors
            assert not failed, failed
            assert not outside, outside
            print(f"PASS Chromium {w}x{h}: Community, Travel, room, publish, request, confirm, check-in, outsider, credits" + ("; axe on five screens" if axe_path else ""))
            page.close()
        browser.close()
finally:
    proc.terminate(); proc.wait(timeout=10)
