# GPS Logger

A single-page app that records your GPS position in the browser's localStorage and exports it as CSV.

The whole app, including its styles and script, is the single file `index.html`.

## Running

Browsers only share location with pages loaded over `https://` (or from `localhost` on the same device). Opening the file straight from a phone's storage, or over plain `http://` on your local network, will not get a GPS fix; the page shows "This page must be opened over https://" instead.
