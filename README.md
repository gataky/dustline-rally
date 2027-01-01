# Dustline Rally

## Play

```sh
git clone git@github.com:gataky/dustline-rally.git
cd dustline-rally
```

Open `index.html` in a browser. There is nothing to install or build.

## Seasons

Finish all seven rallies and the game can generate the next season: 21 new stages, with faster rivals up to season 5 and longer, twistier stages for a while after that. Cars and credits carry over. Every season stays in the game: open **Rallies > All seasons** to drive old ones again with their times and ghosts.

Season 1 is the stages in `src/21_scripts.js`. Later seasons are saved in the browser with the rest of the player's progress.

## Develop

Edit a file in `src/`, then refresh to see the change.

## Test without playing everything

Press **Dev** on the title or pause screen, or the `` ` `` key. The panel can finish a stage, a rally or a whole season, make the next season, let the robot drive, and add credits and cars. Your real progress is put aside before the first change, and **Restore** brings it back.

The panel is always there when running from `src/`. On the built page, add `#dev` to the address.

## Build

`node build.mjs` joins everything into one shareable page, `dist/dustline-rally.html`. It needs Node.js but no packages. `dist/` is generated, so it is not in git.

## Make new tracks

```sh
node tools/gen.js --country fi                       # six Finnish tracks to compare
open dist/tracks.html                                # their maps
node tools/gen.js --country fi --seed 12 --save fi1  # put track 12 in the game as fi1
```

Saving replaces that stage in `src/21_scripts.js` and its reference time in `src/23_pars.js`. `--length`, `--twisty`, `--jumps` and `--hairpins` shape the track; `--help` lists everything. After editing a stage by hand, `node tools/gen.js --retime fi1` updates its reference time.

## Make tracks by hand

`node tools/gen.js --help` shows how to generate tracks, compare their maps and put one in season 1. It uses the same generator as the game.

## Where things are

| To change | Edit |
| --- | --- |
| Car stats, shapes and paint | `src/11_cars.js` |
| Trees, buildings, animals | `src/13_models.js` |
| Surface grip, track script commands | `src/20_tracks.js` |
| Stage layouts | `src/21_scripts.js` |
| Countries, colours, weather, stage names | `src/22_countries.js` |
| Reference times for medals and rivals | `src/23_pars.js` |
| How tracks are generated | `src/24_gen.js` |
| Handling and collisions | `src/40_sim.js` |
| Camera, lighting, drawing | `src/50_render.js` |
| Sound | `src/60_audio.js` |
| Co-driver voice recording | `src/61_voice.js` |
| New seasons: difficulty, stage names, weather | `src/64_seasons.js` |
| Prize money, medals, unlocks, saving | `src/65_career.js` |
| Menus and controls | `src/70_ui.js` |
| Developer panel | `src/75_dev.js` |
| Look of the menus and HUD | `src/style.css` |

## Notes

A new script needs a `<script>` line in `index.html`, in load order.
Progress is saved in the browser, separately from the online version.
Fonts load from Google Fonts; offline, fallback fonts are used.
