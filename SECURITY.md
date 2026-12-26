# Security policy

Kuytu is in development and has had no independent security audit. Only the newest commit of `main` gets fixes.

## Report a weakness

Please do not open a public issue. Use **Security > Report a vulnerability** in this repository. Describe the version (`Settings > About`), the steps and what an attacker gains. Leave out cookies, passwords and data of other people.

Weaknesses in the engine itself belong to [Mozilla](https://www.mozilla.org/security/), those in an add-on to its makers.

## What counts

Of special interest: a page or tab that gets around its Tor or proxy route, data that crosses containers or workspaces, a page that reaches the pages, the add-on or the local service of Kuytu, and a security tool that acts outside the target list. The [threat model](docs/threat-model.md) names the known limits.
