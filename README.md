# Voxaria

Ein eigenes Voxel-Sandkastenspiel für den Browser – im Stil von Minecraft, aber mit eigener Welt,
eigenen Kreaturen, eigener Grafik und eigenen Klängen. Alles läuft im Browser, ohne Installation.

## Spielen

- **Im Browser:** https://blahakonstantin-lab.github.io/voxaria/
- **Lokal:** Im Ordner einen kleinen Webserver starten und die Seite öffnen, zum Beispiel
  ```bash
  python3 -m http.server 8000
  ```
  und dann `http://localhost:8000` im Browser öffnen.
- **Eigene Kopie auf GitHub Pages:** Unter *Settings → Pages* bei *Branch* den Zweig `main` mit dem
  Ordner `/ (root)` auswählen und speichern – nach ein bis zwei Minuten ist das Spiel unter
  `https://<name>.github.io/<repo>/` spielbar.

Welten werden im Browser gespeichert.

## Was drin ist

- Endlose Welt mit 13 Gebieten: Wiesen, Wälder, Kirschblütenhaine, Pilzland, Wüste, Vulkan, Gipfel, Meere …
- Höhlen mit Leuchtkristallen und Erzen, schwebende Himmelsinseln
- Überlebens- und Kreativmodus, Werkzeuge, Herstellen, Truhen und Öfen
- Raketenrucksack, Gleitschirm, Enterhaken, Plasmawerfer, Turbobohrer, Baustab, Sprengkristalle,
  Sprungpolster, Turboplatten und Sprungtore
- Kreaturen: Flauschlinge, Schattlinge und Himmelsrochen
- Tag und Nacht, Regen, Gewitter und Polarlichter
- **Shader** zum Ein- und Ausschalten (Taste **F4** oder Einstellungen): Schatten, Wasserspiegelung,
  Lichtstrahlen – in drei Qualitätsstufen
- Naturgeräusche (Vögel, Grillen, Eulen, Wellen, Wind, Tropfen in Höhlen) und Musik – alles im Browser erzeugt
- **Online-Mehrspieler** mit Spiel-Code
- **Gleiche Steuerung für alle:** Tastatur & Maus, Controller und Touchscreen können dieselben Aktionen
  (Übersicht im Spiel unter „Steuerung“)
- **Entwicklermodus** mit Code (Feld im Hauptmenü)

## Mehrspieler

1. Einer lädt seine Welt und öffnet sie: **Pause → „Online spielen“** (oder beim Erschaffen einer neuen
   Welt „Für Freunde online öffnen“ ankreuzen). Er bekommt einen Spiel-Code.
2. Die anderen wählen im Hauptmenü **„Mehrspieler“**, geben Namen, Farbe und den Code ein und treten bei.

Die Browser verbinden sich direkt miteinander (WebRTC mit [PeerJS](https://peerjs.com)); zum Finden der
Mitspieler wird der kostenlose PeerJS-Vermittlungsserver benutzt. Der Gastgeber muss im Spiel bleiben –
gespeichert wird nur seine Welt. Läuft das Spiel als Claude-Artefakt, wird stattdessen der Mehrspieler-Raum
der Seite benutzt.

## Entwicklermodus

Im Hauptmenü gibt es ein Feld für den Entwicklercode. Mit dem richtigen Code gibt es Extra-Werkzeuge
(Taste **F9** oder Pause → „Entwickler-Werkzeuge“): Geistermodus, Unverwundbarkeit, Röntgenblick,
Sofort-Abbauen, Supersprung, Tempo, Zeit und Wetter, Kreaturen rufen, Reisen in jedes Gebiet sowie
Blitzstab, Weltenformer und Kraterstab.

Hinweis: Der Code wird nur im Browser geprüft (gespeichert ist nur ein Prüfwert, nicht der Code selbst).
Das ist ein Spaß-Schloss, kein echter Schutz.

## Technik

Reines JavaScript mit WebGL 2 – ohne Build-Schritt, ohne Bilder- oder Tondateien (Texturen, Modelle,
Klänge und Musik werden beim Start erzeugt).

| Datei | Inhalt |
| --- | --- |
| `js/shared.js` | Blöcke, Gegenstände, gemeinsame Daten |
| `js/gen.js` | Weltgenerator (läuft in Web Workern) |
| `js/mesh.js` | Würfel-Meshes (läuft in Web Workern) |
| `js/world.js` | Chunks, Licht, Flüssigkeiten, Änderungen |
| `js/render.js` | WebGL-Renderer und Shader |
| `js/textures.js` | erzeugte Texturen und Symbole |
| `js/entities.js` | Kreaturen, Gegenstände, Sprengkristalle |
| `js/player.js` | Spielerbewegung |
| `js/items.js` | Rezepte und Inventar |
| `js/audio.js` | Klänge und Musik |
| `js/ui.js` | Menüs, Inventar, Anzeige |
| `js/net.js` | Online-Mehrspieler |
| `js/dev.js` | Entwicklermodus |
| `js/game.js` | Spielablauf |

## Fremdcode

`js/vendor/peerjs.min.js` – PeerJS 1.5.5, MIT-Lizenz, Copyright (c) 2015 Michelle Bu and Eric Zhang
(der Lizenztext steht am Anfang der Datei).
