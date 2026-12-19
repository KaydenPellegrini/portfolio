"""Run with Python Playwright + Chromium against a local production build.
Mocks account and course-map responses; never sends real email or stores personal data.
"""
import json
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv("FAIRWAY_TEST_URL", "http://127.0.0.1:3092/golf")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":320,"height":720}, geolocation={"latitude":-26.15,"longitude":28.11}, permissions=["geolocation"], reduced_motion="reduce")
    errors=[]
    page.on("pageerror", lambda e:errors.append(str(e)))
    page.on("console",lambda e:errors.append(e.text) if "Content Security Policy" in e.text else None)
    page.goto(url)
    manifest = page.request.get(page.locator('link[rel="manifest"]').get_attribute("href").replace("/golf/",url+"/",1)).json()
    assert manifest["start_url"] == manifest["scope"] == "/golf" and manifest["display"] == "standalone"
    for size in (180,192,512):
        png=page.request.get(f"{url}/icon-{size}.png").body()
        assert png[:8]==b"\x89PNG\r\n\x1a\n" and int.from_bytes(png[16:20],"big")==size
    def tap(action): page.locator(f'[data-a="{action}"]').first.click()
    # Existing guest data remains independent.
    tap("new");tap("start");tap("score:0:1");tap("next");tap("home")
    guest=page.evaluate("localStorage.getItem('fairway.v1')")
    tap("account")
    expect(page.get_by_text("Accounts are unavailable here")).to_be_visible()
    page.get_by_role("button",name="Close").click()

    # Course endpoint fixture: two possible layouts, both require selection.
    holes=[{"id":1,"number":2,"name":"Test layout A","points":[[-26.15,28.11],[-26.151,28.111]]},
           {"id":2,"number":2,"name":"Test layout B","points":[[-26.15,28.11],[-26.152,28.111]]}]
    page.route("**/golf/course-map?*",lambda route:route.fulfill(json={"holes":holes}))
    tap("open:0");tap("distance")
    expect(page.get_by_role("button",name="Use my GPS")).to_be_disabled()
    page.get_by_label("Mapped hole").select_option("0")
    page.get_by_role("button",name="Use my GPS").click()
    expect(page.locator(".distance-result")).to_contain_text("GPS accuracy")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.locator(".hole-map").click(position={"x":100,"y":100})
    page.get_by_role("button",name="Target green centre").click()
    page.get_by_role("button",name="Close").click()
    expect(page.locator("#title")).to_have_text("Hole 2 of 9")
    tap("next");tap("distance")
    expect(page.get_by_text("This hole has no mapped layout yet")).to_be_visible()
    page.get_by_role("button",name="Close").click();tap("home")
    guest=page.evaluate("localStorage.getItem('fairway.v1')")

    state={"user":None,"data":None,"revision":0}
    def account(route):
        if route.request.method=="GET":
            return route.fulfill(json={"available":True,**state})
        b=route.request.post_data_json
        if b["action"]=="send":return route.fulfill(json={"ok":True})
        if b["action"]=="verify":
            state["user"]={"id":"test-user-2" if b["email"]=="another@example.test" else "test-user-1","email":b["email"]}
            return route.fulfill(json={"available":True,**state})
        if b["action"]=="save":
            if b["revision"]!=state["revision"]:
                return route.fulfill(status=409,json={"error":"Profile changed"})
            state["revision"]+=1;state["data"]=b["data"]
            return route.fulfill(json={"revision":state["revision"]})
        if b["action"]=="logout":
            state["user"]=None
            return route.fulfill(json={"ok":True})
        raise AssertionError(b)
    page.route("**/golf/account",account)
    page.on("dialog",lambda d:d.accept() if "Discard unsynced" in d.message else d.dismiss())
    tap("account")
    expect(page.get_by_text("Sign in or sign up")).to_be_visible()
    page.get_by_label("Email").fill("friend@example.test")
    page.get_by_role("button",name="Send code").click()
    expect(page.get_by_text("Check your inbox for an 8-digit code.")).to_be_visible()
    page.get_by_label("Code").fill("12345678")
    page.get_by_role("button",name="Verify code",exact=True).click()
    expect(page.get_by_text("Your first round will appear here")).to_be_visible()
    tap("new");tap("start");tap("next")
    expect(page.locator("footer")).to_have_text("Saved to your account")
    assert state["data"]["rounds"][0]["i"]==1
    assert page.evaluate("localStorage.getItem('fairway.v1')")==guest
    page.reload()
    expect(page.get_by_text("Resume · Hole 2")).to_be_visible()
    # Simulate competing update; local edits are preserved until explicit decision.
    state["revision"]+=1
    tap("open:0");tap("next")
    expect(page.locator("footer")).to_contain_text("Sync conflict")
    tap("home");tap("account")
    expect(page.get_by_text("Another device changed this account")).to_be_visible()
    page.get_by_role("button",name="Close").click()
    assert page.evaluate("JSON.parse(localStorage.getItem('fairway.profile.v1:test-user-1')).data.rounds[0].i")==2
    assert page.evaluate("localStorage.getItem('fairway.v1')")==guest
    tap("account")
    page.get_by_role("button",name="Use the cloud copy").click()
    tap("account");page.get_by_role("button",name="Sign out").click()
    expect(page.get_by_text("Guest · this browser")).to_be_visible()
    assert page.evaluate("localStorage.getItem('fairway.profile.v1:test-user-1')") is None
    state.update({"data":None,"revision":0})
    tap("account");page.get_by_label("Email").fill("another@example.test")
    page.get_by_role("button",name="Send code").click();page.get_by_label("Code").fill("12345678");page.get_by_role("button",name="Verify code",exact=True).click()
    expect(page.get_by_text("Your first round will appear here")).to_be_visible()
    assert not errors,errors
    print("PASS: guest compatibility, unavailable accounts, map selection/GPS/missing hole, OTP UI, private snapshot, reload, conflict; browser",browser.version)
    browser.close()
