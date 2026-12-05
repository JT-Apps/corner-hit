# Corner Hit

**It does hit the corner. You just never know when.**

[Watch a near miss and a real hit at regular speed](demo/corner-hit.mp4).

Turn the wheel clockwise for the regular BUSY badge and counterclockwise for the DVD-style BUSY wordmark. Press the wheel for rainbow. Tap Start for the dim front clock and the rear clock with the last hit. Hold Start for a silent five-minute timer on the rear screen. Hold again to cancel or dismiss Done. Back exits. The first launch shows the DVD-style wordmark in white on black.

Both 30×10 styles follow the same path when you switch. The logo glides in horizontal half-pixel steps and reflects off the edges. Every run takes a different amount of time before the three-LED mark lights at a real hit. The rear clock remembers the location and time of the most recent hit. The timer resumes from its original end time when you reopen the app.

```sh
npm ci
npm test
npm run build
npm run app:install
npm run app:run
```

For the official emulator, append `-- --addr 127.0.0.1:8640` to install and run. See [the artwork notes](ARTWORK.md) for third-party marks and publication status.
