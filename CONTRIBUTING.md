# Contributing to ToneGuide

Start with the [setup and test instructions](README.md#local-development). Please read the [code of conduct](CODE_OF_CONDUCT.md).

1. Open an issue with the workflow you want to improve. For a bug, include the browser, viewport and steps using one of the samples.
2. Fork the repo and make a short-lived branch. Keep changes focused. Preserve local processing, relative asset paths and the ability to work offline.
3. Add a deterministic Vitest case for pixel or settings changes. Add a Playwright regression test for interactions. Check touch, keyboard, portrait and landscape.
4. Run `npm run format`, `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e`.
5. In your pull request, describe the user-visible change, tests and any remaining limitations. Include before and after screenshots for visual changes, using bundled samples.

Keep private references, tokens and test recordings out of Git. Use artwork you can redistribute. Contributions are accepted under the MIT licence.
