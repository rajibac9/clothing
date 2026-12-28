"""python scripts/photos/test_own.py: what each photo mistake is told (no model, no network)."""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
import own


def photo(tall=1800, wall=(225, 226, 224), shift=0, right=0, rail=False):
    """Sharp woven cloth with folds, a rectangle on a plain wall, and its mask."""
    H, W = 2400, 1800
    rng = np.random.default_rng(1)
    rgb = np.full((H, W, 3), wall, np.float32) + rng.normal(0, 1.5, (H, W, 1))
    mask = np.zeros((H, W), np.float32)
    y, x, w = 200 + shift, 500, 800
    mask[y : y + tall, x : x + w] = 1
    if rail:
        mask[y - 40 : y, :] = 1
    folds = 25 * np.sin(np.arange(W) / 40)[None, :, None]
    cloth = 90 + folds + rng.normal(0, 14, (H, W, 1)) + np.linspace(0, right, W)[None, :, None]
    rgb = np.where(mask[..., None] > 0, cloth, rgb)
    return np.clip(rgb, 0, 255).astype(np.uint8), mask


class Check(unittest.TestCase):
    def says(self, words, rgb, mask, again):
        a, b = own.check(rgb, mask)
        self.assertTrue(any(words in x for x in (a if again else b)), (a, b))

    def test_good(self):
        self.assertEqual(own.check(*photo()), ([], []))

    def test_the_rail_may_leave_the_photo(self):
        self.assertEqual(own.check(*photo(rail=True)), ([], []))

    def test_cut_off(self):
        self.says("at the bottom", *photo(shift=600), True)

    def test_small(self):
        self.says("only 700 pixels", *photo(tall=700), True)
        self.says("1200 pixels tall", *photo(tall=1200), False)

    def test_blurred(self):
        rgb, mask = photo()
        self.says("blurred", cv2.GaussianBlur(rgb, (0, 0), 6), mask, True)

    def test_lamp_light(self):
        self.says("yellow", *photo(wall=(236, 205, 150)), False)

    def test_light_from_the_right(self):
        self.says("from the right", *photo(right=220), False)

    def test_nothing_there(self):
        rgb, mask = photo()
        self.says("no garment", rgb, mask * 0, True)

    def test_shoes_are_measured_across(self):
        rgb, mask = photo(tall=500)
        low, on = rgb.copy(), np.zeros_like(mask)
        on[1200:1700, 100:1700] = 1  # 1600 wide, 500 tall: plenty for shoes, far too small for a coat
        rng = np.random.default_rng(2)
        low[1200:1700, 100:1700] = np.clip(90 + rng.normal(0, 14, (500, 1600, 1)), 0, 255)
        self.assertEqual(own.check(low, on, True), ([], []))
        self.says("only 500 pixels tall", low, on, True)
        a, _ = own.check(rgb, mask * 0, True)
        self.assertIn("plain sheet", a[0])

    def test_names(self):
        self.assertEqual(own.slug_of("Red check jacket (S26)"), "red-check-jacket-s26")
        self.assertEqual(own.slug_of("दौरा"), "piece")


if __name__ == "__main__":
    unittest.main()
