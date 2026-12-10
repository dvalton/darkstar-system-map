# Changelog

## 1.1.0

- **Contacts in the dossiers look as they do in the Contact Index.** With Campaign Setting 1.9, a site's dossier lists the Contact Index's own cards: status (missing with a dashed amber ring, deceased in grey with the name struck through, detained, compromised, turned), attitude, faction, trust. A click opens the Contact Index on that contact. The dead come last.
- **Who is where:** a site's dossier now shows the contacts at that site ("Contacts here") and, separately, those elsewhere on the same world at no known site. Before, every contact on the world appeared at every one of its sites.
- **Faces on the map** carry the status too (grey with a slash, dashed amber ring…), and their names on hover say it.
- Fix: a world dossier lists contacts at its sites as well as those on the world itself.

## 1.0.2

- **Fix: the GM saw planets and moons but none of the setting's sites.** On a world's first run, the map could create its GM list twice at the same moment; after a reload it picked the empty copy. The map now creates it once, picks the copy that holds the sites (the most recently saved) and, if the GM's list ever comes back empty, restores the setting's sites. Players were not affected.

## 1.0.1

- **The threat isn't named before an exact date.** With no forecast or with an arrival window, the map calls it an **Unknown incoming object** (label, dossier, session opening). It becomes the **Stranglet** only once the GM publishes an exact date on the Solar Line, as on the strip.

## 1.0.0

The finished map.

- **English only.** The Portuguese translation is gone: everything appears in English for everyone, whatever language each player's Foundry uses. Text follows international English spelling.
- **Session opening.** A GM button (and `api.opening()`) plays about 20 seconds on every map, full screen: title card with the campaign date, the whole system with the threat if a forecast is published, a flight to the party's world and site, and a soft tone at the start and on arrival. Click or Esc skips it. Players only see what they may see.
- **Auto quality that watches the frame rate.** "Auto" now steps down a level when the map runs under 30 frames per second, and remembers where it settled on each computer. The quality button cycles Auto, Low, Medium and High and is saved.
- **Site drawings and images.** Every dossier opens on a technical drawing of the site's kind (13 kinds), or on the GM's own image chosen in the site editor with Foundry's file browser. Existing worlds get the kinds automatically.
- Tidier top bar in smaller windows.

## 0.2.0

Integrations with the Darkstar Solar Line and the Contact Index.

- **Threat layer.** The stranglet's approach, as the party knows it from the Solar Line: the approach line with no forecast, the arrival window with a forecast, the countdown with an exact date and, when the Solar Line discloses its distance, the stranglet itself crossing the system in the final hours ("Final hours" in its dossier). After impact it leaves the map. It reads only the forecast published to the party, never the GM's private schedule, and players see nothing while the GM hides the Solar Line strip. Updates live when the GM publishes.
- **Field kit.** The Solar Line's ☰ menu opens Astrogation (Solar Line 3.5.0).
- **API for other modules and macros:** `lag(from, to, date)`, `travel(from, to, g, date)` and `measure(from, to, { tool })`. The Contact Index uses them for exact signal delay and "View on map"; the Photon Clock for exact orbits.
- **Helios O'Neill Habitat** (renamed from Helious): the megalopolis between Earth and Mars that hosts The Expansion Files. The old DSC "Helios Habitat" at Venus is gone. Existing worlds are migrated automatically (sites, party position).
- Distances under the date display round to the nearest minute.

## 0.1.1

- Packaging fix: the 0.1.0 release built no installable zip. Same features as 0.1.0.

## 0.1.0

First release: **Astrogation**, the 3D map of the Solar System for the Darkstar campaign.

- The Solar System on the world's date (JPL elements), narrative and true scale, belts, rings and the major moons.
- 36 setting sites with dossiers; contacts shown where the Contact Index places them, updated live.
- Light ruler, flip-and-burn route planner, trade routes, faction colours.
- GM: site editor with hidden and signal-only sites, move party, apply trip (advances the world clock), show to all,
  session markers. Players receive a published copy without GM secrets.
- Shares the party's position with the Darkstar Campaign Setting 1.6.0.
- English and Brazilian Portuguese.
