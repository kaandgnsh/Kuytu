# Contribute to Kuytu

- **Bugs:** name your distribution, desktop, the version from Settings > About, the steps, and the first error in the terminal. Never paste cookies, tokens or private addresses.
- **Features:** open an issue first. Every feature needs a switch in Settings > Features and texts in Turkish and English.
- **Pull requests:** one topic each, code and comments in English, a small test for new logic. By sending one you put your change under the MPL-2.0.

## Tests

They need no Firefox build:

```bash
python3 -m unittest discover -s tests -p 'test_*.py'
for test in tests/*.js; do node "$test"; done
for test in tests/*.sh; do bash "$test"; done
shellcheck scripts/*.sh
python3 scripts/check-gecko-docs.py
```

A change in `gecko/` or `extension/` should also be tried in a real build (`bash scripts/gecko-build.sh`).
