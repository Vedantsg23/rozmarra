# Rozmarra

**[rozmarra-museum.vercel.app](https://rozmarra-museum.vercel.app)**: a small museum of everyday Indian things that you may touch.

<a href="https://rozmarra-museum.vercel.app"><img src="docs/walk.webp" alt="A walk along a painted wall, from room to room: a tiffin opens into four boxes of lunch, a pressure cooker whistles, a lattu spins, six diyas light up, a radio glows, and the light goes out." width="100%"></a>

Rozmarra (रोज़मर्रा) is Hindi for the everyday. Six things from Indian homes stand along one painted wall, from a quarter to seven in the morning to lights out. Scrolling walks you past them, and the clock between two rooms runs forward as you go by.

| | | |
|---|---|---|
| 6:45 am | **The sign** | It said "Do not touch" until somebody corrected it. Give it a push. |
| 7:30 am | **Tiffin** | Opens into rice, dal, okra and chapatis. Tap a box and it rings. |
| 1 pm | **Pressure cooker** | Light the stove and wait for the whistles. After three, the dal is ready. |
| 5 pm | **Lattu** | Flick it. It leans and circles as it slows down, and then it falls over. |
| 7 pm | **Diya** | Six clay lamps on a rangoli. As the saying goes, it is darkest under the lamp. |
| 10 pm | **Radio** | The six stations India had at independence, and Radio Ceylon. Drag the dial. |
| 11 pm | **Light switch** | The last one out switches off the light. |

## No models, no photos, no recordings

Everything on the wall is drawn and played by code while you look at it.

- **Shapes.** Most things are turned on a lathe: [`turn.ts`](src/room/turn.ts) spins a line around a middle, bends strips of steel and shapes handles. The rice is 2,400 grains.
- **Surfaces.** The mosaic counter, the walnut, the crocheted cloth and the chipped enamel are drawn on a canvas when the page opens.
- **One window per room.** The light shines through a drawing of the window's bars, with a tree moving behind it in two of the rooms. It comes from the right in the morning and from the left in the evening, because the wall faces south. Shadows are sharp where things touch and blur with distance.
- **Real reflections.** Each room is photographed from the middle of its counter. A photograph like that is only right from that one spot, so the shader follows every ray to the wall or counter it would really hit and looks that up instead. The polished counter is a second, upside-down view of the room, smeared more the further away things are. Both are in [`light.ts`](src/room/light.ts) and [`room.ts`](src/room/room.ts).
- **Lamps.** Each of the six flames lights the counter by itself, and every bowl throws a shadow for every flame.
- **Lettering.** The names of the rooms are painted on the plaster, so the sun and the bars of the window fall on them too.
- **Sound.** A struck box is five tones that don't agree with each other. The whistle is noise squeezed through narrow filters, with the weight rattling in it. Each radio station makes up its own music in a raga, and between stations there is static and that whine you get just before one comes in. It is all in [`sound.ts`](src/sound.ts).

## It should work for everyone

- Everything you can do with a finger also has a button, and the arrow keys walk along the wall.
- If your device asks for less motion, nothing starts by itself.
- Without 3D the page shows the same rooms as pictures, and it reads fine without scripts.
- The page is there after 10 KB of script. The 3D follows in another 185 KB, and the room you are in is built first.
- Pictures are only drawn when something moves, and a slow device gets fewer pixels instead of fewer pictures.

## Run it

```bash
npm install
npm run dev
```

`npm run build` makes the site, and `tools/stills.py` takes the pictures for browsers without 3D.

## Good to know

It is a design project, not a real museum. The dates come from Wikipedia: the [dabbawalas](https://en.wikipedia.org/wiki/Dabbawala), the [six stations](https://en.wikipedia.org/wiki/All_India_Radio), and the film songs that [Radio Ceylon](https://en.wikipedia.org/wiki/Radio_Ceylon) played when Indian stations wouldn't. Time runs faster in the cooker than in a real one, where you wait minutes for a whistle.

Built with [Three.js](https://threejs.org), TypeScript and Vite. The letters are [Rozha One](https://github.com/itfoundry/rozha) by Indian Type Foundry and [Mukta](https://github.com/EkType/Mukta) by Ek Type.
