/*
 * SpatioCAD Node.js Native FFI Bridge (MIT License)
 * Dynamically loads spatiocad_ffi (.dll/.so/.dylib) and serves newline-delimited
 * JSON requests over stdin/stdout so Node.js can invoke the stripped C-ABI
 * without third-party native addon toolchains.
 */

#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <fcntl.h>
#include <io.h>
typedef HMODULE lib_handle_t;
#define OPEN_LIB(p) LoadLibraryA(p)
#define GET_SYM(h, n) ((void*)GetProcAddress((h), (n)))
#define CLOSE_LIB(h) FreeLibrary(h)
#else
#include <dlfcn.h>
typedef void* lib_handle_t;
#define OPEN_LIB(p) dlopen((p), RTLD_NOW)
#define GET_SYM(h, n) dlsym((h), (n))
#define CLOSE_LIB(h) dlclose(h)
#endif

typedef struct SpatioDoc SpatioDoc;

typedef const char* (*fn_version_t)(void);
typedef int32_t (*fn_init_t)(const char*);
typedef char* (*fn_last_error_t)(void);
typedef char* (*fn_license_status_json_t)(void);
typedef SpatioDoc* (*fn_doc_open_bytes_t)(const char*, const uint8_t*, size_t);
typedef SpatioDoc* (*fn_doc_new_t)(int32_t);
typedef char* (*fn_doc_inspect_json_t)(const SpatioDoc*);
typedef char* (*fn_doc_exec_json_t)(SpatioDoc*, const char*, const char*);
typedef int32_t (*fn_doc_export_t)(const SpatioDoc*, const char*, uint8_t**, size_t*);
typedef char* (*fn_build_embed_url_t)(const char*);
typedef void (*fn_doc_close_t)(SpatioDoc*);
typedef void (*fn_free_string_t)(char*);
typedef void (*fn_free_bytes_t)(uint8_t*, size_t);

static struct {
    lib_handle_t lib;
    fn_version_t version;
    fn_init_t init;
    fn_last_error_t last_error;
    fn_license_status_json_t license_status_json;
    fn_doc_open_bytes_t doc_open_bytes;
    fn_doc_new_t doc_new;
    fn_doc_inspect_json_t doc_inspect_json;
    fn_doc_exec_json_t doc_exec_json;
    fn_doc_export_t doc_export;
    fn_build_embed_url_t build_embed_url;
    fn_doc_close_t doc_close;
    fn_free_string_t free_string;
    fn_free_bytes_t free_bytes;
} api;

#define MAX_DOCS 256
static SpatioDoc* g_docs[MAX_DOCS];

static int alloc_doc_slot(SpatioDoc* doc) {
    if (!doc) return -1;
    for (int i = 1; i < MAX_DOCS; i++) {
        if (!g_docs[i]) {
            g_docs[i] = doc;
            return i;
        }
    }
    return -1;
}

static SpatioDoc* get_doc_slot(int id) {
    if (id <= 0 || id >= MAX_DOCS) return NULL;
    return g_docs[id];
}

static void free_all_docs(void) {
    for (int i = 1; i < MAX_DOCS; i++) {
        if (g_docs[i]) {
            api.doc_close(g_docs[i]);
            g_docs[i] = NULL;
        }
    }
}

static int load_ffi(const char* path) {
    api.lib = OPEN_LIB(path);
    if (!api.lib) return 0;

    api.version = (fn_version_t)GET_SYM(api.lib, "spatiocad_version");
    api.init = (fn_init_t)GET_SYM(api.lib, "spatiocad_init");
    api.last_error = (fn_last_error_t)GET_SYM(api.lib, "spatiocad_last_error");
    api.license_status_json = (fn_license_status_json_t)GET_SYM(api.lib, "spatiocad_license_status_json");
    api.doc_open_bytes = (fn_doc_open_bytes_t)GET_SYM(api.lib, "spatiocad_doc_open_bytes");
    api.doc_new = (fn_doc_new_t)GET_SYM(api.lib, "spatiocad_doc_new");
    api.doc_inspect_json = (fn_doc_inspect_json_t)GET_SYM(api.lib, "spatiocad_doc_inspect_json");
    api.doc_exec_json = (fn_doc_exec_json_t)GET_SYM(api.lib, "spatiocad_doc_exec_json");
    api.doc_export = (fn_doc_export_t)GET_SYM(api.lib, "spatiocad_doc_export");
    api.build_embed_url = (fn_build_embed_url_t)GET_SYM(api.lib, "spatiocad_build_embed_url");
    api.doc_close = (fn_doc_close_t)GET_SYM(api.lib, "spatiocad_doc_close");
    api.free_string = (fn_free_string_t)GET_SYM(api.lib, "spatiocad_free_string");
    api.free_bytes = (fn_free_bytes_t)GET_SYM(api.lib, "spatiocad_free_bytes");

    return api.version && api.init && api.last_error && api.license_status_json &&
           api.doc_open_bytes && api.doc_new && api.doc_inspect_json &&
           api.doc_exec_json && api.doc_export && api.build_embed_url &&
           api.doc_close && api.free_string && api.free_bytes;
}

static char* read_line_alloc(FILE* f) {
    size_t cap = 4096;
    size_t len = 0;
    char* buf = (char*)malloc(cap);
    if (!buf) return NULL;
    int ch;
    while ((ch = fgetc(f)) != EOF) {
        if (ch == '\r') continue;
        if (ch == '\n') break;
        if (len + 2 >= cap) {
            cap *= 2;
            char* next = (char*)realloc(buf, cap);
            if (!next) {
                free(buf);
                return NULL;
            }
            buf = next;
        }
        buf[len++] = (char)ch;
    }
    if (ch == EOF && len == 0) {
        free(buf);
        return NULL;
    }
    buf[len] = '\0';
    return buf;
}

static void print_json_escaped(const char* s) {
    putchar('"');
    if (s) {
        for (const unsigned char* p = (const unsigned char*)s; *p; p++) {
            switch (*p) {
                case '"': fputs("\\\"", stdout); break;
                case '\\': fputs("\\\\", stdout); break;
                case '\b': fputs("\\b", stdout); break;
                case '\f': fputs("\\f", stdout); break;
                case '\n': fputs("\\n", stdout); break;
                case '\r': fputs("\\r", stdout); break;
                case '\t': fputs("\\t", stdout); break;
                default:
                    if (*p < 0x20) {
                        printf("\\u%04x", (unsigned int)*p);
                    } else {
                        putchar(*p);
                    }
            }
        }
    }
    putchar('"');
}

static void respond_err(const char* msg) {
    fputs("{\"ok\":false,\"error\":", stdout);
    print_json_escaped(msg ? msg : "unknown error");
    fputs("}\n", stdout);
    fflush(stdout);
}

static void respond_last_err(const char* fallback) {
    char* err = api.last_error();
    if (err) {
        respond_err(err);
        api.free_string(err);
    } else {
        respond_err(fallback);
    }
}

static int b64_val(unsigned char c) {
    if (c >= 'A' && c <= 'Z') return c - 'A';
    if (c >= 'a' && c <= 'z') return c - 'a' + 26;
    if (c >= '0' && c <= '9') return c - '0' + 52;
    if (c == '+' || c == '-') return 62;
    if (c == '/' || c == '_') return 63;
    return -1;
}

static uint8_t* b64_decode(const char* src, size_t* out_len) {
    size_t slen = strlen(src);
    uint8_t* out = (uint8_t*)malloc((slen * 3) / 4 + 4);
    if (!out) return NULL;
    size_t n = 0;
    uint32_t acc = 0;
    int bits = 0;
    for (size_t i = 0; i < slen; i++) {
        unsigned char c = (unsigned char)src[i];
        if (c == '=' || isspace(c)) continue;
        int v = b64_val(c);
        if (v < 0) {
            free(out);
            return NULL;
        }
        acc = (acc << 6) | (uint32_t)v;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            out[n++] = (uint8_t)((acc >> bits) & 0xFF);
        }
    }
    *out_len = n;
    return out;
}

static void print_b64(const uint8_t* data, size_t len) {
    static const char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    putchar('"');
    for (size_t i = 0; i < len; i += 3) {
        uint32_t b0 = data[i];
        uint32_t b1 = (i + 1 < len) ? data[i + 1] : 0;
        uint32_t b2 = (i + 2 < len) ? data[i + 2] : 0;
        uint32_t triple = (b0 << 16) | (b1 << 8) | b2;
        putchar(tbl[(triple >> 18) & 0x3F]);
        putchar(tbl[(triple >> 12) & 0x3F]);
        putchar((i + 1 < len) ? tbl[(triple >> 6) & 0x3F] : '=');
        putchar((i + 2 < len) ? tbl[triple & 0x3F] : '=');
    }
    putchar('"');
}

/*
 * Simple tab-delimited line protocol (safe for arbitrary JSON arguments without a C JSON parser):
 *   version
 *   init\t<config_json_b64>
 *   licenseStatus
 *   docNew\t<metric_int>
 *   docOpenBytes\t<name_b64>\t<bytes_b64>
 *   docInspect\t<doc_id>
 *   docExec\t<doc_id>\t<command_b64>\t<params_json_b64>
 *   docExport\t<doc_id>\t<format_b64>
 *   docClose\t<doc_id>
 *   buildEmbedUrl\t<options_json_b64>
 *   quit
 */
static char* b64_decode_str(const char* src) {
    size_t len = 0;
    uint8_t* raw = b64_decode(src ? src : "", &len);
    if (!raw) return NULL;
    char* s = (char*)realloc(raw, len + 1);
    if (!s) {
        free(raw);
        return NULL;
    }
    s[len] = '\0';
    return s;
}

int main(int argc, char** argv) {
#ifdef _WIN32
    _setmode(_fileno(stdin), _O_BINARY);
    _setmode(_fileno(stdout), _O_BINARY);
#endif
    const char* lib_path = getenv("SPATIOCAD_FFI_PATH");
    if ((!lib_path || !*lib_path) && argc > 1) {
        lib_path = argv[1];
    }
    if (!lib_path || !*lib_path) {
#ifdef _WIN32
        lib_path = "spatiocad_ffi.dll";
#elif defined(__APPLE__)
        lib_path = "libspatiocad_ffi.dylib";
#else
        lib_path = "libspatiocad_ffi.so";
#endif
    }

    if (!load_ffi(lib_path)) {
        respond_err("failed to load spatiocad_ffi shared library");
        return 2;
    }

    char* line = NULL;
    while ((line = read_line_alloc(stdin)) != NULL) {
        if (line[0] == '\0') {
            free(line);
            continue;
        }
        char* p1 = strchr(line, '\t');
        if (p1) *p1++ = '\0';

        if (strcmp(line, "quit") == 0) {
            free(line);
            fputs("{\"ok\":true}\n", stdout);
            fflush(stdout);
            break;
        } else if (strcmp(line, "version") == 0) {
            const char* v = api.version();
            fputs("{\"ok\":true,\"version\":", stdout);
            print_json_escaped(v);
            fputs("}\n", stdout);
            fflush(stdout);
        } else if (strcmp(line, "init") == 0) {
            char* cfg = b64_decode_str(p1 ? p1 : "");
            if (!cfg) {
                respond_err("invalid base64 config");
            } else {
                int32_t rc = api.init(cfg);
                free(cfg);
                if (rc == 0) {
                    fputs("{\"ok\":true}\n", stdout);
                    fflush(stdout);
                } else {
                    respond_last_err("spatiocad_init failed");
                }
            }
        } else if (strcmp(line, "licenseStatus") == 0) {
            char* st = api.license_status_json();
            if (st) {
                fputs("{\"ok\":true,\"status\":", stdout);
                fputs(st, stdout);
                fputs("}\n", stdout);
                fflush(stdout);
                api.free_string(st);
            } else {
                respond_last_err("not initialized");
            }
        } else if (strcmp(line, "docNew") == 0) {
            int metric = p1 ? atoi(p1) : 1;
            SpatioDoc* doc = api.doc_new(metric);
            if (!doc) {
                respond_last_err("spatiocad_doc_new failed");
            } else {
                int id = alloc_doc_slot(doc);
                if (id < 0) {
                    api.doc_close(doc);
                    respond_err("max open documents exceeded");
                } else {
                    printf("{\"ok\":true,\"docId\":%d}\n", id);
                    fflush(stdout);
                }
            }
        } else if (strcmp(line, "docOpenBytes") == 0) {
            char* p2 = p1 ? strchr(p1, '\t') : NULL;
            if (!p1 || !p2) {
                respond_err("missing name or bytes");
            } else {
                *p2++ = '\0';
                char* name = b64_decode_str(p1);
                size_t blen = 0;
                uint8_t* bytes = b64_decode(p2, &blen);
                if (!name || !bytes) {
                    free(name);
                    free(bytes);
                    respond_err("invalid base64 payload");
                } else {
                    SpatioDoc* doc = api.doc_open_bytes(name, bytes, blen);
                    free(name);
                    free(bytes);
                    if (!doc) {
                        respond_last_err("spatiocad_doc_open_bytes failed");
                    } else {
                        int id = alloc_doc_slot(doc);
                        if (id < 0) {
                            api.doc_close(doc);
                            respond_err("max open documents exceeded");
                        } else {
                            printf("{\"ok\":true,\"docId\":%d}\n", id);
                            fflush(stdout);
                        }
                    }
                }
            }
        } else if (strcmp(line, "docInspect") == 0) {
            int id = p1 ? atoi(p1) : 0;
            SpatioDoc* doc = get_doc_slot(id);
            if (!doc) {
                respond_err("invalid docId");
            } else {
                char* json = api.doc_inspect_json(doc);
                if (!json) {
                    respond_last_err("spatiocad_doc_inspect_json failed");
                } else {
                    fputs("{\"ok\":true,\"inspect\":", stdout);
                    fputs(json, stdout);
                    fputs("}\n", stdout);
                    fflush(stdout);
                    api.free_string(json);
                }
            }
        } else if (strcmp(line, "docExec") == 0) {
            char* p2 = p1 ? strchr(p1, '\t') : NULL;
            char* p3 = p2 ? strchr(p2 + 1, '\t') : NULL;
            if (!p1 || !p2) {
                respond_err("missing docId or command");
            } else {
                *p2++ = '\0';
                if (p3) *p3++ = '\0';
                int id = atoi(p1);
                SpatioDoc* doc = get_doc_slot(id);
                if (!doc) {
                    respond_err("invalid docId");
                } else {
                    char* cmd = b64_decode_str(p2);
                    char* params = p3 && *p3 ? b64_decode_str(p3) : NULL;
                    if (!cmd) {
                        free(params);
                        respond_err("invalid command base64");
                    } else {
                        char* res = api.doc_exec_json(doc, cmd, params);
                        free(cmd);
                        free(params);
                        if (!res) {
                            respond_last_err("spatiocad_doc_exec_json failed");
                        } else {
                            fputs("{\"ok\":true,\"result\":", stdout);
                            fputs(res, stdout);
                            fputs("}\n", stdout);
                            fflush(stdout);
                            api.free_string(res);
                        }
                    }
                }
            }
        } else if (strcmp(line, "docExport") == 0) {
            char* p2 = p1 ? strchr(p1, '\t') : NULL;
            if (!p1 || !p2) {
                respond_err("missing docId or format");
            } else {
                *p2++ = '\0';
                int id = atoi(p1);
                SpatioDoc* doc = get_doc_slot(id);
                if (!doc) {
                    respond_err("invalid docId");
                } else {
                    char* fmt = b64_decode_str(p2);
                    if (!fmt) {
                        respond_err("invalid format base64");
                    } else {
                        uint8_t* out_bytes = NULL;
                        size_t out_len = 0;
                        int32_t rc = api.doc_export(doc, fmt, &out_bytes, &out_len);
                        free(fmt);
                        if (rc != 0) {
                            respond_last_err("spatiocad_doc_export failed");
                        } else {
                            fputs("{\"ok\":true,\"bytesBase64\":", stdout);
                            print_b64(out_bytes ? out_bytes : (const uint8_t*)"", out_len);
                            fputs("}\n", stdout);
                            fflush(stdout);
                            api.free_bytes(out_bytes, out_len);
                        }
                    }
                }
            }
        } else if (strcmp(line, "docClose") == 0) {
            int id = p1 ? atoi(p1) : 0;
            if (id > 0 && id < MAX_DOCS && g_docs[id]) {
                api.doc_close(g_docs[id]);
                g_docs[id] = NULL;
            }
            fputs("{\"ok\":true}\n", stdout);
            fflush(stdout);
        } else if (strcmp(line, "buildEmbedUrl") == 0) {
            char* opts = b64_decode_str(p1 ? p1 : "");
            if (!opts) {
                respond_err("invalid options base64");
            } else {
                char* url = api.build_embed_url(opts);
                free(opts);
                if (!url) {
                    respond_last_err("spatiocad_build_embed_url failed");
                } else {
                    fputs("{\"ok\":true,\"url\":", stdout);
                    print_json_escaped(url);
                    fputs("}\n", stdout);
                    fflush(stdout);
                    api.free_string(url);
                }
            }
        } else {
            respond_err("unknown bridge command");
        }
        free(line);
    }

    free_all_docs();
    CLOSE_LIB(api.lib);
    return 0;
}
