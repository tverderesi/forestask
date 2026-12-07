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
        cwd=root, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, start_new_session=True,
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

            def visit(account, mobile=False, available=None):
                context = browser.new_context(viewport={"width": 360, "height": 800} if mobile else None,
                                              is_mobile=mobile, has_touch=mobile)
                available = available or [account]
                fixture_tokens = {name: tokens[name] for name in available}
                context.add_init_script(f"window.forestaskFixtureTokens = {json.dumps(fixture_tokens)}")
                if mobile:
                    # Delay the real server response at the JS boundary so the
                    # old client still receives it after the browser switches.
                    context.add_init_script("""(() => {
                        const fetchNormally = window.fetch.bind(window);
                        window.fetch = async (path, init) => {
                            if (!window.delayNextProgressRead || path !== "/student/progress/assignments" ||
                                init.method !== "GET") return fetchNormally(path, init);
                            window.delayNextProgressRead = false;
                            const response = await fetchNormally(path, init);
                            if (!response.ok) throw new Error("Fixture read failed");
                            const data = await response.clone().json();
                            if (data.assignments[0].title !== "Alice’s chapter") {
                                throw new Error("Fixture did not hold Alice’s response");
                            }
                            await new Promise(resolve => { window.releaseAliceResponse = resolve; });
                            return {
                                status: response.status, ok: response.ok,
                                async json() {
                                    window.delayedAliceResponseConsumed = true;
                                    return data;
                                },
                            };
                        };
                    })()""")
                page = context.new_page()
                page.goto("http://127.0.0.1:37180/e2e/private-progress.html")
                expect(page.get_by_role("status")).to_have_text("Sign in to see your progress.")
                page.get_by_role("button", name=f"Sign in: {account}", exact=True).click()
                return context, page

            alice_context, alice = visit("alice", mobile=True, available=["alice", "bob"])
            _, other_alice = visit("otherAlice")
            _, bob = visit("bob")
            _, expired = visit("expired")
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
            alice.get_by_role("link", name="Fixture home").tap()
            expect(alice.get_by_role("heading", name="Fixture home")).to_be_visible()
            expect(alice.get_by_text("Alice’s chapter", exact=True)).to_have_count(0)
            alice.get_by_role("link", name="Fixture progress").tap()
            expect(alice.get_by_text("100 XP · 1 tree")).to_be_visible()
            alice.reload()
            expect(alice.get_by_text("100 XP · 1 tree")).to_be_visible()

            alice.evaluate("window.delayNextProgressRead = true")
            alice.get_by_role("button", name="Refresh progress").tap()
            alice.wait_for_function('typeof window.releaseAliceResponse === "function"')
            expect(alice.get_by_role("status")).to_have_text("Loading progress…")
            alice.get_by_role("button", name="Sign in: bob", exact=True).tap()
            expect(alice.get_by_text("Bob’s practice", exact=True)).to_be_visible()
            expect(alice.get_by_text("Alice’s chapter", exact=True)).to_have_count(0)
            alice.evaluate("window.releaseAliceResponse()")
            alice.wait_for_function("window.delayedAliceResponseConsumed === true")
            alice.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
            expect(alice.get_by_text("Bob’s practice", exact=True)).to_be_visible()
            expect(alice.get_by_text("Alice’s chapter", exact=True)).to_have_count(0)
            alice.get_by_role("button", name="Sign in: alice", exact=True).tap()
            expect(alice.get_by_text("100 XP · 1 tree")).to_be_visible()

            assert host.stdin
            host.stdin.write("revoke-alice-mobile\n")
            host.stdin.flush()
            for line in host.stdout:
                if line.strip() == "FORESTASK_FIXTURE_REVOKED":
                    break
            else:
                raise RuntimeError("The fixture did not confirm session revocation.")
            alice.get_by_role("button", name="Refresh progress").tap()
            expect(alice.get_by_role("status")).to_have_text("Your session ended. Sign in again to see your progress.")
            expect(alice.get_by_text("Alice’s chapter", exact=True)).to_have_count(0)
            expect(alice.get_by_text("100 XP · 1 tree")).to_have_count(0)
            alice.get_by_role("button", name="Sign in: bob", exact=True).tap()
            expect(alice.get_by_text("Bob’s practice", exact=True)).to_be_visible()
            other_alice.get_by_role("button", name="Refresh progress").click()
            expect(other_alice.get_by_text("100 XP · 1 tree")).to_be_visible()
            alice.get_by_role("button", name="Sign out").tap()
            expect(alice.get_by_role("status")).to_have_text("Sign in to see your progress.")
            alice.reload()
            expect(alice.get_by_role("status")).to_have_text("Sign in to see your progress.")
            browser.close()
        print("Private progress passed: recovery, navigation, account switching, revocation, and sign-out.")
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
