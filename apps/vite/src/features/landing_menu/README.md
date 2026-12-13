# Small-screen landing navigation

The landing layout mounts this menu only when the route resolves to the
public landing page. The built-in anchors move between the intro, about, benefits and
history sections; the student demo is a regular link to its own page at /demo. Legacy account/admin notices never
offer this menu, and the menu does not link to account or school data.

The component owns one collapsed/expanded state. Enter or Space on the native
button toggles it; Escape closes it and restores focus to the button. Following
an in-page anchor closes it and focuses the target section; the demo link performs native page navigation. On wide screens the links and language/theme controls remain visible; the menu button is hidden. Outside pointer interaction and browser history navigation dismiss the expanded menu.

Verify with the landing navigation tests in `src/test/components/layout.test.tsx`
and a narrow viewport on the built public home page. The desktop controls and
direct legacy account notices should still work unchanged.
