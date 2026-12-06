# K40 Web

Neue Steuerungssoftware für K40-Laser mit **M2-Nano**-Controller (und M1, M, B2, B1, B, A) –
als Ersatz für K40 Whisperer, die auf aktuellen Macs nicht mehr läuft.

Läuft im Browser (**Google Chrome** oder Microsoft Edge) und spricht per **WebUSB** direkt mit dem Laser.
Keine Treiber, kein libusb, kein Inkscape, kein Python nötig.

## Starten

Doppelklick auf `start.command` (beim ersten Mal: Rechtsklick → Öffnen, wegen Gatekeeper).
Das Skript baut die App und öffnet sie in Chrome unter <http://localhost:4173>.

Oder im Terminal:

```bash
npm install
npm run dev        # Entwicklung: http://localhost:5173
```

## Als Mac-App (ohne Chrome)

K40 Web lässt sich als eigenständige macOS-App bauen (Electron, enthält ein eigenes Chromium mit WebUSB):

```bash
npm install
npm run app            # erzeugt release/K40 Web-darwin-arm64/K40 Web.app
```

Die App nach `/Programme` ziehen und starten. „Laser verbinden“ nimmt den K40 (1a86:5512) direkt –
ohne Auswahldialog; andere USB-Geräte sind für die App gesperrt. Für Intel-Macs: `npm run build && node tools/package-app.mjs x64`.

Die App ist nicht signiert. Selbst gebaut startet sie ohne Rückfrage; wurde sie heruntergeladen,
beim ersten Mal Rechtsklick → „Öffnen“ (oder `xattr -dr com.apple.quarantine "/Applications/K40 Web.app"`).
Das Icon entsteht aus `build/icon.svg` mit `npm run app:icon`.

## Bedienung

1. **Laser verbinden** → im Chrome-Dialog das Gerät „USB-EPP/I2C… CH341A“ (1a86:5512) wählen.
   Der Kopf fährt danach in die Ausgangsposition (oben links). Beim nächsten Start verbindet sich die App automatisch.
2. **Datei öffnen** oder per Drag & Drop: SVG, PNG, JPG. „Datei öffnen“ ersetzt die bisherige Datei,
   **＋ Datei** legt weitere Dateien zusätzlich auf den Arbeitsbereich.
   - Kontur **rot** (#FF0000) → Vektor-Schnitt
   - Kontur **blau** (#0000FF) → Vektor-Gravur
   - alles andere → Raster-Gravur (Schwarz/Weiß oder Graustufen per Dithering)
3. Objekte positionieren: anklicken und **mit der Maus ziehen**, oder Pfeiltasten/Jog-Pad.
   Ohne Auswahl (Esc oder Klick ins Leere) bewegen Pfeiltasten den ganzen Auftrag.
   Der Kopf fährt zur oberen linken Ecke des verschobenen Objekts; der Auftrag startet an der
   oberen linken Ecke aller Objekte (grünes Dreieck). Die Ecken-Knöpfe fahren den Auftrag ab.
4. Vorgänge anhaken, Geschwindigkeit (mm/s) und Durchgänge einstellen → **Start**.
   **Stopp** pausiert sofort und fragt dann: abbrechen (Not-Halt) oder fortsetzen.

### Formen

Links auf der Arbeitsfläche schwebt eine **Werkzeugpalette** (am Griff oben verschiebbar):
**Rechteck** (mit Eckenradius), **Kreis/Ellipse**, **Polylinie**, **Vieleck**, **Text**, **Rahmen** und **Testmuster**.
Ein Klick legt die Form an; ihre Parameter stehen in einem **Popover direkt neben dem ausgewählten
Objekt** – jeweils schneiden, gravieren oder (als Raster) füllen.

- **Polylinie** wird auf der Arbeitsfläche gezeichnet: Klicks setzen Punkte (Raster 0,5 mm,
  Alt = frei, Shift = Winkel in 15°-Schritten), Doppelklick oder Enter beendet, Klick auf den
  Startpunkt schließt sie, ⌫ nimmt den letzten Punkt zurück, Esc bricht ab. Danach lassen sich
  Breite/Höhe skalieren und die Punkte als Liste („x; y“ pro Zeile) exakt bearbeiten.
- **Text**: mehrzeilig, mit Schriftart, Fett, Höhe der Großbuchstaben (mm), Zeilenabstand,
  Laufweite und Ausrichtung. Mit *Verfügbare Breite* wird links/zentriert/rechts innerhalb eines
  festen Feldes ausgerichtet (nach der sichtbaren Tinte, z. B. Namen mittig auf gleich breiten
  Schildern); zu lange Zeilen werden auf Wunsch verkleinert. *Füllen* graviert die Buchstaben als Raster, *Gravieren/Schneiden*
  fährt ihren Umriss als Vektor ab. Mitgeliefert sind freie Schriften (Roboto, Lora, Dancing Script,
  Stardos Stencil – Schablonenschrift, ideal zum Ausschneiden –, Bebas Neue); eigene Schriften
  lassen sich als TTF/OTF/WOFF laden (gelten bis zum Neustart).
- **Rahmen** legt ein Schnitt-Rechteck mit einstellbarem Abstand um das ausgewählte Objekt
  (ohne Auswahl um alle) – z. B. um ein graviertes Teil direkt auszuschneiden. Der Rahmen
  wandert mit seinem Objekt mit und passt sich an, wenn die Datei neu geladen wird.
- **Testmuster**: eine Reihe Felder mit steigender Geschwindigkeit (gefüllt als Raster oder als
  Quadrat-Linien), beschriftet mit der jeweiligen Geschwindigkeit. Die Leistung stellt man am
  K40 am Poti ein.
- Die Karte „Objekte“ in der Seitenleiste listet alles auf dem Arbeitsbereich. Entfernen mit ×,
  dem Papierkorb im Popover oder der Entf-Taste.

### Verbindungsstatus

Der Punkt in der Karte „Laser“ zeigt den Zustand:
grau = nicht verbunden (Simulation), grün = verbunden, orange = Auftrag läuft,
rot = verbunden, aber der Controller antwortet nicht (z. B. Laser ausgeschaltet).
Im Leerlauf fragt die App alle 3 Sekunden den Status ab. Wird der Laser eingesteckt oder eingeschaltet,
verbindet sie sich automatisch neu (wenn er in Chrome schon einmal freigegeben wurde) – danach „Home“ drücken.

### Vorschau und Export

„Pfad-Simulation“ zeigt vorab genau die Wege, die an den Laser gehen (dekodiert aus den echten
Befehlsdaten) inkl. geschätzter Dauer. Ohne angeschlossenen Laser funktioniert alles außer dem Senden.
„EGV speichern“ erzeugt eine .EGV-Datei (kompatibel zu K40 Whisperer/LaserDRW).

## Technik

| Bereich | Datei |
|---|---|
| Speed-Codes (M2 u.a.) | `src/core/laserSpeed.ts` |
| EGV-Befehlserzeugung (Port von egv.py) | `src/core/egv.ts` |
| Schneidreihenfolge, Raster, Auftrag | `src/core/job.ts` |
| SVG-Pfade → Linienzüge | `src/core/pathFlatten.ts` |
| EGV-Simulator (Vorschau/Tests) | `src/core/egvSim.ts` |
| USB-Pakete + CRC | `src/usb/packets.ts` |
| WebUSB-Treiber | `src/usb/k40usb.ts` |
| SVG/Bild-Import, Raster-Rendering | `src/io/design.ts` |
| Oberfläche | `index.html`, `src/main.ts`, `src/ui/styles.css` |

### Tests

```bash
npm test
```

Die Golden-Tests vergleichen die erzeugten Laserbefehle **Byte für Byte** mit dem Original-Code
von K40 Whisperer (`../egv.py`, `../LaserSpeed.py`, `../nano_library.py`). Referenzdaten neu erzeugen:
`npm run golden`.

## Fehlersuche

- *„WebUSB nicht verfügbar“*: Safari/Firefox unterstützen kein WebUSB → Chrome oder Edge verwenden.
- *Gerät erscheint nicht im Auswahldialog*: USB-Kabel/Laser einschalten; ggf. installierten
  WCH-CH34x-Treiber entfernen, falls er das Gerät belegt.
- *„Zugriff verweigert“ beim Verbinden*: K40 Whisperer oder ein anderes Programm, das den Laser
  geöffnet hat, beenden.
- Maße stimmen nicht exakt → Einstellungen → Kalibrierung X/Y (z.B. 1,002).

Lizenz: GPL-3.0 (wie K40 Whisperer, von dem Protokoll-Code portiert wurde).
