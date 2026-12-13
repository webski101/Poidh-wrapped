'use client';

import { useEffect } from 'react';

/** Inside a Farcaster client, tell the host we're ready (hides the splash screen). Loads the SDK only there. */
export function MiniAppReady() {
  useEffect(() => {
    // Mini apps run in an iframe or a native webview; skip the SDK download for regular visitors.
    const embedded = window.parent !== window || 'ReactNativeWebView' in window;
    if (!embedded) return;
    import('@farcaster/miniapp-sdk')
      .then(async ({ sdk }) => {
        if (await sdk.isInMiniApp()) await sdk.actions.ready();
      })
      .catch(() => {});
  }, []);
  return null;
}
