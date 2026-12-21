# Karthago

Persönliche, modulare Organisation für den Haushalt.

> Früher Stand. Die Wohnung zeigt und schaltet die Geräte aus der eigenen `home.json`; die übrigen Module speichern ihre Daten in der App.

## Einrichten

1. Unter **Konfiguration** ein Passwort mit mindestens 8 Zeichen eintragen und speichern.
2. Die App starten und **Weboberfläche öffnen**, oder `http://<Adresse von Home Assistant>:8070` aufrufen. Der Port lässt sich unter **Konfiguration → Netzwerk** ändern.
3. Mit dem Passwort anmelden. Die Anmeldung gilt 30 Tage pro Gerät. Abmelden geht unter **Profil**.

Nach fünf falschen Passwörtern muss man warten, zuerst 30 Sekunden, danach jeweils doppelt so lange.

## Eigene Wohnung

Ohne eigene Dateien zeigt Karthago eine erfundene Beispielwohnung. Für die eigene Wohnung `home.json` und optional `model.glb` in den Ordner dieser App unter `app_configs` (früher `addon_configs`) kopieren, zum Beispiel über Samba. Der Ordnername endet auf `_karthago`. Danach die Seite neu laden, ein Neustart ist nicht nötig.

## Smart Home

Die App spricht über den Supervisor mit Home Assistant, ein eigenes Token ist nicht nötig. Sie liest nur die Geräte, die in `home.json` stehen, und kann nur Lichter, Szenen, Heizungen, Saugroboter und die eingetragenen Schalter bedienen. Ohne eigene `home.json` zeigt die Wohnung erfundene Werte und das Schild „Demo“.

## Sicherheit

Karthago spricht nur HTTP. Im Heimnetz und über Tailscale ist die Verbindung trotzdem geschützt, weil Tailscale sie verschlüsselt. Über Tailscale Serve gibt es zusätzlich HTTPS. Karthago nicht direkt ins Internet freigeben, auch nicht über Tailscale Funnel.
