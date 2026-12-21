# Storage Adapter Architecture (Provider-Agnostic)

Seven Code Arena routes all resume, application photo, and company logo uploads through a single storage adapter layer so cloud storage (Amazon S3, Cloudinary, Google Cloud Storage) can be plugged in later without touching controllers, routes, or validation logic.

## Current Structure

- `7codearena-backend/services/storage/storageAdapter.js` — category rules (`resume`, `applicationResume`, `photo`, `logo`), extension/MIME/size validation, `saveUploadedFile`, `readStoredFile`, `deleteStoredFile`, and provider registry (`registerStorageAdapter`).
- `7codearena-backend/services/storage/localDiskAdapter.js` — default `"local"` adapter storing files safely inside `7codearena-backend/uploads/<category>/` with filename sanitization and path-traversal blocking.
- `7codearena-backend/routes/files.js` — authenticated `/api/files/:category/:filename` (and `/uploads/:category/:filename`) download endpoint enforcing `userMiddleware` + ownership checks before streaming file bytes. Raw OS filesystem paths are never stored in records or returned in API JSON.

## Adding a Cloud Adapter (Example: Cloudinary or S3)

Add **one** new adapter file, e.g. `7codearena-backend/services/storage/s3Adapter.js` or `cloudinaryAdapter.js`, exporting the same interface:

```js
export const cloudAdapter = {
  providerName: 's3', // or 'cloudinary'

  async saveFile({ buffer, originalName, mimeType, size, category, prefix }) {
    // 1. Upload buffer to bucket/folder using sanitized key `${category}/${safeFilename}`
    // 2. Return opaque metadata:
    return {
      storageProvider: 's3',
      storageKey: `${category}/${generatedKey}`,
      filename: generatedKey
    }
  },

  async readFile(storageKey) {
    // Fetch object Buffer by storageKey for ownership-verified proxy download
  },

  getFileStream(storageKey) {
    // Return readable stream for storageKey
  },

  async deleteFile(storageKey) {
    // Remove object by storageKey and return boolean
  }
}
```

Then register it once in `storageAdapter.js` (`registerStorageAdapter('s3', cloudAdapter)`) and set `STORAGE_PROVIDER=s3` in `.env`.
