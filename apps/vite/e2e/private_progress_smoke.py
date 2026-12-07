"""Opt-in local test: real Chromium, private HTTP handler and disposable MongoDB."""
import json
import os
from pathlib import Path
import subprocess

from playwright.sync_api import expect, sync_playwright


def run():
    root = Path(__file__).resolve().parents[3]
    host = subprocess.Popen(
        ["corepack", "pnpm@8.15.9", "--filter", "forestask-server", "exec", "node", "--import", "tsx",
         "../../apps/vite/e2e/private-progress.host.mts"],
        cwd=root, stdout=subprocess.PIPE, text=True, start_new_session=True,
    )
    try:
        assert host.stdout
        for line in host.stdout:
            if line.startswith("FORESTASK_FIXTURE_READY "):
                tokens = json.loads(line.split(" ", 1)[1])
                break
        else:
            raise RuntimeError("Could not start the local Forestask fixture.")
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.getenv("FORESTASK_TEST_CHROMIUM_PATH"))

            def visit(token, mobile=False):
                context = browser.new_context(viewport={"width": 360, "height": 800} if mobile else None,
                                              is_mobile=mobile, has_touch=mobile)
                context.add_init_script(f"window.forestaskFixtureToken = {json.dumps(token)}")
                page = context.new_page()
                page.goto("http://127.0.0.1:37180/e2e/private-progress.html")
                return context, page

            alice_context, alice = visit(tokens["alice"], mobile=True)
            _, other_alice = visit(tokens["otherAlice"])
            _, bob = visit(tokens["bob"])
            _, expired = visit(tokens["expired"])
            expect(expired.get_by_role("status")).to_have_text("Your session ended. Sign in again to see your progress.")
            expect(expired.get_by_text("Alice’s chapter", exact=True)).to_have_count(0)
            expect(alice.get_by_text("0 XP · 0 trees")).to_be_visible()
            expect(other_alice.get_by_text("Alice’s chapter", exact=True)).to_be_visible()
            expect(bob.get_by_text("Bob’s practice", exact=True)).to_be_visible()

            committed = []

            def lose_save_response(route):
                assert route.request.method == "PATCH"
                response = route.fetch(max_retries=0)
                assert response.ok
                committed.append(response.json())
                route.abort("failed")

            alice.route("**/student/progress/assignments/same-id", lose_save_response)
            alice.get_by_role("button", name="Complete Alice’s chapter").tap()
            expect(alice.get_by_role("status")).to_have_text("We couldn’t confirm the save. Refresh before trying again.")
            expect(alice.get_by_role("button", name="Complete Alice’s chapter")).to_be_disabled()
            expect(alice.get_by_text("0 XP · 0 trees")).to_be_visible()

            other_alice.get_by_role("button", name="Refresh progress").click()
            expect(other_alice.get_by_text("100 XP · 1 tree")).to_be_visible()
            bob.get_by_role("button", name="Refresh progress").click()
            expect(bob.get_by_text("0 XP · 0 trees")).to_be_visible()
            expect(bob.get_by_text("Alice’s chapter", exact=True)).to_have_count(0)
            alice_context.set_offline(True)
            expect(alice.get_by_role("status")).to_contain_text("offline")
            alice_context.set_offline(False)
            expect(alice.get_by_role("button", name="Complete Alice’s chapter")).to_be_disabled()
            alice.get_by_role("button", name="Refresh progress").tap()
            expect(alice.get_by_text("100 XP · 1 tree")).to_be_visible()
            expect(alice.get_by_role("button", name="Reopen Alice’s chapter")).to_be_enabled()
            assert committed == [{"id": "same-id", "version": 2}], committed
            browser.close()
        print("Private progress passed: committed/lost save, second session, isolation, offline recovery, expiry.")
    finally:
        import signal
        if host.poll() is None:
            os.killpg(host.pid, signal.SIGTERM)
        try:
            host.wait(timeout=10)
        except subprocess.TimeoutExpired:
            os.killpg(host.pid, signal.SIGKILL)
            host.wait()


if __name__ == "__main__":
    run()
