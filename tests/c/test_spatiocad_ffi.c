#include "spatiocad.h"

#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#include <direct.h>
#define MKDIR(p) _mkdir(p)
#else
#include <sys/stat.h>
#define MKDIR(p) mkdir(p, 0700)
#endif

static char* take_last_error(void) {
    return spatiocad_last_error();
}

static void assert_contains(const char* haystack, const char* needle, const char* label) {
    if (!haystack || !strstr(haystack, needle)) {
        fprintf(stderr, "FAIL [%s]: expected '%s' in '%s'\n", label, needle, haystack ? haystack : "(null)");
        exit(1);
    }
}

static void assert_not_contains(const char* haystack, const char* needle, const char* label) {
    if (haystack && strstr(haystack, needle) != NULL) {
        fprintf(stderr, "FAIL [%s]: did not expect '%s' in '%s'\n", label, needle, haystack);
        exit(1);
    }
}

static void assert_bytes_not_contains(const uint8_t* buf, size_t len, const char* needle, const char* label) {
    size_t nlen = strlen(needle);
    if (!buf || len < nlen) return;
    for (size_t i = 0; i + nlen <= len; i++) {
        if (memcmp(buf + i, needle, nlen) == 0) {
            fprintf(stderr, "FAIL [%s]: did not expect '%s' in exported bytes\n", label, needle);
            exit(1);
        }
    }
}

static void verify_demo_exports(SpatioDoc* doc, const char* label) {
    char* exec_res = spatiocad_doc_exec_json(doc, "line", "{\"points\":[[0,0],[1200,400]]}");
    assert(exec_res != NULL);
    spatiocad_free_string(exec_res);

    /* SVG must contain Demo Version watermark */
    uint8_t* svg = NULL;
    size_t svg_len = 0;
    assert(spatiocad_doc_export(doc, "svg", &svg, &svg_len) == 0);
    assert(svg != NULL && svg_len > 20);
    char* svg_str = (char*)malloc(svg_len + 1);
    assert(svg_str != NULL);
    memcpy(svg_str, svg, svg_len);
    svg_str[svg_len] = '\0';
    assert_contains(svg_str, "spatiocad-demo-watermark", label);
    assert_contains(svg_str, "Demo Version", label);
    free(svg_str);
    spatiocad_free_bytes(svg, svg_len);

    /* PNG must be valid PNG with non-trivial watermarked payload */
    uint8_t* png = NULL;
    size_t png_len = 0;
    assert(spatiocad_doc_export(doc, "png", &png, &png_len) == 0);
    assert(png != NULL && png_len > 2000);
    assert(png[0] == 0x89 && png[1] == 'P' && png[2] == 'N' && png[3] == 'G');
    spatiocad_free_bytes(png, png_len);

    /* PDF must be valid PDF with non-trivial watermarked payload */
    uint8_t* pdf = NULL;
    size_t pdf_len = 0;
    assert(spatiocad_doc_export(doc, "pdf", &pdf, &pdf_len) == 0);
    assert(pdf != NULL && pdf_len > 1500);
    assert(memcmp(pdf, "%PDF", 4) == 0);
    spatiocad_free_bytes(pdf, pdf_len);

    /* DXF must remain clean CAD geometry without watermark */
    uint8_t* dxf = NULL;
    size_t dxf_len = 0;
    assert(spatiocad_doc_export(doc, "dxf", &dxf, &dxf_len) == 0);
    assert(dxf != NULL && dxf_len > 100);
    assert_bytes_not_contains(dxf, dxf_len, "Demo Version", label);
    assert_bytes_not_contains(dxf, dxf_len, "spatiocad-demo-watermark", label);
    spatiocad_free_bytes(dxf, dxf_len);
}

int main(int argc, char** argv) {
    const char* reject_endpoint = argc > 1 ? argv[1] : "http://127.0.0.1:9/reject";
    const char* forged_endpoint = argc > 2 ? argv[2] : "http://127.0.0.1:9/forged";

    /* 1. Version check */
    const char* ver = spatiocad_version();
    assert(ver != NULL && strlen(ver) > 0);
    printf("[PASS] spatiocad_version() => %s\n", ver);

    /* 2. NULL config fails with -1 */
    assert(spatiocad_init(NULL) == -1);
    char* err = take_last_error();
    assert_contains(err, "NULL", "init_null");
    spatiocad_free_string(err);
    printf("[PASS] spatiocad_init(NULL) returned -1\n");

    /* 3. Uninitialized status reports mode=uninitialized and demoWatermark=true without ERR_LICENSE_REQUIRED */
    char* uninit_status = spatiocad_license_status_json();
    assert(uninit_status != NULL);
    assert_contains(uninit_status, "\"mode\":\"uninitialized\"", "status_uninit_mode");
    assert_contains(uninit_status, "\"demoWatermark\":true", "status_uninit_watermark");
    assert_not_contains(uninit_status, "ERR_LICENSE_REQUIRED", "status_uninit_no_err");
    spatiocad_free_string(uninit_status);
    printf("[PASS] uninitialized license status reports keyless demo defaults\n");

    /* 4. Keyless init configs ({}, {"apiKey":""}, {"apiKey":"   "}, {"apiKey":null}) succeed and watermark visual exports */
    const char* keyless_configs[] = {
        "{}",
        "{\"apiKey\":\"\"}",
        "{\"apiKey\":\"   \"}",
        "{\"apiKey\":null}"
    };
    const size_t num_keyless = sizeof(keyless_configs) / sizeof(keyless_configs[0]);
    for (size_t i = 0; i < num_keyless; i++) {
        const char* cfg = keyless_configs[i];
        assert(spatiocad_init(cfg) == 0);
        char* st = spatiocad_license_status_json();
        assert(st != NULL);
        assert_contains(st, "\"initialized\":true", cfg);
        assert_contains(st, "\"mode\":\"demo\"", cfg);
        assert_contains(st, "\"demoWatermark\":true", cfg);
        assert_contains(st, "\"canWrite\":true", cfg);
        spatiocad_free_string(st);

        SpatioDoc* doc = spatiocad_doc_new(1);
        assert(doc != NULL);
        verify_demo_exports(doc, cfg);
        spatiocad_doc_close(doc);
    }
    printf("[PASS] keyless spatiocad_init configs enable demo mode and watermark PDF/PNG/SVG (clean DXF)\n");

    /* 4b. doc_open_bytes works in keyless demo mode */
    const uint8_t sample_dxf[] = "0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n";
    SpatioDoc* opened_demo = spatiocad_doc_open_bytes("test.dxf", sample_dxf, sizeof(sample_dxf) - 1);
    assert(opened_demo != NULL);
    spatiocad_doc_close(opened_demo);
    printf("[PASS] spatiocad_doc_open_bytes succeeds in keyless demo mode\n");

    /* 5. Explicit invalid apiKey returns non-zero AND blocks doc_new/doc_open_bytes/license_status_json until clean init */
    char cfg_buf[2048];
    snprintf(
        cfg_buf,
        sizeof(cfg_buf),
        "{\"apiKey\":\"sc_live_invalid_test\",\"endpoint\":\"%s\"}",
        reject_endpoint
    );
    assert(spatiocad_init(cfg_buf) != 0);
    err = take_last_error();
    assert_contains(err, "401", "init_invalid_401");
    spatiocad_free_string(err);

    assert(spatiocad_doc_new(1) == NULL);
    err = take_last_error();
    assert(err != NULL && strlen(err) > 0);
    spatiocad_free_string(err);

    assert(spatiocad_doc_open_bytes("blocked.dxf", sample_dxf, sizeof(sample_dxf) - 1) == NULL);
    err = take_last_error();
    assert(err != NULL && strlen(err) > 0);
    spatiocad_free_string(err);

    assert(spatiocad_license_status_json() == NULL);
    err = take_last_error();
    assert(err != NULL && strlen(err) > 0);
    spatiocad_free_string(err);
    printf("[PASS] failed explicit apiKey blocks doc_new, doc_open_bytes, and license_status_json\n");

    /* 6. Recover from failed explicit key via spatiocad_init("{}") */
    assert(spatiocad_init("{}") == 0);
    char* recovered_st = spatiocad_license_status_json();
    assert(recovered_st != NULL);
    assert_contains(recovered_st, "\"mode\":\"demo\"", "recover_mode_demo");
    assert_contains(recovered_st, "\"demoWatermark\":true", "recover_demo_watermark");
    spatiocad_free_string(recovered_st);

    SpatioDoc* recovered_doc = spatiocad_doc_new(1);
    assert(recovered_doc != NULL);
    spatiocad_doc_close(recovered_doc);
    printf("[PASS] spatiocad_init(\"{}\") recovers keyless demo mode after failed explicit key\n");

    /* 7. Forged Ed25519 certificate rejected offline by DLL verifier, then recovered cleanly */
    snprintf(
        cfg_buf,
        sizeof(cfg_buf),
        "{\"apiKey\":\"sc_live_eu_forged_test_key\",\"endpoint\":\"%s\"}",
        forged_endpoint
    );
    assert(spatiocad_init(cfg_buf) != 0);
    err = take_last_error();
    assert(err != NULL && strlen(err) > 0);
    printf("[PASS] forged Ed25519 certificate rejected by DLL (%s)\n", err);
    spatiocad_free_string(err);
    assert(spatiocad_init("{}") == 0);

    /* 8. Embed URL works keyless and omits apiKey by default unless includeApiKeyInUrl is true */
    char* url_keyless = spatiocad_build_embed_url("{\"preset\":\"floor-plan\",\"country\":\"PL\"}");
    assert(url_keyless != NULL);
    assert_contains(url_keyless, "https://spatiocad.com/embed/?", "embed_url_keyless_base");
    assert_contains(url_keyless, "preset=floor-plan", "embed_url_keyless_preset");
    spatiocad_free_string(url_keyless);

    char* url_default = spatiocad_build_embed_url(
        "{\"preset\":\"floor-plan\",\"country\":\"PL\",\"apiKey\":\"sc_live_secret_value\"}"
    );
    assert(url_default != NULL);
    assert_contains(url_default, "https://spatiocad.com/embed/?", "embed_url_base");
    assert_contains(url_default, "preset=floor-plan", "embed_url_preset");
    assert_contains(url_default, "country=PL", "embed_url_country");
    assert_not_contains(url_default, "sc_live_secret_value", "embed_url_no_leak");
    spatiocad_free_string(url_default);

    char* url_opt_in = spatiocad_build_embed_url(
        "{\"preset\":\"floor-plan\",\"apiKey\":\"sc_live_secret_value\",\"includeApiKeyInUrl\":true}"
    );
    assert(url_opt_in != NULL);
    assert_contains(url_opt_in, "apiKey=sc_live_secret_value", "embed_url_opt_in");
    spatiocad_free_string(url_opt_in);
    printf("[PASS] spatiocad_build_embed_url keyless & security checks\n");

    /* 9. Live activation + offline Ed25519 disk-cache reuse + unwatermarked DXF/SVG round-trip */
    const char* live_key = getenv("SPATIOCAD_DEMO_API_KEY");
    if (live_key && *live_key) {
        char cache_dir[] = ".spatiocad_c_test_cache";
        MKDIR(cache_dir);

        snprintf(
            cfg_buf,
            sizeof(cfg_buf),
            "{\"apiKey\":\"%s\",\"origin\":\"https://localhost\",\"cacheDir\":\"%s\"}",
            live_key,
            cache_dir
        );
        if (spatiocad_init(cfg_buf) != 0) {
            err = take_last_error();
            fprintf(stderr, "FAIL [live_init]: %s\n", err ? err : "unknown");
            spatiocad_free_string(err);
            return 1;
        }
        char* live_status = spatiocad_license_status_json();
        assert(live_status != NULL);
        assert_contains(live_status, "\"initialized\":true", "live_status_init");
        assert_contains(live_status, "\"mode\":\"licensed\"", "live_status_licensed");
        assert_contains(live_status, "\"demoWatermark\":false", "live_status_no_demo_watermark");
        assert_contains(live_status, "\"canWrite\":true", "live_status_rw");
        printf("[PASS] live spatiocad_init succeeded: %s\n", live_status);
        spatiocad_free_string(live_status);

        snprintf(
            cfg_buf,
            sizeof(cfg_buf),
            "{\"apiKey\":\"%s\",\"origin\":\"https://localhost\",\"cacheDir\":\"%s\",\"endpoint\":\"http://127.0.0.1:9/offline\"}",
            live_key,
            cache_dir
        );
        if (spatiocad_init(cfg_buf) != 0) {
            err = take_last_error();
            fprintf(stderr, "FAIL [offline_cache_init]: %s\n", err ? err : "unknown");
            spatiocad_free_string(err);
            return 1;
        }
        char* cached_status = spatiocad_license_status_json();
        assert(cached_status != NULL);
        assert_contains(cached_status, "\"offlineCached\":true", "offline_cached_true");
        assert_contains(cached_status, "\"demoWatermark\":false", "offline_cached_no_watermark");
        printf("[PASS] offline Ed25519 cached certificate reused without network\n");
        spatiocad_free_string(cached_status);

        SpatioDoc* doc = spatiocad_doc_new(1);
        assert(doc != NULL);

        char* exec_res = spatiocad_doc_exec_json(doc, "line", "{\"points\":[[0,0],[1200,0]]}");
        assert(exec_res != NULL);
        spatiocad_free_string(exec_res);

        char* insp = spatiocad_doc_inspect_json(doc);
        assert(insp != NULL);
        assert_contains(insp, "\"entityCount\":1", "live_inspect");
        spatiocad_free_string(insp);

        uint8_t* dxf = NULL;
        size_t dxf_len = 0;
        assert(spatiocad_doc_export(doc, "dxf", &dxf, &dxf_len) == 0);
        assert(dxf != NULL && dxf_len > 100);
        spatiocad_doc_close(doc);

        SpatioDoc* reopened = spatiocad_doc_open_bytes("live_test.dxf", dxf, dxf_len);
        spatiocad_free_bytes(dxf, dxf_len);
        assert(reopened != NULL);

        uint8_t* svg = NULL;
        size_t svg_len = 0;
        assert(spatiocad_doc_export(reopened, "svg", &svg, &svg_len) == 0);
        assert(svg != NULL && svg_len > 20);
        assert_bytes_not_contains(svg, svg_len, "Demo Version", "live_svg_unwatermarked");
        assert_bytes_not_contains(svg, svg_len, "spatiocad-demo-watermark", "live_svg_no_watermark_id");
        spatiocad_free_bytes(svg, svg_len);
        spatiocad_doc_close(reopened);
        printf("[PASS] live SPATIOCAD_DEMO_API_KEY unwatermarked DXF/SVG round-trip passed\n");
    } else {
        printf("[SKIP] live SPATIOCAD_DEMO_API_KEY not set; skipping live cloud activation test\n");
    }

    return 0;
}
