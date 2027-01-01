# Contributing

Try [the demo](https://react-form-sync-lab.yanton.chatgpt.site/) or build a local copy. Reports from an independent root, a modal or an existing form library are especially useful.

## Reproduce an issue

1. Use dummy data. Include React and package versions, browser, expected behavior and actual behavior.
2. Specify placement (same tree, portal or separate roots), field names and interaction order. Mention any edit, retry or reset during a pending request.
3. Attach a minimal reproducible example if possible. Remove API keys, personal information and production payloads. Treat the issue as public.

## Contribute a change

Use Node.js 24 and npm. Run `npm ci`, `npm test` and `npm run demo`. Add a regression test for behavior changes. Before sending a pull request run `npm run check`. It validates source types, both module formats, the portable demo, the packed files and an offline consumer install. Keep generated output out of source control.

The shared store owns the submission lifecycle. Keep it independent of the DOM, React and global state. Add framework integrations as examples when they only compose public APIs. Contributions are licensed under MIT.
