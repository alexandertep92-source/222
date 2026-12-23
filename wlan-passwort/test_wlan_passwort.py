import unittest
from unittest.mock import patch

import wlan_passwort as w

XML = """<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
<name>Büro &amp; Co</name><MSM><security>{}</security></MSM></WLANProfile>"""
KEY = "<sharedKey><protected>{}</protected><keyMaterial>geheim&lt;1</keyMaterial></sharedKey>"


class Tests(unittest.TestCase):
    def test_windows_xml(self):
        klar = XML.format(KEY.format("false")).encode()
        self.assertEqual(w.parse_windows_xml(klar), ("Büro & Co", "geheim<1", False))
        self.assertEqual(w.parse_windows_xml(XML.format("").encode()), ("Büro & Co", None, False))

    def test_windows_ohne_admin(self):
        with patch.object(w, "windows_profile", return_value=[("A", "01000", True)]):
            with self.assertRaisesRegex(w.Fehler, "Administrator"):
                w.windows_passwort("A")

    def test_mac_interface(self):
        text = "Hardware Port: Ethernet\nDevice: en0\n\nHardware Port: Wi-Fi\nDevice: en1\n"
        self.assertEqual(w.parse_mac_interface(text), "en1")

    def test_nmcli(self):
        text = "u1:802-11-wireless:Mein\\:Netz\nu2:802-3-ethernet:Kabel\n"
        self.assertEqual(w.parse_nmcli(text), {"Mein:Netz": "u1"})

    def test_linux_passwort(self):
        antworten = [(0, "u1:802-11-wireless:Heim\n", ""), (0, "pass:wort\n", "")]
        with patch.object(w, "run", side_effect=antworten):
            self.assertEqual(w.linux_passwort("Heim"), "pass:wort")


if __name__ == "__main__":
    unittest.main()
