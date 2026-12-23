import math, unittest
import staerke as s

class Tests(unittest.TestCase):
    def test_zeichenraum(self):
        self.assertEqual(s.zeichenraum("abc"), 26)
        self.assertEqual(s.zeichenraum("Abc1"), 62)
        self.assertEqual(s.zeichenraum("Abc1!"), 62 + s.SYMBOLE)
        self.assertEqual(s.zeichenraum("12345678"), 10)

    def test_entropie(self):
        self.assertAlmostEqual(s.entropie_bits("aaaa"), 4 * math.log2(26), places=5)
        self.assertEqual(s.entropie_bits(""), 0.0)

    def test_muster_erkennt_schwaechen(self):
        self.assertTrue(any("haeufigsten" in m for m in s.muster("12345678")))
        self.assertTrue(any("Ziffern" in m for m in s.muster("99887766")))
        self.assertTrue(any("Wort plus Zahl" in m for m in s.muster("sommer2024")))
        self.assertEqual(s.muster("x9#Kp2$mLq8@wR4T"), [])

    def test_zeit_text_skala(self):
        self.assertIn("Sekunden", s.zeit_text(0))
        self.assertIn("Jahren", s.zeit_text(math.log10(s.SEK_PRO_JAHR) + 3))
        self.assertTrue(s.zeit_text(300).startswith("10^"))

    def test_bewertung(self):
        self.assertEqual(s.bewertung(50, False)[0], "SEHR STARK")
        self.assertEqual(s.bewertung(-5, False)[0], "SEHR SCHWACH")
        self.assertEqual(s.bewertung(50, True)[0], "SEHR SCHWACH")  # Wortliste schlaegt alles

if __name__ == "__main__":
    unittest.main()
