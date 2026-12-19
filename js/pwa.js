    // =========================================================================
    // INSTALL AS AN APP (PWA): lets a phone or computer add the dashboard to
    // its home screen, open it full screen without the browser bar, and open
    // it offline with the prices from the last time you were online.
    //
    // A PWA ("progressive web app") is a normal web page plus two files:
    //   manifest.webmanifest  the app's name, icon and colours, read by the
    //                         phone when you choose "Add to Home screen"
    //   sw.js                 the service worker, which keeps a copy of the
    //                         files so the app opens without internet
    //
    // Both only work on a real web address (https://, or http://localhost),
    // such as the GitHub Pages demo. Opened from disk (file://) this file does
    // nothing at all, so the dashboard works there exactly as before.
    // Loaded in <head>, before everything else; uses no other file.
    // =========================================================================
    (function () {
      if (!/^https?:$/.test(location.protocol)) return;
      // Added here instead of in the HTML: from disk the browser would report the manifest as an error.
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = "manifest.webmanifest";
      document.head.appendChild(link);
      if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
          navigator.serviceWorker.register("sw.js").catch(err => console.warn("Offline copy not available:", err.message));
        });
      }
    })();
