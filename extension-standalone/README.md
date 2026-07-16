# IPQS Standalone IP Checker

A zero-server Manifest V3 extension for checking the current proxy exit IP or a specified IP with the IPQualityScore IP Reputation API.

## What it removes

- No FastAPI
- No PostgreSQL
- No Docker
- No local background server
- No third-party npm dependencies

Chrome's Manifest V3 service worker starts only for extension events and is suspended while idle.

## Install

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click **Load unpacked**.
4. Select the `extension-standalone` directory.
5. Open the extension popup and save your IPQS API key.

The key is stored in `chrome.storage.local`. Do not distribute a browser profile or packaged extension containing your local extension data.

## Usage

- Leave the IP field empty to resolve the browser's current exit IP through `api.ipify.org`.
- Enter an IPv4 or IPv6 address to query that address directly.
- Normal checks use a seven-day local cache so repeated IPs do not consume another lookup.
- **Force refresh** bypasses the cache and normally consumes another IPQS credit.
- **View credits** calls the IPQS account endpoint.

## API behavior

The extension calls the official IP Reputation endpoint directly from its service worker. This removes the need for the original server but does not remove IPQS account limits or lookup credits.

## Test

```bash
node --test extension-standalone/lib.test.cjs
```

## Security

This mode is intended for private local use. The API key is not hardcoded into the source, but it remains readable to someone with access to the Chrome profile or extension storage.
