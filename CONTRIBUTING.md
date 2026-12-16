# Contributing to Echoes

Contributions are welcome. Open an issue before anything substantial so we
don't duplicate work or disagree about direction after you've written it.

## Before opening a PR

Run `bun run lint`. Because CI uses `bun install --frozen-lockfile`, commit
`bun.lock` alongside any dependency change.

See the README for local setup, and `docs/` for prebuild and local-build notes.

## Contribution terms

Echoes is source-available under the [PolyForm Noncommercial
License](LICENSE), not an open-source license, and it may be offered
commercially in the future. For that to be possible, every contribution has
to come with rights broad enough to relicense it — otherwise a single merged
PR would permanently block a paid version, including for the contributors who
wanted one.

**By submitting a pull request, you agree that:**

1. You own the copyright in your contribution, or you have the right to
   submit it under these terms. If your employer has rights to work you
   produce, you have their permission to contribute.

2. You grant Zelda a perpetual, worldwide, non-exclusive, royalty-free,
   irrevocable license to use, reproduce, modify, publish, distribute,
   sublicense, and sell your contribution and derivative works of it, under
   any license terms, including commercial and proprietary terms.

3. You grant every recipient of the software a perpetual, worldwide,
   non-exclusive, royalty-free, irrevocable patent license covering your
   contribution, for any patent claims you can license that your
   contribution necessarily infringes.

4. You keep your own copyright in your contribution. This is a license, not
   an assignment — you remain free to use your own work however you like,
   elsewhere.

5. Your contribution is provided without warranty of any kind.

You do not sign anything. Opening a PR is the agreement. If you are not able
or willing to grant these rights, please open an issue describing the change
instead of a PR, and it can be implemented independently.

## Scope

Please don't submit changes that only reformat code, rename things to taste,
or swap a dependency for an equivalent one. Bug fixes, accessibility and
localization improvements, and platform-correctness fixes (iOS/Android native
behavior) are the most useful contributions.
