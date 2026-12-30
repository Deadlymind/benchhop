# [BenchHop](https://benchhop.deadlymind.com/)

Pick a starting point and the furthest you want to walk between rests. BenchHop looks for a loop from that path, with a mapped seat within reach on every stretch. It opens on a real example in Paris. Vienna and Amsterdam are in the map menu.

## Run

With Node.js installed, run `node tools/serve.mjs` from this folder and open [BenchHop on this computer](http://127.0.0.1:4409/). No build or dependencies are needed. The browser downloads all three example maps for offline use on the first visit.

- Tap a path to move the start. Use the arrow keys and Enter when the map has focus. Drag to move around. Pinch with two fingers to zoom, use the buttons or press + and −.
- Choose 100 to 800 m between rests and a total distance of 300 to 3,000 m. Try **Another walk** to see alternatives. Use **Print walk** for the fitted map and ordered list of stretches.
- **Use my location** needs browser permission and a secure origin such as HTTPS or loopback. The crosshair beside it accepts coordinates directly. The route begins on the nearest mapped walking path. The app shows any approach of 2 m or more separately.
- A dashed walk and a plus mean the proposed seat is needed. Copy the request for the town hall or print the proposal. Sometimes one bench cannot bridge the gaps or the paths do not form a suitable circuit. In that case try another start or distance.

- **Start walking** uses live position on your device to estimate the distance to the next bench along the route. Keep the screen on. Switching tabs stops tracking. Readings with reported uncertainty over 35 m or more than 24 m off the route do not show a distance. At crossings or on shared stretches the estimate can point to the wrong leg.
- **Save GPX** includes the track, seat detours, waypoints and a link back where it fits. **Copy walk link** puts the walk after the #. Anyone with the file or link can see the route. Example links restore the park and settings. Other links contain the route and seats themselves, without requesting the surrounding area. If a link is too large, use GPX. GPX, sharing and walking are disabled for a proposed seat until you choose a viable route.
- **Toilets and drinking water** lists the places marked in the loaded area. Select one to centre the map. Detours to facilities do not count towards the displayed distance. The example extracts have partial coverage. **Avoid steps and cobbles** additionally rules out mapped cobbled and very rough paths, marked steps and wheelchair exclusions. Unmarked hazards may remain.

## Limits

Seat positions, path access and distances are estimates. Maps can miss seats, show missing ones or put one on the other side of a barrier. Check your own route and conditions. This planner does not assess steps hidden in paths, slopes, surface quality, daylight, opening times or wheelchair access.

The planner follows connected OpenStreetMap footways, paths, pedestrian streets, living streets and tracks, plus explicitly walkable cycleways and bridleways. It excludes mapped steps, indoor ways, pedestrian areas without a route line and several access restrictions. It uses a flat local projection and connects seats within 6 m of a path. Mapped water lines, barriers and building edges block seat detours. Unmapped obstacles, relations and unmapped water remain possible. The straight trip from path to seat and back counts in the length. If a loop already fits within one stretch it can have zero stops.

The search compresses shape points into links, computes shortest distances home and explores closed walks. For large maps it tries different bearings around the start, with a bounded search for simple loops and shared entrances. A dynamic program chooses seats in route order, checking both ends of the walk. If necessary it tries one extra seat halfway along an overlong stretch. Results stay within 20% of the requested length. Both passes of any shared path and all seat detours count towards the 25% repeat limit. A search can miss a valid walk on a complex network.

## Two designs

[Classic](https://benchhop.deadlymind.com/?look=classic) and [new](https://benchhop.deadlymind.com/?look=new) use the same planner and saved places. The new map uses a blue route and square numbered stops. The theme follows your system until you choose light or dark. Both print the same fitted map. If a position watch, pending request, temporary Undo or unsaved walk is active, the design button opens another tab to keep this page intact.

The first visit stores both designs and all three sample areas for offline use. A second visit without a connection opens the last design. New places need internet access. Shared links from the new design open that design for the visit.

The preview uses Schibsted Grotesk under its [SIL Open Font License](fonts/schibsted-grotesk.OFL.txt).

## Languages and offline use

Both designs support English, French, Arabic, Turkish, Spanish, German, Italian, Portuguese, Dutch, Polish, Russian, Ukrainian, Hindi, Bengali, Indonesian, Vietnamese, Japanese, Korean, Simplified Chinese and Urdu. The globe changes language in place, including during a walk. An explicit `?lang=` choice takes priority over this browser’s saved preference, then its preferred languages and finally English. Shared walks omit the language so recipients can read them in their own.

The selected translation is fetched from this site and cached for offline use. An unavailable language falls back to English. Map labels supplied by OpenStreetMap retain their own spelling. In Arabic and Urdu the controls read right to left, with the map and coordinates kept in their usual orientation. The GPX notes, stop names, town-hall request, printout and missing page use the same language as the planner.

Run `node test/words.mjs` to check all 137 phrases per language, placeholders, line breaks, credits and plural forms. During packaging the runner creates both designs’ localised index and missing pages. The Caddy checks capture 320, 390 and 1440 px layouts for every language, with GPX, print and offline walking checks in Arabic, Japanese, Russian, German and Hindi.

## Proof

Run `node test/proof.mjs`. All fixtures are local. The small-network answers are checked by an independent exhaustive search over the uncompressed edges. The proof recalculates distances from geometry, verifies mapped stops, checks every returned leg and measures repeated ground. Each suggested seat is inserted into the fixture and the planner has to find the resulting walk.

- 20 small networks passed locally. Twelve had walks and eight needed one extra bench. All eight fixes worked.
- 52 outputs audited including alternatives, repaired networks and the regressions below. Maximum length error 20.00%, maximum repeated 25.00%, zero stretches over the chosen limit, including the first and last.
- A second Paris start (48.87972, 2.30747) with a 3,000 m wish found a valid loop from scratch at all seven limits checked, from 250 to 800 m. A separate 392 m loop with an 8 m bench detour still met the 400 m minimum after relaxing the rest limit.
- `node test/detours.mjs` checks a 396 m square with an optional 6 m round trip to a bench. The 402 m loop meets a 500 m request at rest limits of 100, 150, 200 and 800 m.
- Three saved parks passed. The table shows the first result in metres.

| Park | Wanted | Walk | Limit | Longest stretch | Repeated |
| --- | ---: | ---: | ---: | ---: | ---: |
| Parc Monceau, Paris | 900 | 900.0 | 200 | 196.7 | 3.0% |
| Stadtpark, Vienna | 1,200 | 1,200.9 | 200 | 199.7 | 5.1% |
| Oosterpark, Amsterdam | 1,000 | 982.1 | 250 | 237.5 | 3.6% |

Additional local checks cover 20 blocked bench detours, 5 unobstructed controls, 12 GPX tracks and corresponding links, including damaged links. The three park extracts contain no known drinking-water points, so the drinking-water check uses a saved synthetic fixture. The [next workflow](../../actions/workflows/check.yml) checks the planner, text, both designs and offline switching in three engines with Caddy. It publishes nothing.

The [Publish workflow](../../actions/workflows/publish.yml) runs the proof and Playwright checks in Chromium, Firefox and WebKit on pushes to main. It packages the static files as the `live` release after successful checks. The browser checks use saved replies, including a simulated 200 error page and fallback.

Not tested on a physical walk, a real phone outdoors or a paper printer. Check whether seats are present, accessible and usable, whether the approach is practical, and how the printed map compares with the actual path. Live service availability and worldwide map coverage are unverified.

## Map data and privacy

The map is rendered locally. There are no third-party tiles, analytics or accounts. The examples need no location. Only asking for a new area via location or coordinates sends a request. The Overpass query includes a box about 1.3 km across centred on coordinates rounded to 0.001°. The service sees that box and the requesting IP address. BenchHop tries the regional interpreter at `ovp.dresel.systems`, then `overpass.private.coffee` if the response is invalid or unavailable. Coverage can vary at regional borders. Maps near the poles or crossing the date line are unsupported.

Browser storage keeps the last start and settings and up to four nearby maps with their selected points. Reusing a saved area avoids another request. Use **Privacy & map data → Clear saved places** to forget them and request fresh data. Undo keeps a temporary copy only in the open tab until you leave or reload. Browsers can also evict saved data. Walking mode neither sends nor saves individual readings. Changing the design with the header button sets a shared Loadout cookie for one year. Switching back clears it.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The three JSON extracts in [data](data/) use that licence. Each records the original Overpass query, bounding box, source and database timestamp (28 December 2026 UTC). Unused tags and redundant way bounds were removed. No synthetic benches or paths were added to the park files.
