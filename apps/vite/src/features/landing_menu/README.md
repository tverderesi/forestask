# Small-screen landing navigation

The landing layout mounts this menu only when the route resolves to the
public landing page. The built-in anchors move between the intro, about, benefits and
history sections; the student demo is a regular link to its own page at /demo. Legacy account/admin notices never
offer this menu, and the menu does not link to account or school data.

The component owns one collapsed/expanded state. Enter or Space on the native
button toggles it; Escape closes it and restores focus to the button. Following
an in-page anchor closes it and focuses the target section; the demo link performs native page navigation. Below 1280px the disclosure contains all five links and both preferences. At 1280px and above, links and preferences remain visible in a single inline navigation and the menu button is hidden. The breakpoint leaves room for the longer Portuguese and Spanish labels. Outside pointer interaction and browser history navigation dismiss the expanded menu.

Verify with the landing navigation tests in `src/test/components/layout.test.tsx`
and the built-app Chromium checks in `e2e/public-app.integration.ts`. Run
`bash apps/vite/e2e/run-public-app.sh` after the Vite production build (requires
Chromium and Node 22; optionally set `FORESTASK_CHROMIUM` to the executable).
These assert 360, 768, 1024 and 1280px navigation, all three languages, light/dark
select contrast, native demo navigation, reduced motion and isolated browser-local
progress. All non-loopback requests are blocked and must be absent. The Vite
app uses system fonts instead of fetching the Rodin font from a third-party CDN.
The browser checks are synthetic QA, not a physical-device or student pilot.
