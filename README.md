# Emberwick

A top-down 3D action RPG that runs in the browser and is drawn with text characters.

The village hearth has gone cold, and something under the old crypt took its ember. Explore the village, forest and crypt, fight goblins, wolves and skeletons, trade, level up, and bring the ember home.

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
- `game.js`: maps, quest, combat, input and interface
