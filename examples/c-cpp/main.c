#include "spatiocad.h"

#include <stdio.h>
#include <stdlib.h>

int main(void) {
    // Optional: omit SPATIOCAD_API_KEY for keyless Demo Version mode, or set sc_live_... to remove watermarks.
    const char* api_key = getenv("SPATIOCAD_API_KEY");

    printf("SpatioCAD FFI version: %s\n", spatiocad_version());

    char cfg[1024];
    if (api_key && *api_key) {
        snprintf(cfg, sizeof(cfg), "{\"apiKey\":\"%s\",\"bundleId\":\"com.spatiocad.example.c\"}", api_key);
    } else {
        snprintf(cfg, sizeof(cfg), "{\"apiKey\":\"\",\"bundleId\":\"com.spatiocad.example.c\"}");
    }
    if (spatiocad_init(cfg) != 0) {
        char* err = spatiocad_last_error();
        fprintf(stderr, "spatiocad_init failed: %s\n", err ? err : "unknown error");
        spatiocad_free_string(err);
        return 1;
    }

    SpatioDoc* doc = spatiocad_doc_new(1);
    if (!doc) {
        char* err = spatiocad_last_error();
        fprintf(stderr, "spatiocad_doc_new failed: %s\n", err ? err : "unknown error");
        spatiocad_free_string(err);
        return 1;
    }

    char* line_res = spatiocad_doc_exec_json(doc, "line", "{\"points\":[[0,0],[4200,0]]}");
    if (line_res) {
        printf("Line exec: %s\n", line_res);
        spatiocad_free_string(line_res);
    }

    char* inspect = spatiocad_doc_inspect_json(doc);
    if (inspect) {
        printf("Inspect: %s\n", inspect);
        spatiocad_free_string(inspect);
    }

    uint8_t* svg = NULL;
    size_t svg_len = 0;
    if (spatiocad_doc_export(doc, "svg", &svg, &svg_len) == 0) {
        printf("Exported SVG bytes: %zu\n", svg_len);
        spatiocad_free_bytes(svg, svg_len);
    }

    spatiocad_doc_close(doc);
    return 0;
}
