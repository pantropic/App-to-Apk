package app.parcel.apksharer

import android.content.Context
import android.net.Uri

enum class ThemeMode(val label: String) {
    SYSTEM("System"),
    LIGHT("Light"),
    DARK("Dark")
}

data class ParcelSettings(
    val saveTreeUri: String? = null,
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val useMaterial3: Boolean = true,
    val matchSystemColors: Boolean = true
)

object ParcelPrefs {
    const val GITHUB_REPO_URL = "https://github.com/pantropic/App-to-Apk"
    const val VERSION_LABEL = "v2.0.0"

    private const val PREFS_NAME = "parcel_v2_prefs"
    private const val KEY_SAVE_TREE_URI = "save_tree_uri"
    private const val KEY_THEME_MODE = "theme_mode"
    private const val KEY_USE_M3 = "use_material_3"
    private const val KEY_MATCH_SYSTEM_COLORS = "match_system_colors"

    fun load(context: Context): ParcelSettings {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val rawMode = prefs.getString(KEY_THEME_MODE, ThemeMode.SYSTEM.name)
        val mode = ThemeMode.entries.firstOrNull { it.name == rawMode } ?: ThemeMode.SYSTEM
        return ParcelSettings(
            saveTreeUri = prefs.getString(KEY_SAVE_TREE_URI, null),
            themeMode = mode,
            useMaterial3 = prefs.getBoolean(KEY_USE_M3, true),
            matchSystemColors = prefs.getBoolean(KEY_MATCH_SYSTEM_COLORS, true)
        )
    }

    fun save(context: Context, settings: ParcelSettings) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().apply {
            if (settings.saveTreeUri.isNullOrBlank()) {
                remove(KEY_SAVE_TREE_URI)
            } else {
                putString(KEY_SAVE_TREE_URI, settings.saveTreeUri)
            }
            putString(KEY_THEME_MODE, settings.themeMode.name)
            putBoolean(KEY_USE_M3, settings.useMaterial3)
            putBoolean(KEY_MATCH_SYSTEM_COLORS, settings.matchSystemColors)
            apply()
        }
    }

    fun parseTreeUri(uriString: String?): Uri? {
        if (uriString.isNullOrBlank()) return null
        return runCatching { Uri.parse(uriString) }.getOrNull()
    }
}
