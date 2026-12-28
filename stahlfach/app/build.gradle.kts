plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val buildNumber = (System.getenv("BUILD_NUMBER") ?: "1").toInt()

// Derselbe passwortgeschützte Schlüssel wie beim Browser-Tresor. Das Passwort
// kommt nur aus dem GitHub-Secret ANDROID_SIGNING_PASSWORD; ohne Passwort wird
// mit dem Debug-Schlüssel signiert und nicht veröffentlicht.
val signingPassword: String? = System.getenv("ANDROID_SIGNING_PASSWORD")?.takeIf { it.isNotEmpty() }

android {
    namespace = "com.quickweb.stahlfach"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.quickweb.stahlfach"
        minSdk = 29
        targetSdk = 36
        versionCode = buildNumber
        versionName = "1.0.$buildNumber"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        if (signingPassword != null) {
            create("release") {
                storeFile = rootProject.file("../android/signing/release.p12")
                storeType = "pkcs12"
                storePassword = signingPassword
                keyAlias = "browser"
                keyPassword = signingPassword
            }
        }
    }

    buildTypes {
        release {
            // Ohne R8: ausgeliefert wird genau der Code, der auch getestet wurde.
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
            ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    lint {
        checkReleaseBuilds = false
    }

    // Die verschlüsselte Abhängigkeitsliste für den Play Store gehört nicht in
    // eine App, deren Inhalt jeder nachprüfen können soll.
    dependenciesInfo {
        includeInApk = false
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.09.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.core:core-ktx:1.17.0")

    implementation("net.zetetic:sqlcipher-android:4.22.0@aar")
    implementation("androidx.sqlite:sqlite:2.6.0")
    implementation("com.lambdapioneer.argon2kt:argon2kt:1.6.0")

    implementation("androidx.media3:media3-exoplayer:1.8.0")
    implementation("androidx.media3:media3-ui:1.8.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.bouncycastle:bcprov-jdk18on:1.82")

    androidTestImplementation(platform("androidx.compose:compose-bom:2025.09.00"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test:rules:1.7.0")
    androidTestImplementation("androidx.test.uiautomator:uiautomator:2.3.0")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
