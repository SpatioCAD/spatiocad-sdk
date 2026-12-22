cmake_minimum_required(VERSION 3.20)
project(spatiocad_cpp_demo LANGUAGES C CXX)

add_subdirectory(../../packages/cpp spatiocad_cpp_build)

add_executable(demo_c main.c)
target_link_libraries(demo_c PRIVATE spatiocad_cpp)

add_executable(demo_cpp main.cpp)
target_link_libraries(demo_cpp PRIVATE spatiocad_cpp)
