# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
import unittest

from browser.theme import KUYTU_STYLESHEET, new_tab_html


class NewTabThemeTests(unittest.TestCase):
    def test_stylesheet_contains_dark_kuytu_palette(self):
        self.assertIn("#101311", KUYTU_STYLESHEET)
        self.assertIn("#477b58", KUYTU_STYLESHEET)

    def test_new_tab_embeds_selected_search_template(self):
        page = new_tab_html("https://www.google.com/search?q={query}")
        self.assertIn("KUYTU", page)
        self.assertIn("https://www.google.com/search?q={query}", page)
        self.assertNotIn("__SEARCH_TEMPLATE__", page)

    def test_new_tab_is_self_contained(self):
        page = new_tab_html("https://html.duckduckgo.com/html/?q={query}")
        self.assertIn("Daha sakin bir web", page)
        self.assertIn("GitHub", page)
        self.assertNotIn("<script src=", page)
        self.assertNotIn("<link rel=\"stylesheet\"", page)


if __name__ == "__main__":
    unittest.main()
