package app.parcel.apksharer

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.FileProvider
import java.io.File
import java.util.Locale

data class InstalledAppItem(
    val name: String,
    val packageName: String,
    val versionName: String,
    val sourceApkPath: String,
    val sizeBytes: Long,
    val isSystemApp: Boolean,
    val splitCount: Int
)

object ApkExtractor {
    @Suppress("DEPRECATION")
    fun loadInstalledApps(context: Context): List<InstalledAppItem> {
        val pm = context.packageManager
        val packages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getInstalledPackages(PackageManager.PackageInfoFlags.of(0L))
        } else {
            pm.getInstalledPackages(PackageManager.GET_META_DATA)
        }
        return packages.mapNotNull { pkg ->
            val appInfo = pkg.applicationInfo ?: return@mapNotNull null
            val sourceFile = File(appInfo.sourceDir)
            if (!sourceFile.exists()) return@mapNotNull null

            val splitCount = appInfo.splitSourceDirs?.size ?: 0
            InstalledAppItem(
                name = pm.getApplicationLabel(appInfo).toString(),
                packageName = pkg.packageName,
                versionName = pkg.versionName ?: "1.0",
                sourceApkPath = appInfo.sourceDir,
                sizeBytes = sourceFile.length(),
                isSystemApp = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0,
                splitCount = splitCount
            )
        }.sortedBy { it.name.lowercase(Locale.getDefault()) }
    }

    fun formatBytes(bytes: Long): String {
        if (bytes < 1024L) return "$bytes B"
        val kb = bytes / 1024.0
        if (kb < 1024.0) return String.format(Locale.US, "%.1f KB", kb)
        val mb = kb / 1024.0
        return String.format(Locale.US, "%.1f MB", mb)
    }

    fun extractAndShare(context: Context, app: InstalledAppItem): Result<File> = runCatching {
        val outDir = File(context.cacheDir, "apks").apply { mkdirs() }
        val safeName = app.name.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "app" }
        val safeVersion = app.versionName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "1.0" }
        val outFile = File(outDir, "${safeName}_${safeVersion}.apk")

        File(app.sourceApkPath).copyTo(outFile, overwrite = true)

        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            outFile
        )

        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/vnd.android.package-archive"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "${app.name} APK")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        val chooser = Intent.createChooser(shareIntent, "Share ${app.name} APK").apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
        outFile
    }
}
