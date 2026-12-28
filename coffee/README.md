# Coffee page

`static/coffee` is a built copy of [Luxe](https://github.com/davidmarinangeli/Luxe) by David Marinangeli (MIT, see `static/coffee/LICENSE`), at commit 5018725, with `favourites.patch` applied: starred drinks come first, and the dashboard keeps the list.

To take a newer Luxe: clone it, `git apply favourites.patch`, then in `web/` run `npm ci`, `npm run strings`, `LUXE_BASE=/coffee/ npx vite build --target es2022 --outDir <here>/static/coffee`, delete `sw.js` and `gear.html`, and copy `LICENSE` in.
