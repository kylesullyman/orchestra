# Orchestra

Orchestra is my personal AI coding agent for the terminal. It is built on [pi](https://github.com/earendil-works/pi),
an open-source agent harness by Earendil Inc., and I am customizing it to fit how I work.

## What is different from pi

- Runs as `orchestra` and keeps its settings, logins and sessions in `~/.orchestra`, separate from a pi install.
- Shows its own logo, a computer with a face, in place of pi's.

This list grows as I add features. Everything else comes from pi. The commit history shows which changes are mine.

## Run from source

Requires Node.js 22.19 or newer, on Linux, macOS or WSL.

```bash
git clone https://github.com/kylesullyman/orchestra.git
cd orchestra
npm install --ignore-scripts
npm run build
./orchestra.sh
```

Then run `/login` to connect a model provider.

Orchestra has no built-in permission system: it runs with the permissions of the user who starts it. See
[containerization](packages/coding-agent/docs/containerization.md) for ways to sandbox it.

## Development

```bash
npm run check    # Lint, format and type check
./test.sh        # Run the tests; needs rg and fd on PATH
```

### Running tests

```bash
# One suite: coding-agent, durable, chord or other
./test.sh scripts/test-suite.sh coding-agent
```

Pi's own tests expect its original name, so the coding-agent test configuration sets `ORCHESTRA_TEST_UPSTREAM_NAMES=1`.
`packages/coding-agent/test/orchestra-name.test.ts` covers the Orchestra name.

The documentation in [packages/coding-agent/docs](packages/coding-agent/docs) is pi's. Where it says `pi` or `~/.pi`,
read `orchestra` or `~/.orchestra`.

## License

MIT, the same as pi. See [LICENSE](LICENSE). Pi is copyright (c) 2026 Earendil Inc.
