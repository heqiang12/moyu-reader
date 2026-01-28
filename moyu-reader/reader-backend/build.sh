#!/bin/bash

oldJAVAHome=$JAVA_HOME

task=$1

version=""

checkJava()
{
    if [ -d /Library/Java/JavaVirtualMachines/openjdk-11.jdk/Contents/Home ]; then
        export JAVA_HOME=/Library/Java/JavaVirtualMachines/openjdk-11.jdk/Contents/Home
    fi

    javaVersion=$(java -version 2>&1 | sed -n ';s/.* version "\(.*\)\.\(.*\)\..*".*/\1\2/p;')

    if [[ "$javaVersion" -lt "110" ]]; then
        echo "Java version must not lower than 11.0"
        exit 1
    fi
}

getVersion()
{
    version=$(grep -Eo "^version = .*" $1 | grep -Eo "['\"].*['\"]" | tr -d "'\"")
}

getVersion ./build.gradle.kts

case $task in
    build)
        checkJava
        ./gradlew build
    ;;
    serve)
        checkJava
        port=$2
        if [[ -z "$port" ]]; then
            port=43967
        fi
        ./gradlew bootJar --info
        if test $? -eq 0; then
            shift
            shift
            java -jar build/libs/reader-backend-$version.jar --reader.server.port=$port $@
        fi
    ;;
    cli)
        checkJava
        shift
        export JAVA_HOME=$oldJAVAHome
        ./gradlew $@
    ;;
    *)
        echo "
USAGE: ./build.sh build|serve|cli

build   编译后端服务
serve   服务端编译运行
cli     后端打包命令
"
    ;;
esac

export JAVA_HOME=$oldJAVAHome
