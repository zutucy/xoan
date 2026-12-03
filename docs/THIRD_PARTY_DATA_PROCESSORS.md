# Third-Party Data Processors & External Embeds

Only services actually referenced or integrated in XOAN are listed below:

1. **Google Cloud Firestore (`firebase/firestore`)**
   - Purpose: Primary database for user profiles, invitations (HMAC-SHA-256 digested), video catalog, private library subcollections, watch statistics, moderation reports, audit logs, and legal registries.
2. **Firebase Authentication (`firebase/auth`)**
   - Purpose: Anonymous session authentication for invited members and Email/Password or Google sign-in for administrators.
3. **Google Cloud Storage & Cloud Transcoder (Optional)**
   - Purpose: Signed direct upload URLs (`createUploadIntent`) and HLS video transcoding when configured by the platform owner via environment variables.
4. **External Video Embed Providers**
   - Providers supported: YouTube (IFrame Player API), Vimeo, TikTok, Instagram, Facebook, or direct media URLs.
   - Note: Playing an embedded external video or opening an external link initiates network requests directly between the member's browser and that provider under the provider's own privacy terms.
5. **Social Share Targets (Client-Initiated)**
   - WhatsApp (`wa.me`) and Telegram (`t.me/share/url`) links triggered explicitly by clicking Share inside `ShareModal`. Only the canonical XOAN URL + generic title are shared; XOAN servers serve generic brand OG metadata (`/og/xoan-share.png`) without exposing private video titles, thumbnails, or uploader details.
