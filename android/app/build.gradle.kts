import com.android.build.api.dsl.ApplicationExtension

plugins { id("com.android.application") }

// A versão é a mesma do site (src/app.js).
val versao = Regex("VERSAO = '([0-9.]+)'").find(rootProject.file("../src/app.js").readText())!!.groupValues[1]
val partes = versao.split(".").map { it.toInt() }
// Sem a chave de assinatura, sai o "Central teste", que instala ao lado do aplicativo de verdade.
val chave = rootProject.file("chave.jks")

// A página vai inteira dentro do APK.
val pagina = tasks.register<Sync>("pagina") {
    from(rootProject.file("..")) { include("index.html", "estilo.css", "app.js", "manifest.webmanifest", "icone-192.png", "fontes/**") }
    into(layout.buildDirectory.dir("pagina/www"))
}

configure<ApplicationExtension> {
    namespace = "app.central.cidade"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.central.cidade"
        minSdk = 26
        targetSdk = 35
        versionCode = partes[0] * 10000 + partes[1] * 100 + partes[2]
        versionName = versao
        resValue("string", "nome", if (chave.exists()) "Central" else "Central teste")
        if (!chave.exists()) applicationIdSuffix = ".teste"
    }
    signingConfigs {
        create("dono") {
            if (chave.exists()) {
                storeFile = chave
                storePassword = System.getenv("ANDROID_KEYSTORE_PASS")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEYSTORE_PASS")
            }
        }
    }
    buildTypes {
        getByName("release") { isMinifyEnabled = false; signingConfig = signingConfigs.getByName(if (chave.exists()) "dono" else "debug") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildFeatures { buildConfig = true; resValues = true }
    sourceSets.getByName("main").assets.directories.add(layout.buildDirectory.dir("pagina").get().asFile.path)
    dependenciesInfo { includeInApk = false; includeInBundle = false }
}
tasks.named("preBuild") { dependsOn(pagina) }
