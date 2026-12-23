#ifndef SPATIOCAD_H
#define SPATIOCAD_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/** Opaque SpatioCAD SDK document handle. */
typedef struct SpatioDoc SpatioDoc;

/**
 * Returns the static null-terminated SDK version string.
 * Do NOT pass the returned pointer to spatiocad_free_string().
 */
const char* spatiocad_version(void);

/**
 * Initializes the SpatioCAD native SDK with a JSON configuration string:
 *   {
 *     "apiKey": "sc_live_...",
 *     "bundleId": "com.example.app",
 *     "origin": "https://example.com",
 *     "cacheDir": "/path/to/cache",
 *     "endpoint": "https://spatiocad.com/api/sdk/activate"
 *   }
 * If apiKey is omitted, null, or empty, initializes keyless demo watermark mode
 * (all CAD/BIM features enabled, "Demo Version" watermark applied to visual exports).
 * Explicitly passing an invalid or expired apiKey returns non-zero.
 * Returns 0 on success, non-zero on failure (call spatiocad_last_error() for details).
 */
int32_t spatiocad_init(const char* config_json);

/**
 * Returns the last error message recorded on the calling thread as a newly
 * allocated null-terminated UTF-8 string, or NULL if no error is recorded.
 * Caller MUST free non-NULL pointers with spatiocad_free_string().
 */
char* spatiocad_last_error(void);

/**
 * Returns the active SDK license status as a newly allocated JSON string,
 * or NULL if an explicit apiKey failed or the license expired.
 * Caller MUST free non-NULL pointers with spatiocad_free_string().
 */
char* spatiocad_license_status_json(void);

/**
 * Opens a CAD drawing from raw bytes (DXF, DWG, SVG, SVGZ).
 * Auto-enters keyless demo watermark mode if spatiocad_init() was not called,
 * unless an earlier explicit apiKey failed.
 * Returns NULL on error (see spatiocad_last_error()).
 * Caller MUST close the returned handle with spatiocad_doc_close().
 */
SpatioDoc* spatiocad_doc_open_bytes(const char* name, const uint8_t* bytes, size_t len);

/**
 * Creates a new empty drawing (metric != 0 for metric, 0 for imperial).
 * Auto-enters keyless demo watermark mode if spatiocad_init() was not called;
 * returns NULL with ERR_LICENSE_RO_ONLY on ro licenses or if an explicit apiKey failed.
 * Caller MUST close the returned handle with spatiocad_doc_close().
 */
SpatioDoc* spatiocad_doc_new(int32_t metric);

/**
 * Returns a JSON inspection summary of the document.
 * Returns NULL on error (see spatiocad_last_error()).
 * Caller MUST free non-NULL pointers with spatiocad_free_string().
 */
char* spatiocad_doc_inspect_json(const SpatioDoc* doc);

/**
 * Executes an engine command on the document with optional JSON parameters.
 * Mutating commands fail with ERR_LICENSE_RO_ONLY on ro licenses.
 * Returns newly allocated JSON result string, or NULL on error (see spatiocad_last_error()).
 * Caller MUST free non-NULL pointers with spatiocad_free_string().
 */
char* spatiocad_doc_exec_json(SpatioDoc* doc, const char* command, const char* params_json);

/**
 * Exports the document to target format ("dxf", "dwg", "svg", "png", "pdf", or filename).
 * On success writes heap buffer pointer to *out_bytes and byte length to *out_len and returns 0.
 * Caller MUST free *out_bytes with spatiocad_free_bytes(*out_bytes, *out_len).
 * Returns non-zero on error (see spatiocad_last_error()).
 */
int32_t spatiocad_doc_export(
    const SpatioDoc* doc,
    const char* format_or_name,
    uint8_t** out_bytes,
    size_t* out_len
);

/**
 * Builds a SpatioCAD embed URL from JSON options:
 *   {
 *     "baseUrl": "https://spatiocad.com/embed/",
 *     "apiKey": "sc_live_...",
 *     "includeApiKeyInUrl": false,
 *     "preset": "floor-plan",
 *     "accessMode": "ro",
 *     "country": "PL",
 *     "theme": "dark",
 *     "lang": "pl"
 *   }
 * Caller MUST free non-NULL pointers with spatiocad_free_string().
 */
char* spatiocad_build_embed_url(const char* options_json);

/** Closes and frees a SpatioDoc handle (NULL-safe). */
void spatiocad_doc_close(SpatioDoc* doc);

/** Frees a string previously returned by spatiocad_* (NULL-safe). */
void spatiocad_free_string(char* ptr);

/** Frees a byte buffer previously returned by spatiocad_doc_export (NULL-safe). */
void spatiocad_free_bytes(uint8_t* ptr, size_t len);

#ifdef __cplusplus
}
#endif

#endif /* SPATIOCAD_H */
