# RICH demos (demo.therichagency.com)

Private client demos, served by GitHub Pages. Each demo lives in its own folder:

- `innovationcity/` -> https://demo.therichagency.com/innovationcity/

All pages carry `noindex`, and `robots.txt` blocks crawlers. The site root shows no list of demos.

## Adding the Innovation City dashboard

1. Build the dashboard as static files (an `index.html` plus any `css`, `js`, images or data files).
2. Put them in the `innovationcity/` folder, so the dashboard's main file is `innovationcity/index.html` (replace the holding page).
3. Keep links relative (for example `app.js`, not `/app.js`), because the site sits under `/innovationcity/`.
4. Commit to `main`. GitHub rebuilds the site in a minute or two.

If you build with React or Vite, set the base path to `/innovationcity/` and copy the contents of the `dist` folder into `innovationcity/`.

## Adding another demo

Create a new folder (for example `clientname/`) with its own `index.html`. It goes live at `demo.therichagency.com/clientname/`. Use `../assets/rich-logo.svg` for the RICH logo.
