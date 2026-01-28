plugins {
    id("org.springframework.boot") version "2.1.6.RELEASE"
    id("io.spring.dependency-management") version "1.1.4"
    id("org.jetbrains.kotlin.jvm") version "1.5.21"
    id("org.jetbrains.kotlin.plugin.spring") version "1.3.61"
    id("java")
}

group = "com.htmake"
version = "2.5.4"

java {
    sourceCompatibility = JavaVersion.VERSION_1_8
    targetCompatibility = JavaVersion.VERSION_1_8
}

repositories {
    mavenCentral()
    maven("https://jitpack.io")
    maven("https://gitlab.com/api/v4/projects/26729549/packages/maven")
    google()
    jcenter()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter")
    testImplementation("org.springframework.boot:spring-boot-starter-test")
    implementation("org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.5.21")
    implementation("io.vertx:vertx-core:3.8.1")
    implementation("io.vertx:vertx-lang-kotlin:3.8.1")
    implementation("io.vertx:vertx-lang-kotlin-coroutines:3.8.1")
    implementation("io.vertx:vertx-web:3.8.1")
    implementation("io.vertx:vertx-web-client:3.8.1")
    implementation("com.google.code.gson:gson:2.8.5")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin:2.13.+")
    implementation("io.github.microutils:kotlin-logging:1.6.24")
    implementation("uk.org.lidalia:sysout-over-slf4j:1.0.2")
    implementation("com.google.guava:guava:28.0-jre")
    implementation("com.squareup.okhttp3:okhttp:4.9.1")
    implementation("com.squareup.okhttp3:logging-interceptor:4.1.0")
    implementation("com.squareup.retrofit2:retrofit:2.6.1")
    implementation("com.julienviet:retrofit-vertx:1.1.3")
    implementation(fileTree("src/lib").include("rhino-*.jar"))
    implementation("org.jsoup:jsoup:1.14.1")
    implementation("cn.wanghaomiao:JsoupXpath:2.5.0")
    implementation("com.jayway.jsonpath:json-path:2.6.0")
    implementation(fileTree("src/lib").include("xmlpull-*.jar"))
    implementation("cn.hutool:hutool-crypto:5.8.0.M1")
}

tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinCompile> {
    kotlinOptions.jvmTarget = "1.8"
}
tasks.withType<JavaExec> {
    jvmArgs("--add-opens", "java.base/java.io=ALL-UNNAMED")
}
