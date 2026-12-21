# Release rule (owner, 2026-12-21)

Every bug fixed in the web configurator is released at once, fully pushed:

1. Commit the fix.
2. Bump the patch version in package.json (and package-lock.json): `npm version patch --no-git-tag-version`.
3. `npm test`, `npm run lint`, `npm run build` (and the e2e tests touched) must pass.
4. Commit "vX.Y.Z", tag `vX.Y.Z`.
5. Push with `scripts/push-org.sh master` (organisation repo + private backup; the
   organisation repository keeps only master), then the tag to the backup:
   `git push humarobot vX.Y.Z`.

Several fixes found together may go into one release. Report in Chinese.
