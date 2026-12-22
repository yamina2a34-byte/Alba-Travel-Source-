# ALBA local assets
Versions: Tailwind CSS 3.4.17 (precompiled), Lucide 1.95.0 (ISC), Supabase JS 2.121.0 (MIT), Leaflet 1.9.4 (BSD-2-Clause), Bodoni Moda and Inter from Fontsource (OFL). License notices are included.
No executable CDN dependencies are needed to start ALBA. Map tiles, cloud synchronization, routes and forecast data still use the existing network services.
After editing HTML or JavaScript utility classes, regenerate Tailwind from the repository root:
```sh
npx tailwindcss@3.4.17 -c tailwind.config.cjs -i assets/tailwind.input.css -o assets/vendor/tailwind.css --minify
```
Increment the query version of edited shell assets and update the service worker manifest together.
