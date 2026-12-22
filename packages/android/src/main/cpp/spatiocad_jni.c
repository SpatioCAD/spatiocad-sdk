#include <jni.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include "spatiocad.h"

static jstring take_jstring(JNIEnv* env, char* ptr) {
    if (!ptr) return NULL;
    jstring out = (*env)->NewStringUTF(env, ptr);
    spatiocad_free_string(ptr);
    return out;
}

static void throw_last_error(JNIEnv* env, const char* fallback) {
    jclass cls = (*env)->FindClass(env, "java/lang/IllegalStateException");
    char* err = spatiocad_last_error();
    const char* msg = err ? err : fallback;
    (*env)->ThrowNew(env, cls, msg);
    if (err) spatiocad_free_string(err);
}

JNIEXPORT jstring JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeVersion(JNIEnv* env, jclass clazz) {
    (void)clazz;
    return (*env)->NewStringUTF(env, spatiocad_version());
}

JNIEXPORT jstring JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeInit(JNIEnv* env, jclass clazz, jstring configJson) {
    (void)clazz;
    const char* cfg = (*env)->GetStringUTFChars(env, configJson, NULL);
    int32_t rc = spatiocad_init(cfg);
    (*env)->ReleaseStringUTFChars(env, configJson, cfg);
    if (rc != 0) {
        throw_last_error(env, "spatiocad_init failed");
        return NULL;
    }
    char* status = spatiocad_license_status_json();
    if (!status) {
        throw_last_error(env, "spatiocad_license_status_json failed");
        return NULL;
    }
    return take_jstring(env, status);
}

JNIEXPORT jlong JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeDocNew(JNIEnv* env, jclass clazz, jboolean metric) {
    (void)clazz;
    SpatioDoc* doc = spatiocad_doc_new(metric ? 1 : 0);
    if (!doc) {
        throw_last_error(env, "spatiocad_doc_new failed");
        return 0;
    }
    return (jlong)(uintptr_t)doc;
}

JNIEXPORT jlong JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeDocOpenBytes(JNIEnv* env, jclass clazz, jstring name, jbyteArray bytes) {
    (void)clazz;
    const char* c_name = (*env)->GetStringUTFChars(env, name, NULL);
    jsize len = (*env)->GetArrayLength(env, bytes);
    jbyte* raw = (*env)->GetByteArrayElements(env, bytes, NULL);
    SpatioDoc* doc = spatiocad_doc_open_bytes(c_name, (const uint8_t*)raw, (size_t)len);
    (*env)->ReleaseByteArrayElements(env, bytes, raw, JNI_ABORT);
    (*env)->ReleaseStringUTFChars(env, name, c_name);
    if (!doc) {
        throw_last_error(env, "spatiocad_doc_open_bytes failed");
        return 0;
    }
    return (jlong)(uintptr_t)doc;
}

JNIEXPORT jstring JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeDocInspect(JNIEnv* env, jclass clazz, jlong handle) {
    (void)clazz;
    SpatioDoc* doc = (SpatioDoc*)(uintptr_t)handle;
    char* json = spatiocad_doc_inspect_json(doc);
    if (!json) {
        throw_last_error(env, "spatiocad_doc_inspect_json failed");
        return NULL;
    }
    return take_jstring(env, json);
}

JNIEXPORT jstring JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeDocExec(JNIEnv* env, jclass clazz, jlong handle, jstring command, jstring paramsJson) {
    (void)clazz;
    SpatioDoc* doc = (SpatioDoc*)(uintptr_t)handle;
    const char* c_cmd = (*env)->GetStringUTFChars(env, command, NULL);
    const char* c_params = paramsJson ? (*env)->GetStringUTFChars(env, paramsJson, NULL) : NULL;
    char* res = spatiocad_doc_exec_json(doc, c_cmd, c_params);
    if (c_params) (*env)->ReleaseStringUTFChars(env, paramsJson, c_params);
    (*env)->ReleaseStringUTFChars(env, command, c_cmd);
    if (!res) {
        throw_last_error(env, "spatiocad_doc_exec_json failed");
        return NULL;
    }
    return take_jstring(env, res);
}

JNIEXPORT jbyteArray JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeDocExport(JNIEnv* env, jclass clazz, jlong handle, jstring formatOrName) {
    (void)clazz;
    SpatioDoc* doc = (SpatioDoc*)(uintptr_t)handle;
    const char* fmt = (*env)->GetStringUTFChars(env, formatOrName, NULL);
    uint8_t* out_bytes = NULL;
    size_t out_len = 0;
    int32_t rc = spatiocad_doc_export(doc, fmt, &out_bytes, &out_len);
    (*env)->ReleaseStringUTFChars(env, formatOrName, fmt);
    if (rc != 0) {
        throw_last_error(env, "spatiocad_doc_export failed");
        return NULL;
    }
    jbyteArray arr = (*env)->NewByteArray(env, (jsize)out_len);
    if (arr && out_bytes && out_len > 0) {
        (*env)->SetByteArrayRegion(env, arr, 0, (jsize)out_len, (const jbyte*)out_bytes);
    }
    if (out_bytes) spatiocad_free_bytes(out_bytes, out_len);
    return arr;
}

JNIEXPORT jstring JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeBuildEmbedUrl(JNIEnv* env, jclass clazz, jstring optionsJson) {
    (void)clazz;
    const char* opts = (*env)->GetStringUTFChars(env, optionsJson, NULL);
    char* url = spatiocad_build_embed_url(opts);
    (*env)->ReleaseStringUTFChars(env, optionsJson, opts);
    if (!url) {
        throw_last_error(env, "spatiocad_build_embed_url failed");
        return NULL;
    }
    return take_jstring(env, url);
}

JNIEXPORT void JNICALL
Java_com_spatiocad_sdk_SpatioCadNative_nativeDocClose(JNIEnv* env, jclass clazz, jlong handle) {
    (void)env;
    (void)clazz;
    if (handle != 0) {
        spatiocad_doc_close((SpatioDoc*)(uintptr_t)handle);
    }
}
