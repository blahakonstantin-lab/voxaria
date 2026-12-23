# Voxaria

Ein eigenes Voxel-Sandkastenspiel für den Browser – im Stil von Minecraft, aber mit eigener Welt,
eigenen Kreaturen, eigener Grafik und eigenen Klängen. Alles läuft im Browser, ohne Installation.

## ▶ Jetzt spielen: https://blahakonstantin-lab.github.io/voxaria/

Kommt dort **404**? Dann ist die Webseite noch nicht eingeschaltet, siehe [ganz unten](#webseite-einschalten-einmalig-für-den-besitzer).
Bis dahin kannst du das Spiel [herunterladen](#auf-dem-laptop-installieren-lokal).

**Anleitung:** [Laptop im Browser](#auf-dem-laptop-im-browser) ·
[Handy und Tablet](#auf-dem-handy-oder-tablet) ·
[Auf dem Laptop installieren](#auf-dem-laptop-installieren-lokal) ·
[Online mit Freunden](#online-mit-freunden-spielen) ·
[Wenn etwas nicht klappt](#wenn-etwas-nicht-klappt)

## Auf dem Laptop im Browser

1. Öffne https://blahakonstantin-lab.github.io/voxaria/ in einem aktuellen **Chrome, Edge oder Firefox**.
2. Klicke auf **Neue Welt**, wähle *Überleben* oder *Kreativ* und dann **Welt erschaffen**.
3. Klicke ins Bild. Jetzt schaust du dich mit der Maus um. **Esc** öffnet die Pause.

| Aktion | Taste |
| --- | --- |
| Laufen / Sprinten | **W A S D** / **Strg** |
| Springen | **Leertaste** (im Kreativmodus zweimal: fliegen) |
| Ducken, beim Fliegen sinken | **Umschalt** |
| Abbauen / Bauen und Benutzen | **linke** / **rechte Maustaste** |
| Gegenstand wählen | **1–9** oder **Mausrad** |
| Inventar und Herstellen | **E** |
| Chat | **T** |
| Shader an und aus | **F4** |

Alle Tasten und die Controller-Belegung stehen im Spiel unter **Steuerung**.

## Auf dem Handy oder Tablet

1. Öffne https://blahakonstantin-lab.github.io/voxaria/ in **Chrome** (Android) oder **Safari** (iPhone, iPad).
2. Dreh das Handy **quer**, dann siehst du mehr.
3. Tippe auf **Neue Welt** und dann auf **Welt erschaffen**.

| Aktion | Auf dem Touchscreen |
| --- | --- |
| Laufen / Sprinten | **Joystick** links / ganz nach außen ziehen |
| Umschauen | über das Bild **wischen** |
| Abbauen | **Abbau** gedrückt halten |
| Bauen und Benutzen | kurz ins Bild **tippen** oder **Setzen** |
| Springen / Ducken | **Sprung** / **Ducken** |
| Inventar / Pause | **Taschen** / **Menü** |
| Fliegen (Kreativmodus) | **Flug** |

**Als App im Vollbild:** Auf Android in Chrome auf **⋮** und **Zum Startbildschirm hinzufügen** tippen, auf dem
iPhone in Safari auf das **Teilen**-Symbol und **Zum Home-Bildschirm**.

**Es ruckelt?** Menü → Einstellungen: *Sichtweite* und *Auflösung* kleiner stellen, *Shader* ausschalten.

## Auf dem Laptop installieren (lokal)

Du brauchst kein Extra-Programm, nur einen Browser (Chrome, Edge oder Firefox).

1. **Herunterladen:** [voxaria-main.zip](https://github.com/blahakonstantin-lab/voxaria/archive/refs/heads/main.zip)
   (oder oben auf den grünen Knopf **Code** → **Download ZIP**).
2. **Entpacken:** Windows: Rechtsklick auf das ZIP → **Alle extrahieren …** → **Extrahieren**. Mac: Doppelklick auf das ZIP.
   Das Spiel nicht direkt im ZIP öffnen, sonst fehlen Dateien.
3. **Starten:** Im entpackten Ordner auf **index.html** doppelklicken (unter Windows heißt sie oft nur *index* und hat
   das Symbol deines Browsers). Das Spiel öffnet sich im Browser.

- Öffnet sich der falsche Browser? Rechtsklick auf *index.html* → **Öffnen mit** → Chrome, Edge oder Firefox.
- Allein spielen geht ohne Internet. Für online braucht der Laptop Internet.
- **Neue Version holen:** ZIP neu laden und in denselben Ordner entpacken (Dateien ersetzen). Deine Welten bleiben
  im Browser gespeichert.

## Online mit Freunden spielen

Webseite und heruntergeladenes Spiel passen zusammen, Handy und Laptop auch.

**Einer eröffnet die Welt:**

1. Welt starten, dann **Esc** (Handy: **Menü**) → **Online spielen** → **Welt online öffnen**.
2. Den **Spiel-Code** an die Freunde schicken, oder auf **Einladungslink kopieren** drücken und den Link schicken.

**Die Freunde machen mit:**

1. Den Link öffnen, oder das Spiel starten und im Hauptmenü auf **Mehrspieler** gehen.
2. Name und Farbe wählen, den Code eingeben, **Beitreten**.

Gut zu wissen:

- Wer die Welt eröffnet hat, muss im Spiel bleiben und den Tab offen lassen. Nur bei ihm wird die Welt gespeichert.
- Gib den Code nur Leuten, die du kennst. Eure Browser verbinden sich direkt miteinander (WebRTC mit
  [PeerJS](https://peerjs.com)); zum Finden hilft der kostenlose PeerJS-Vermittlungsserver.
- Die Version auf claude.ai benutzt einen eigenen Raum. Dort könnt ihr nur mit anderen spielen, die auch dort sind.

## Wenn etwas nicht klappt

| Problem | Lösung |
| --- | --- |
| **404 / „Site not found“** | Die Webseite ist noch nicht [eingeschaltet](#webseite-einschalten-einmalig-für-den-besitzer), oder sie wird gerade gebaut: zwei Minuten warten, neu laden. |
| **Man sieht nur Programmtext** | Du hast eine Datei auf GitHub angeklickt. Nimm den Spiel-Link ganz oben. |
| **„Es fehlen Spieldateien“** | Das ZIP ist noch nicht entpackt, siehe [Schritt 2](#auf-dem-laptop-installieren-lokal). |
| **„Kein WebGL2“** | Browser aktualisieren und die Grafikbeschleunigung einschalten (Chrome und Edge: Einstellungen → System). |
| **„Kein offenes Spiel mit diesem Code“** | Code vergleichen. Der Gastgeber muss noch im Spiel sein. |
| **Verbinden klappt nicht** | Schul- und Firmennetze sperren das oft. Probiert es zu Hause oder über einen Handy-Hotspot. |
| **Meine Welt ist weg** | Welten liegen in genau dem Browser, in dem du gespielt hast. Handy, Laptop, Webseite und die heruntergeladene Version haben eigene Welten. Im privaten Fenster wird nichts behalten. |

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

## Entwicklermodus

Im Hauptmenü gibt es ein Feld für den Entwicklercode. Mit dem richtigen Code gibt es Extra-Werkzeuge
(Taste **F9** oder Pause → „Entwickler-Werkzeuge“): Geistermodus, Unverwundbarkeit, Röntgenblick,
Sofort-Abbauen, Supersprung, Tempo, Zeit und Wetter, Kreaturen rufen, Reisen in jedes Gebiet sowie
Blitzstab, Weltenformer und Kraterstab.

Hinweis: Der Code wird nur im Browser geprüft (gespeichert ist nur ein Prüfwert, nicht der Code selbst).
Das ist ein Spaß-Schloss, kein echter Schutz.

## Webseite einschalten (einmalig, für den Besitzer)

Das kann nur, wem das Repo gehört:

1. [Settings → Pages](https://github.com/blahakonstantin-lab/voxaria/settings/pages) öffnen (bei GitHub angemeldet, im Browser).
2. Unter *Build and deployment* bei **Source** *Deploy from a branch* lassen.
3. Bei **Branch** von *None* auf **main** stellen, daneben **/ (root)**, dann **Save**.
4. Ein bis zwei Minuten warten. Dann steht oben *Your site is live at …*, und der Spiel-Link funktioniert.

## Technik

Reines JavaScript mit WebGL 2 – ohne Build-Schritt, ohne Tondateien. Texturen, Modelle, Klänge
und Musik werden beim Start erzeugt, nur das App-Symbol ist ein Bild.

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
