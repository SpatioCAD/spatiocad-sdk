#pragma once

#include "spatiocad.h"

#include <cstdint>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace spatiocad {

class SdkError : public std::runtime_error {
public:
    explicit SdkError(const std::string& msg) : std::runtime_error(msg) {}
};

namespace detail {
inline std::string take_owned_string(char* ptr) {
    if (!ptr) return {};
    std::string out(ptr);
    spatiocad_free_string(ptr);
    return out;
}

inline std::string last_error_or(const char* fallback) {
    char* err = spatiocad_last_error();
    return err ? take_owned_string(err) : std::string(fallback);
}

inline std::string json_escape(const std::string& raw) {
    std::string out = "\"";
    for (unsigned char c : raw) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default: out.push_back(static_cast<char>(c)); break;
        }
    }
    out += "\"";
    return out;
}
}  // namespace detail

struct InitOptions {
    std::string api_key;
    std::string bundle_id;
    std::string origin;
    std::string cache_dir;
    std::string endpoint = "https://spatiocad.com/api/sdk/activate";
};

class Document {
public:
    Document() = default;
    explicit Document(SpatioDoc* raw) : handle_(raw) {}
    Document(const Document&) = delete;
    Document& operator=(const Document&) = delete;
    Document(Document&& other) noexcept : handle_(other.handle_) { other.handle_ = nullptr; }
    Document& operator=(Document&& other) noexcept {
        if (this != &other) {
            close();
            handle_ = other.handle_;
            other.handle_ = nullptr;
        }
        return *this;
    }
    ~Document() { close(); }

    static Document create_new(bool metric = true) {
        SpatioDoc* doc = spatiocad_doc_new(metric ? 1 : 0);
        if (!doc) throw SdkError(detail::last_error_or("spatiocad_doc_new failed"));
        return Document(doc);
    }

    static Document open_bytes(const std::string& name, const std::vector<std::uint8_t>& bytes) {
        if (bytes.empty()) throw SdkError("bytes must not be empty");
        SpatioDoc* doc = spatiocad_doc_open_bytes(name.c_str(), bytes.data(), bytes.size());
        if (!doc) throw SdkError(detail::last_error_or("spatiocad_doc_open_bytes failed"));
        return Document(doc);
    }

    std::string inspect_json() const {
        ensure_open();
        char* json = spatiocad_doc_inspect_json(handle_);
        if (!json) throw SdkError(detail::last_error_or("spatiocad_doc_inspect_json failed"));
        return detail::take_owned_string(json);
    }

    std::string exec_json(const std::string& command, const std::string& params_json = {}) {
        ensure_open();
        const char* params_ptr = params_json.empty() ? nullptr : params_json.c_str();
        char* res = spatiocad_doc_exec_json(handle_, command.c_str(), params_ptr);
        if (!res) throw SdkError(detail::last_error_or("spatiocad_doc_exec_json failed"));
        return detail::take_owned_string(res);
    }

    std::vector<std::uint8_t> export_bytes(const std::string& format_or_name = "dxf") const {
        ensure_open();
        std::uint8_t* ptr = nullptr;
        std::size_t len = 0;
        if (spatiocad_doc_export(handle_, format_or_name.c_str(), &ptr, &len) != 0) {
            throw SdkError(detail::last_error_or("spatiocad_doc_export failed"));
        }
        std::vector<std::uint8_t> out;
        if (ptr && len > 0) {
            out.assign(ptr, ptr + len);
            spatiocad_free_bytes(ptr, len);
        }
        return out;
    }

    void close() noexcept {
        if (handle_) {
            spatiocad_doc_close(handle_);
            handle_ = nullptr;
        }
    }

private:
    void ensure_open() const {
        if (!handle_) throw SdkError("SpatioCAD Document is closed");
    }

    SpatioDoc* handle_ = nullptr;
};

class Sdk {
public:
    static std::string version() {
        const char* v = spatiocad_version();
        return v ? std::string(v) : std::string();
    }

    static std::string init(const InitOptions& opts) {
        if (opts.api_key.empty()) {
            throw SdkError("ERR_LICENSE_REQUIRED: api_key is required (https://spatiocad.com/account)");
        }
        std::string cfg = "{\"apiKey\":" + detail::json_escape(opts.api_key);
        if (!opts.bundle_id.empty()) cfg += ",\"bundleId\":" + detail::json_escape(opts.bundle_id);
        if (!opts.origin.empty()) cfg += ",\"origin\":" + detail::json_escape(opts.origin);
        if (!opts.cache_dir.empty()) cfg += ",\"cacheDir\":" + detail::json_escape(opts.cache_dir);
        if (!opts.endpoint.empty()) cfg += ",\"endpoint\":" + detail::json_escape(opts.endpoint);
        cfg += "}";

        if (spatiocad_init(cfg.c_str()) != 0) {
            throw SdkError(detail::last_error_or("spatiocad_init failed"));
        }
        return license_status_json();
    }

    static std::string license_status_json() {
        char* json = spatiocad_license_status_json();
        if (!json) throw SdkError(detail::last_error_or("SDK not initialized"));
        return detail::take_owned_string(json);
    }

    static std::string build_embed_url(const std::string& options_json) {
        char* url = spatiocad_build_embed_url(options_json.c_str());
        if (!url) throw SdkError(detail::last_error_or("spatiocad_build_embed_url failed"));
        return detail::take_owned_string(url);
    }
};

}  // namespace spatiocad
