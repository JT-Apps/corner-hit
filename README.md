# Corner Hit

The BUSY logo bounces around your BUSY Bar, with the slow suspense of a DVD-era screensaver. Every so often it finally lands in a corner.

Turn the wheel clockwise for the regular BUSY badge and counterclockwise for the DVD-style BUSY wordmark. Press the wheel for rainbow. Press Start to show a dim clock or Back to exit. The first launch shows the DVD-style wordmark in white on black, and your choices carry across launches.

Both 26×9 styles follow the same path when you switch. The logo glides in half-pixel steps in both directions and reflects off the edges. Every run takes a different amount of time before the exact corner LED lights and the logo bounces away.

```sh
npm ci
npm test
npm run build
npm run app:install
npm run app:run
```

For the official emulator, append `-- --addr 127.0.0.1:8640` to install and run. See [the artwork notes](ARTWORK.md) for third-party marks and publication status.
