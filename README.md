# Dustline Rally

Open `index.html` in a browser to play. Edit a file in `src/`, then refresh to see the change.

`node build.mjs` joins everything into one shareable page, `dist/dustline-rally.html`.

| To change | Edit |
| --- | --- |
| Car stats, shapes and paint | `src/11_cars.js` |
| Trees, buildings, animals | `src/13_models.js` |
| Surface grip, track script commands | `src/20_tracks.js` |
| Stage layouts | `src/21_scripts.js` |
| Countries, colours, weather, stage names | `src/22_countries.js` |
| Reference times for medals and rivals | `src/23_pars.js` |
| Handling and collisions | `src/40_sim.js` |
| Camera, lighting, drawing | `src/50_render.js` |
| Sound | `src/60_audio.js` |
| Co-driver voice recording | `src/61_voice.js` |
| Prize money, medals, unlocks, saving | `src/65_career.js` |
| Menus and controls | `src/70_ui.js` |
| Look of the menus and HUD | `src/style.css` |

A new script needs a `<script>` line in `index.html`, in load order.
Progress is saved in the browser, separately from the online version.
Fonts load from Google Fonts; offline, fallback fonts are used.
