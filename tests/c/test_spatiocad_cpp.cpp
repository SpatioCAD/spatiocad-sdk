#include "SpatioCad.hpp"

#include <cassert>
#include <cstdint>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

static void assert_contains(const std::string& haystack, const std::string& needle, const char* label) {
    if (haystack.find(needle) == std::string::npos) {
        std::cerr << "FAIL [" << label << "]: expected '" << needle << "' in '" << haystack << "'\n";
        std::exit(1);
    }
}

static void assert_bytes_not_contains(const std::vector<std::uint8_t>& buf, const std::string& needle, const char* label) {
    std::string as_str(buf.begin(), buf.end());
    if (as_str.find(needle) != std::string::npos) {
        std::cerr << "FAIL [" << label << "]: did not expect '" << needle << "' in exported bytes\n";
        std::exit(1);
    }
}

int main(int argc, char** argv) {
    const std::string reject_endpoint = argc > 1 ? argv[1] : "http://127.0.0.1:9/reject";
    const std::string forged_endpoint = argc > 2 ? argv[2] : "http://127.0.0.1:9/forged";

    // 1. Version check
    const std::string ver = spatiocad::Sdk::version();
    assert(!ver.empty());
    std::cout << "[PASS C++] Sdk::version() => " << ver << "\n";

    // 2. Capture std::clog to verify R3 message from C++ header on keyless Sdk::init({})
    std::ostringstream clog_buf;
    auto* orig_clog = std::clog.rdbuf(clog_buf.rdbuf());
    std::string status;
    try {
        status = spatiocad::Sdk::init({});
    } catch (...) {
        std::clog.rdbuf(orig_clog);
        throw;
    }
    std::clog.rdbuf(orig_clog);
    const std::string clog_out = clog_buf.str();
    std::cerr << clog_out;
    assert_contains(clog_out, "Demo Version", "cpp_r3_demo");
    assert_contains(clog_out, "https://spatiocad.com/account", "cpp_r3_url");

    assert_contains(status, "\"initialized\":true", "cpp_init_true");
    assert_contains(status, "\"mode\":\"demo\"", "cpp_mode_demo");
    assert_contains(status, "\"demoWatermark\":true", "cpp_demo_watermark");
    std::cout << "[PASS C++] Sdk::init({}) enabled keyless demo mode and logged R3 notice\n";

    // 3. Create drawing, exec line, export watermarked SVG/PNG/PDF and clean DXF, reopen DXF
    {
        auto doc = spatiocad::Document::create_new(true);
        doc.exec_json("line", R"({"points":[[0,0],[1200,400]]})");
        const std::string insp = doc.inspect_json();
        assert_contains(insp, "\"entityCount\":1", "cpp_inspect");

        auto svg = doc.export_bytes("svg");
        std::string svg_str(svg.begin(), svg.end());
        assert_contains(svg_str, "spatiocad-demo-watermark", "cpp_svg_id");
        assert_contains(svg_str, "Demo Version", "cpp_svg_text");

        auto png = doc.export_bytes("png");
        assert(png.size() > 2000);
        assert(png[0] == 0x89 && png[1] == 'P' && png[2] == 'N' && png[3] == 'G');

        auto pdf = doc.export_bytes("pdf");
        assert(pdf.size() > 1500);
        assert(pdf[0] == '%' && pdf[1] == 'P' && pdf[2] == 'D' && pdf[3] == 'F');

        auto dxf = doc.export_bytes("dxf");
        assert(dxf.size() > 100);
        assert_bytes_not_contains(dxf, "Demo Version", "cpp_dxf_clean_text");
        assert_bytes_not_contains(dxf, "spatiocad-demo-watermark", "cpp_dxf_clean_id");

        auto reopened = spatiocad::Document::open_bytes("cpp_roundtrip.dxf", dxf);
        assert_contains(reopened.inspect_json(), "\"entityCount\":1", "cpp_reopen_inspect");
    }
    std::cout << "[PASS C++] watermarked SVG/PNG/PDF + clean DXF + open_bytes passed\n";

    // 4. Explicit invalid key throws SdkError and blocks Document::create_new / license_status_json until init({})
    spatiocad::InitOptions bad_opts;
    bad_opts.api_key = "sc_live_invalid_test";
    bad_opts.endpoint = reject_endpoint;
    bool rejected = false;
    try {
        spatiocad::Sdk::init(bad_opts);
    } catch (const spatiocad::SdkError& ex) {
        assert_contains(ex.what(), "401", "cpp_invalid_401");
        rejected = true;
    }
    assert(rejected);

    bool doc_blocked = false;
    try {
        (void)spatiocad::Document::create_new(true);
    } catch (const spatiocad::SdkError&) {
        doc_blocked = true;
    }
    assert(doc_blocked);

    bool status_blocked = false;
    try {
        (void)spatiocad::Sdk::license_status_json();
    } catch (const spatiocad::SdkError&) {
        status_blocked = true;
    }
    assert(status_blocked);
    std::cout << "[PASS C++] explicit invalid key threw SdkError and blocked operations\n";

    // 5. Forged Ed25519 cert rejected
    spatiocad::InitOptions forged_opts;
    forged_opts.api_key = "sc_live_eu_forged_test";
    forged_opts.endpoint = forged_endpoint;
    bool forged_rejected = false;
    try {
        spatiocad::Sdk::init(forged_opts);
    } catch (const spatiocad::SdkError&) {
        forged_rejected = true;
    }
    assert(forged_rejected);

    // 6. Recover keyless demo mode via Sdk::init({})
    const std::string recovered = spatiocad::Sdk::init({});
    assert_contains(recovered, "\"mode\":\"demo\"", "cpp_recover_mode");
    assert_contains(recovered, "\"demoWatermark\":true", "cpp_recover_watermark");
    auto doc2 = spatiocad::Document::create_new(true);
    assert_contains(doc2.inspect_json(), "\"entityCount\":0", "cpp_recover_doc");
    std::cout << "[PASS C++] Sdk::init({}) recovered keyless demo mode\n";

    return 0;
}
