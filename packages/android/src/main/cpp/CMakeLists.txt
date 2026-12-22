cmake_minimum_required(VERSION 3.22.1)
project(spatiocad_jni LANGUAGES C)

set(SDK_ROOT "${CMAKE_CURRENT_LIST_DIR}/../../../../..")

add_library(spatiocad_ffi SHARED IMPORTED)
set_target_properties(spatiocad_ffi PROPERTIES
    IMPORTED_LOCATION "${SDK_ROOT}/native/android/${ANDROID_ABI}/libspatiocad_ffi.so"
)

add_library(spatiocad_jni SHARED spatiocad_jni.c)
target_include_directories(spatiocad_jni PRIVATE "${SDK_ROOT}/include")
target_link_libraries(spatiocad_jni PRIVATE spatiocad_ffi log)
