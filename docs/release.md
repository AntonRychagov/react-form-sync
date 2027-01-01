# Release checklist

1. Match the package version, demo labels, changelog, download URLs and repository metadata. Verify the intended registry account with `npm whoami`. Recheck package ownership before publishing.
2. From a clean checkout use Node.js 24. Run `npm ci`, `npm audit` and `npm run check`. Review the React 18 and 19 CI jobs.
3. Run `npm pack`. Install the tarball in a consumer and run `npm publish ./react-form-sync-0.1.0.tgz --dry-run --access public` for this candidate. Confirm the file list and package name.
4. Only for an approved release, publish the reviewed tarball from an authorized npm account with two-factor authentication or trusted publishing. Keep credentials outside the repository. Record the registry URL and integrity value, tag that exact source and publish release notes.
5. Verify the published version in a clean consumer. Update the install command, demo and feedback template with the published version.

The CI workflow runs checks only. The package has no install hooks. The demo and examples are distributed as source separately from the npm package.
