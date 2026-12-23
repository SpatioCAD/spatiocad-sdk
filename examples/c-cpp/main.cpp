#include "SpatioCad.hpp"

#include <cstdlib>
#include <iostream>

int main() {
    // Optional: omit SPATIOCAD_API_KEY for keyless Demo Version mode, or set sc_live_... to remove watermarks.
    const char* env_key = std::getenv("SPATIOCAD_API_KEY");

    try {
        std::cout << "SpatioCAD C++ SDK version: " << spatiocad::Sdk::version() << "\n";
        spatiocad::InitOptions opts;
        if (env_key && *env_key) {
            opts.api_key = env_key;
        }
        opts.bundle_id = "com.spatiocad.example.cpp";
        auto status = spatiocad::Sdk::init(opts);
        std::cout << "License status: " << status << "\n";

        auto doc = spatiocad::Document::create_new(true);
        doc.exec_json("line", R"({"points":[[0,0],[5000,3200]]})");
        std::cout << "Inspect: " << doc.inspect_json() << "\n";
        auto dxf = doc.export_bytes("dxf");
        std::cout << "Exported DXF bytes: " << dxf.size() << "\n";
    } catch (const spatiocad::SdkError& ex) {
        std::cerr << "SDK error: " << ex.what() << "\n";
        return 1;
    }
    return 0;
}
