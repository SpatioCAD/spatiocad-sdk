cmake_minimum_required(VERSION 3.20)
project(spatiocad_cpp LANGUAGES C CXX)

set(SPATIOCAD_SDK_ROOT "${CMAKE_CURRENT_LIST_DIR}/../..")

add_library(spatiocad_cpp INTERFACE)
target_compile_features(spatiocad_cpp INTERFACE cxx_std_17)
target_include_directories(spatiocad_cpp INTERFACE
  "${CMAKE_CURRENT_LIST_DIR}/include"
  "${SPATIOCAD_SDK_ROOT}/include"
)

if(WIN32)
  if(MSVC)
    target_link_libraries(spatiocad_cpp INTERFACE "${SPATIOCAD_SDK_ROOT}/native/win-x64/spatiocad_ffi.dll.lib")
  else()
    target_link_libraries(spatiocad_cpp INTERFACE "${SPATIOCAD_SDK_ROOT}/native/win-x64/libspatiocad_ffi.dll.a")
  endif()
elseif(APPLE)
  target_link_libraries(spatiocad_cpp INTERFACE "${SPATIOCAD_SDK_ROOT}/native/macos-universal/libspatiocad_ffi.dylib")
else()
  target_link_libraries(spatiocad_cpp INTERFACE "${SPATIOCAD_SDK_ROOT}/native/linux-x64/libspatiocad_ffi.so")
endif()
