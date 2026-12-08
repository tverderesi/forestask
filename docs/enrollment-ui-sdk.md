# Enrollment role picker: React UI SDK pilot

The loopback-only enrollment fixture uses the [headless React radio](https://ui-sdk.dev/docs/react/components/radio) for keyboard, focus, and screen-reader behavior. Its only package entrypoint is `@ui-sdk/react/radio`. The package and its core peer are pinned because the SDK is in beta. The existing DaisyUI themes, tokens and controls provide the visual layer. DaisyUI's checked indicator is driven by the same reducer value; a fixture-only rule keeps the visible focus ring on the indicator.

The wizard reducer owns the draft; the SDK's controlled value mirrors it. Neither click nor arrow-key selection grants permissions. Only the existing validated `choose-role` action can change the role intent. Returning to the step retains the selection; restart or a reload clears it. Continuing without a choice keeps the step open, announces the existing localized error and focuses the first option.

This pilot does not add a production route, Web Components, WebMCP, the SDK stylesheet, persistence, network I/O, or any account behavior. The avatar picker and legacy CRA app retain their existing controls.
