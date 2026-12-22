# Emberwick

A top-down 3D roguelike that runs in the browser and is drawn with text characters.

The village hearth has gone cold, and its ember is nine floors down. The floors are generated fresh for every run, bosses wait on the third, sixth and ninth, and death ends the run. Pick from 24 relics and five weapons as you go, and spend the cinders you bring back on small lasting upgrades.

**Play it: https://emberwick-sooty.vercel.app**

## Controls

| Action | Keyboard and mouse | Phone |
| --- | --- | --- |
| Move | WASD or arrows | Drag with your left thumb |
| Attack | Left click or Space | Attack (hold to keep swinging) |
| Firebolt | Right click or F | Fire |
| Roll | Shift | Roll |
| Use or talk | E | Button that appears nearby |
| Potion | Q | Potion |

Character size, zoom, torch shadows and the balance between letters and 3D are under Options.

## Run it locally

There is no build step. Serve the folder and open it:

```
python -m http.server 8000
```

Then go to http://localhost:8000. three.js and the fonts load from a CDN, so you need to be online.

## Files

- `render.js`: lighting, textures and turning the scene into characters
- `models.js`: characters, creatures and scenery, all built in code
- `dungeon.js`: builds each floor from the run's seed
- `game.js`: rules, relics, combat, input and interface
