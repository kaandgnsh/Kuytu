#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""CLI wrapper for the importable M0 preflight module."""
from m0_selfcheck import main

if __name__ == "__main__":
    raise SystemExit(main())
