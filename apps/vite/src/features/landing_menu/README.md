# Small-screen landing navigation

The landing layout mounts this menu only when the route resolves to the
public landing page. The built-in anchors move between the intro, browser-only
student demo, about and history sections. Legacy account/admin notices never
offer this menu, and the menu does not link to account or school data.

The component owns one collapsed/expanded state. Enter or Space on the native
button toggles it; Escape closes it and restores focus to the button. Following
an anchor closes it and focuses the target section. On wide screens the original
language and theme controls remain visible; the menu button and its links do not.

Verify with the landing navigation tests in `src/test/components/layout.test.tsx`
and a narrow viewport on the built public home page. The desktop controls and
direct legacy account notices should still work unchanged.
