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
    char* err = spatiocad_last_error();
    return err;
}

static void assert_contains(const char* haystack, const char* needle, const char* label) {
    if (!haystack || !strstr(haystack, needle)) {
        fprintf(stderr, "FAIL [%s]: expected '%s' in '%s'\n", label, needle, haystack ? haystack : "(null)");
        exit(1);
    }
}

int main(int argc, char** argv) {
    const char* reject_endpoint = argc > 1 ? argv[1] : "http://127.0.0.1:9/reject";
    const char* forged_endpoint = argc > 2 ? argv[2] : "http://127.0.0.1:9/forged";

    /* 1. Version check */
    const char* ver = spatiocad_version();
    assert(ver != NULL && strlen(ver) > 0);
    printf("[PASS] spatiocad_version() => %s\n", ver);

    /* 2. NULL config fails */
    assert(spatiocad_init(NULL) != 0);
    char* err = take_last_error();
    assert_contains(err, "NULL", "init_null");
    spatiocad_free_string(err);
    printf("[PASS] spatiocad_init(NULL) rejected deterministically\n");

    /* 3. Missing / empty apiKey fails with ERR_LICENSE_REQUIRED */
    assert(spatiocad_init("{}") != 0);
    err = take_last_error();
    assert_contains(err, "ERR_LICENSE_REQUIRED", "init_empty_obj");
    spatiocad_free_string(err);

    assert(spatiocad_init("{\"apiKey\":\"   \"}") != 0);
    err = take_last_error();
    assert_contains(err, "ERR_LICENSE_REQUIRED", "init_blank_key");
    spatiocad_free_string(err);
    printf("[PASS] spatiocad_init missing/blank apiKey rejected with ERR_LICENSE_REQUIRED\n");

    /* 4. Document ops fail before valid license init */
    assert(spatiocad_doc_new(1) == NULL);
    err = take_last_error();
    assert_contains(err, "ERR_LICENSE_REQUIRED", "doc_new_uninit");
    spatiocad_free_string(err);

    const uint8_t sample_dxf[] = "0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n";
    assert(spatiocad_doc_open_bytes("test.dxf", sample_dxf, sizeof(sample_dxf) - 1) == NULL);
    err = take_last_error();
    assert_contains(err, "ERR_LICENSE_REQUIRED", "doc_open_uninit");
    spatiocad_free_string(err);
    printf("[PASS] document operations blocked before licensing\n");

    /* 5. Invalid/unauthorized key rejected by activation endpoint (401) */
    char cfg_buf[2048];
    snprintf(
        cfg_buf,
        sizeof(cfg_buf),
        "{\"apiKey\":\"sc_live_eu_invalid_test_key\",\"endpoint\":\"%s\"}",
        reject_endpoint
    );
    assert(spatiocad_init(cfg_buf) != 0);
    err = take_last_error();
    assert_contains(err, "401", "init_unauthorized_401");
    spatiocad_free_string(err);
    printf("[PASS] unauthorized apiKey rejected (401)\n");

    /* 6. Forged Ed25519 certificate rejected offline by DLL verifier */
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

    /* 7. Embed URL omits apiKey by default unless includeApiKeyInUrl is true */
    char* url_default = spatiocad_build_embed_url(
        "{\"preset\":\"floor-plan\",\"country\":\"PL\",\"apiKey\":\"sc_live_secret_value\"}"
    );
    assert(url_default != NULL);
    assert_contains(url_default, "https://spatiocad.com/embed/?", "embed_url_base");
    assert_contains(url_default, "preset=floor-plan", "embed_url_preset");
    assert_contains(url_default, "country=PL", "embed_url_country");
    if (strstr(url_default, "sc_live_secret_value") != NULL) {
        fprintf(stderr, "FAIL: apiKey leaked in default embed URL: %s\n", url_default);
        spatiocad_free_string(url_default);
        return 1;
    }
    spatiocad_free_string(url_default);

    char* url_opt_in = spatiocad_build_embed_url(
        "{\"preset\":\"floor-plan\",\"apiKey\":\"sc_live_secret_value\",\"includeApiKeyInUrl\":true}"
    );
    assert(url_opt_in != NULL);
    assert_contains(url_opt_in, "apiKey=sc_live_secret_value", "embed_url_opt_in");
    spatiocad_free_string(url_opt_in);
    printf("[PASS] spatiocad_build_embed_url security checks\n");

    /* 8. Live activation + offline Ed25519 disk-cache reuse + DXF/SVG round-trip */
    const char* live_key = getenv("SPATIOCAD_DEMO_API_KEY");
    if (live_key && *live_key) {
        char cache_dir[] = ".spatiocad_c_test_cache";
        MKDIR(cache_dir);

        /* 8a. First init activates live against https://spatiocad.com/api/sdk/activate */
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
        assert_contains(live_status, "\"canWrite\":true", "live_status_rw");
        printf("[PASS] live spatiocad_init succeeded: %s\n", live_status);
        spatiocad_free_string(live_status);

        /* 8b. Second init with unreachable endpoint MUST succeed via offline Ed25519 cached cert */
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
        printf("[PASS] offline Ed25519 cached certificate reused without network\n");
        spatiocad_free_string(cached_status);

        /* 8c. Full DXF/SVG round-trip */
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

        char* reopened_insp = spatiocad_doc_inspect_json(reopened);
        assert(reopened_insp != NULL);
        assert_contains(reopened_insp, "\"entityCount\":1", "reopened_inspect");
        spatiocad_free_string(reopened_insp);

        uint8_t* svg = NULL;
        size_t svg_len = 0;
        assert(spatiocad_doc_export(reopened, "svg", &svg, &svg_len) == 0);
        assert(svg != NULL && svg_len > 20);
        spatiocad_free_bytes(svg, svg_len);
        spatiocad_doc_close(reopened);
        printf("[PASS] live SPATIOCAD_DEMO_API_KEY doc new/exec/inspect/export/reopen/svg passed\n");
    } else {
        printf("[SKIP] live SPATIOCAD_DEMO_API_KEY not set; skipping live cloud activation test\n");
    }

    return 0;
}
