# Darkstar System Map — Astrogation

A 3D, animated map of the Solar System of 2526–2529 for the **Darkstar** campaign (Foundry VTT v14, Starfinder 2e).
Planets and moons move on their real orbits for the campaign date; every setting site sits where it belongs; the party's
position, light lag and travel times come from the same physics the table uses.

Requires the **Darkstar Campaign Setting** module (1.6.0 or later). Works alongside the **Darkstar Solar Line**.
The interface is in English for everyone, whatever language each player's Foundry uses.

![The session opening](docs/opening.webp)

## What it does

- **The system, on the right date.** Sun, eight planets, Ceres, Pluto and the major moons, placed from JPL's published
  orbital elements for the world's date (checked against a reference ephemeris to a fraction of a degree). Belts,
  Trojans, Hildas and the Kuiper belt. The map follows Foundry's world clock.
- **Two scales.** *Narrative* (default) compresses distances so every world fits on screen; *True scale* shows the
  emptiness. One button switches, with a smooth transition.
- **Setting sites.** 35 places of the setting (stations, habitats, settlements, Lagrange points, wrecks), each on its
  planet's surface, in orbit, at a Lagrange point or on its own solar orbit, with a dossier: position, light lag from
  the party, a sample burn, the brief, and the contacts there. Each dossier opens on a technical drawing of the
  site (station, ring, O'Neill cylinder, dome, tower, dish, shipyard, asteroid, wreck…) or on the GM's own image.
- **Contacts, live.** The map reads the Contact Index: each contact appears where their whereabouts say (a map site or
  a world), with their portrait. Dossiers show the Contact Index's own cards (status, attitude, trust), the dead last; a
  click opens the Contact Index. Change a contact's whereabouts and the open map follows at once. Players see only
  what the Contact Index shows them.
- **Light ruler.** One-way and round-trip signal delay between any two worlds or sites, drawn as a pulse of light.
- **Route planner.** Flip-and-burn (brachistochrone) trips to a moving target: travel time, flip point, arrival date,
  peak speed, Δv, the lag on arrival and a warning when the straight burn passes too close to the Sun. Liner, courier
  and military profiles, or any acceleration. Preview the trip, jump to the arrival, or depart now.
- **Trade routes and traffic**, faction colours and a legend.
- **Threat layer (with the Darkstar Solar Line).** The stranglet's approach as the party knows it: an approach line when there is no forecast, the arrival window with a forecast, the countdown with an exact date and, when the Solar Line discloses its distance, the stranglet crossing the system in its final hours. It leaves the map after impact. Only the forecast published to the party is read, never the GM's private schedule.

![A site dossier](docs/site-dossier.webp)

![The route planner](docs/route-planner.webp)

![The stranglet's final hours](docs/threat.webp)

## For the GM

- **Secrets stay secret.** Sites can be *revealed*, *signal* (players see only a position) or *hidden*. The GM's list
  lives in a GM-only world compendium; players receive a separate published copy without hidden sites or GM notes.
- **Site editor.** New site, edit, delete; anchor it to a surface point, an orbit, a Lagrange point, its own solar
  orbit or the terminator; preview live before saving.
- **Move party here**, **Apply trip** (moves the party and advances the world clock, after confirmation), **Show to
  all** (players' maps open on the same view; each player can turn the auto-open off), and quick **session markers**.
- **Session opening.** One button: every map opens full screen for about 20 seconds: a title card with the campaign
  date, the whole system (with the threat, if a forecast is published), then a flight to the party's world and site,
  with a soft tone at the start and on arrival (at Foundry's interface volume). Anyone can skip it with a click or Esc.
- **Site images.** In the site editor, pick a kind (which drawing the dossier shows) or an image of your own from
  Foundry's file browser; players see it on revealed sites.
- The party's position is shared with the Campaign Setting: the Contact Index's signal delay and tactical net follow
  when you move the party on the map, and vice versa.

## Opening it

The scene controls button, `Shift+M`, or a macro:

```js
game.modules.get("darkstar-system-map").api.open();
game.modules.get("darkstar-system-map").api.focus("mars-central-station"); // a site id or a body id
game.modules.get("darkstar-system-map").api.measure("earth", "helios-habitat", { tool: "ruler" }); // or "planner"
game.modules.get("darkstar-system-map").api.lag("luna-one", "mars");           // { seconds, au } at the world's date
game.modules.get("darkstar-system-map").api.travel("luna-one", "mars", 0.1);   // flip-and-burn at 0.1 g
game.modules.get("darkstar-system-map").api.opening();                         // GM: the session opening
```

With the Darkstar Solar Line, Astrogation is also in the field kit (☰ on the strip). In the Contact Index, a contact's whereabouts get a **View on map** link, and the Photon Clock uses the map's exact orbits.

## Settings

- **Map quality** (per computer): Auto, Low, Medium, High. Auto starts from the graphics card, then watches the frame
  rate and steps down a level if the map runs under 30 frames per second, remembering the level on that computer.
  The quality button in the map's corner cycles Auto, Low, Medium and High.
- **Open when the GM shows the map** (per computer).
- **Starting scale** (world): Narrative or True scale.

## Credits

Planet textures: [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0. Terraformed Mars: campaign
art by the GM. Moons, belts and effects are procedural. Orbital elements: JPL Solar System Dynamics (public domain).
Rendering: three.js (MIT). See LICENSE.
