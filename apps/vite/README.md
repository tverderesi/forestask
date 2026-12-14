# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type aware lint rules:

- Configure the top-level `parserOptions` property like this:

```js
export default {
  // other rules...
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    project: ['./tsconfig.json', './tsconfig.node.json'],
    tsconfigRootDir: __dirname,
  },
}
```

- Replace `plugin:@typescript-eslint/recommended` to `plugin:@typescript-eslint/recommended-type-checked` or `plugin:@typescript-eslint/strict-type-checked`
- Optionally add `plugin:@typescript-eslint/stylistic-type-checked`
- Install [eslint-plugin-react](https://github.com/jsx-eslint/eslint-plugin-react) and add `plugin:react/recommended` & `plugin:react/jsx-runtime` to the `extends` list

## Shared components

Forestask uses the checked-in [Tessellate](https://github.com/tverderesi/tessellate)
tarball from `vendor/`. The Vite app owns its DaisyUI 4 classes and theme.
The native Button, Select and Disclosure come from the package's `button`,
`select` and `disclosure` exports. The local Button adapter owns DaisyUI
variants, preserves the HTML default submit behavior, and retains Radix Slot
for `asChild` links. Enrollment uses the shared `field` export for its
accessible name input and `stepper` for its non-interactive setup steps.
The public demo uses `pagination` for previous/next controls and the live
page position. The assignment/editor and practice fixtures use shared native
`input` and `checkbox`; the grove uses `progress`. Forestask owns state,
labels, artwork, and layout.
No Tessellate styles or DaisyUI 5 recipe are imported.

To update the package, replace the pinned tarball with a tested Tessellate build
and update the Vite dependency and root pnpm 8 lockfile together. Verify
`/demo` filters, assignment instructions, keyboard form submission, and the language chooser.
