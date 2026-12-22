const SUPPORTED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
const SUPPORTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

const scriptPromises = new Map();

/**
 * Loads an external official SDK script once on demand.
 */
function loadScriptOnce(src, attrs = {}) {
  if (scriptPromises.has(src)) return scriptPromises.get(src);

  const promise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    Object.entries(attrs).forEach(([k, v]) => {
      if (v != null) script.setAttribute(k, String(v));
    });

    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromises.delete(src);
      reject(new Error(`Failed to load cloud SDK script: ${src}`));
    };
    document.head.appendChild(script);
  });

  scriptPromises.set(src, promise);
  return promise;
}

/**
 * Reads public (non-secret) frontend configuration for cloud pickers.
 */
export function getCloudConfig() {
  const googleClientId = import.meta.env.PUBLIC_GOOGLE_CLIENT_ID || '';
  const googleApiKey = import.meta.env.PUBLIC_GOOGLE_API_KEY || '';
  const googleAppId = import.meta.env.PUBLIC_GOOGLE_APP_ID || '';
  const dropboxAppKey = import.meta.env.PUBLIC_DROPBOX_APP_KEY || '';

  return {
    googleReady: Boolean(googleClientId && googleApiKey),
    dropboxReady: Boolean(dropboxAppKey),
    googleClientId,
    googleApiKey,
    googleAppId,
    dropboxAppKey,
  };
}

function isAllowedImageMeta(name = '', mime = '') {
  if (SUPPORTED_IMAGE_MIMES.includes(mime)) return true;
  return /\.(jpe?g|png|webp)$/i.test(name);
}

/**
 * Opens the official Google Drive Picker (via Google Identity Services OAuth + Picker API)
 * and downloads selected images directly into browser File objects.
 *
 * @returns {Promise<{ files: File[], skipped: string[] }>}
 */
export async function pickImagesFromGoogleDrive() {
  const cfg = getCloudConfig();
  if (!cfg.googleReady) {
    const err = new Error(
      'Google Drive import is not configured yet. Add PUBLIC_GOOGLE_CLIENT_ID and PUBLIC_GOOGLE_API_KEY to your .env file.'
    );
    err.code = 'NOT_CONFIGURED';
    throw err;
  }

  await Promise.all([
    loadScriptOnce('https://accounts.google.com/gsi/client'),
    loadScriptOnce('https://apis.google.com/js/api.js'),
  ]);

  if (!window.google?.accounts?.oauth2 || !window.gapi) {
    throw new Error('Google Drive SDK could not initialize. Check your internet connection or browser blockers.');
  }

  // Load Google Picker module
  await new Promise((resolve, reject) => {
    window.gapi.load('picker', {
      callback: resolve,
      onerror: () => reject(new Error('Could not load Google Picker API.')),
    });
  });

  // Request read-only Drive OAuth token via official GIS Token Client
  const accessToken = await new Promise((resolve, reject) => {
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: cfg.googleClientId,
      scope: 'https://www.googleapis.com/auth/drive.file', 
      callback: (resp) => {
        if (resp?.error) {
          reject(new Error(`Google sign-in cancelled or failed (${resp.error}).`));
          return;
        }
        if (!resp?.access_token) {
          reject(new Error('No access token returned by Google.'));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: () => {
        reject(new Error('Google sign-in popup was closed or blocked by the browser.'));
      },
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });

 // Open official Google Picker restricted to JPG, PNG, WebP images
  const pickedDocs = await new Promise((resolve, reject) => {
    try {
      // Tab 1: Direct images grid (no nested folders cluttering the top)
      const imagesView = new window.google.picker.DocsView(
        window.google.picker.ViewId.DOCS_IMAGES
      )
        .setIncludeFolders(false)
        .setMimeTypes(SUPPORTED_IMAGE_MIMES.join(','))
        .setMode(window.google.picker.DocsViewMode.GRID);

      // Tab 2: Normal folder browsing starting from top-level My Drive
      const myDriveView = new window.google.picker.DocsView(
        window.google.picker.ViewId.DOCS
      )
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)
        .setParent('root')
        .setMimeTypes(SUPPORTED_IMAGE_MIMES.join(','));

      const builder = new window.google.picker.PickerBuilder()
        .setTitle('Select images from Google Drive')
        .addView(imagesView)
        .addView(myDriveView)
        .enableFeature(window.google.picker.Feature.MULTISELECT_ENABLED)
        .setOAuthToken(accessToken)
        .setDeveloperKey(cfg.googleApiKey)
        .setCallback((data) => {
          if (data.action === window.google.picker.Action.PICKED) {
            resolve(data.docs || []);
          } else if (data.action === window.google.picker.Action.CANCEL) {
            resolve([]);
          }
        });

      if (cfg.googleAppId) {
        builder.setAppId(cfg.googleAppId);
      }

      builder.build().setVisible(true);
    } catch (e) {
      reject(e);
    }
  });;

  if (!pickedDocs.length) {
    return { files: [], skipped: [] };
  }

  const files = [];
  const skipped = [];

  for (const doc of pickedDocs) {
    const name = doc.name || 'drive-image.jpg';
    const mime = doc.mimeType || '';

    if (!isAllowedImageMeta(name, mime)) {
      skipped.push(`${name} (unsupported format)`);
      continue;
    }

    if (doc.sizeBytes && Number(doc.sizeBytes) > MAX_SINGLE_FILE_BYTES) {
      skipped.push(`${name} (exceeds 25 MB limit)`);
      continue;
    }

    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!res.ok) {
      skipped.push(`${name} (download failed)`);
      continue;
    }

    const blob = await res.blob();
    if (blob.size > MAX_SINGLE_FILE_BYTES) {
      skipped.push(`${name} (exceeds 25 MB limit)`);
      continue;
    }

    files.push(new File([blob], name, { type: mime || blob.type || 'image/jpeg' }));
  }

  return { files, skipped };
}

/**
 * Opens the official Dropbox Chooser and fetches selected image files into browser File objects.
 *
 * @returns {Promise<{ files: File[], skipped: string[] }>}
 */
export async function pickImagesFromDropbox() {
  const cfg = getCloudConfig();
  if (!cfg.dropboxReady) {
    const err = new Error(
      'Dropbox import is not configured yet. Add PUBLIC_DROPBOX_APP_KEY to your .env file.'
    );
    err.code = 'NOT_CONFIGURED';
    throw err;
  }

  await loadScriptOnce('https://www.dropbox.com/static/api/2/dropins.js', {
    id: 'dropboxjs',
    'data-app-key': cfg.dropboxAppKey,
  });

  if (!window.Dropbox || typeof window.Dropbox.choose !== 'function') {
    throw new Error('Dropbox Chooser SDK could not initialize. Check your internet connection or browser blockers.');
  }

  const chosen = await new Promise((resolve, reject) => {
    try {
      window.Dropbox.choose({
        linkType: 'direct',
        multiselect: true,
        extensions: SUPPORTED_EXTENSIONS,
        sizeLimit: MAX_SINGLE_FILE_BYTES,
        success: (selected) => resolve(selected || []),
        cancel: () => resolve([]),
      });
    } catch (e) {
      reject(e);
    }
  });

  if (!chosen.length) {
    return { files: [], skipped: [] };
  }

  const files = [];
  const skipped = [];

  for (const item of chosen) {
    const name = item.name || 'dropbox-image.jpg';
    if (!isAllowedImageMeta(name, '')) {
      skipped.push(`${name} (unsupported format)`);
      continue;
    }
    if (item.bytes && item.bytes > MAX_SINGLE_FILE_BYTES) {
      skipped.push(`${name} (exceeds 25 MB limit)`);
      continue;
    }

    const res = await fetch(item.link);
    if (!res.ok) {
      skipped.push(`${name} (could not fetch from Dropbox)`);
      continue;
    }

    const blob = await res.blob();
    if (blob.size > MAX_SINGLE_FILE_BYTES) {
      skipped.push(`${name} (exceeds 25 MB limit)`);
      continue;
    }

    const inferredMime =
      blob.type && SUPPORTED_IMAGE_MIMES.includes(blob.type)
        ? blob.type
        : /\.png$/i.test(name)
          ? 'image/png'
          : /\.webp$/i.test(name)
            ? 'image/webp'
            : 'image/jpeg';

    files.push(new File([blob], name, { type: inferredMime }));
  }

  return { files, skipped };
}