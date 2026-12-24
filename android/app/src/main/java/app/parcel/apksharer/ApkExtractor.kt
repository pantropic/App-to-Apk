package app.parcel.apksharer

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import androidx.core.content.FileProvider
import androidx.documentfile.provider.DocumentFile
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.Locale
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

data class InstalledAppItem(
    val name: String,
    val packageName: String,
    val versionName: String,
    val sourceApkPath: String,
    val splitApkPaths: List<String>,
    val sizeBytes: Long,
    val isSystemApp: Boolean
) {
    val isSplitApp: Boolean
        get() = splitApkPaths.isNotEmpty()
}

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
            val sourceDir = appInfo.sourceDir ?: return@mapNotNull null
            val baseFile = File(sourceDir)
            if (!baseFile.exists()) return@mapNotNull null

            val splitPaths = appInfo.splitSourceDirs
                ?.filter { File(it).exists() }
                ?: emptyList()

            val totalBytes = baseFile.length() + splitPaths.sumOf { File(it).length() }

            InstalledAppItem(
                name = pm.getApplicationLabel(appInfo).toString(),
                packageName = pkg.packageName,
                versionName = pkg.versionName?.takeIf { it.isNotBlank() } ?: "1.0",
                sourceApkPath = sourceDir,
                splitApkPaths = splitPaths,
                sizeBytes = totalBytes,
                isSystemApp = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
            )
        }.sortedBy { it.name.lowercase(Locale.getDefault()) }
    }

    fun loadAppIconBitmap(context: Context, packageName: String, sizePx: Int = 96): Bitmap? {
        return runCatching {
            val drawable: Drawable = context.packageManager.getApplicationIcon(packageName)
            if (drawable is BitmapDrawable && drawable.bitmap != null) {
                drawable.bitmap
            } else {
                val width = drawable.intrinsicWidth.takeIf { it > 0 } ?: sizePx
                val height = drawable.intrinsicHeight.takeIf { it > 0 } ?: sizePx
                val bitmap = Bitmap.createBitmap(
                    width.coerceAtMost(sizePx),
                    height.coerceAtMost(sizePx),
                    Bitmap.Config.ARGB_8888
                )
                val canvas = Canvas(bitmap)
                drawable.setBounds(0, 0, canvas.width, canvas.height)
                drawable.draw(canvas)
                bitmap
            }
        }.getOrNull()
    }

    fun formatBytes(bytes: Long): String {
        if (bytes < 1024L) return "$bytes B"
        val kb = bytes / 1024.0
        if (kb < 1024.0) return String.format(Locale.US, "%.1f KB", kb)
        val mb = kb / 1024.0
        return String.format(Locale.US, "%.1f MB", mb)
    }

    private fun sanitize(value: String, fallback: String): String {
        return value.replace(Regex("[^a-zA-Z0-9._-]"), "_")
            .replace(Regex("_+"), "_")
            .trim('_')
            .ifBlank { fallback }
    }

    /**
     * Extracts the app's APK locally into app cache (no internet required).
     * If [bundleSplits] is true and the app has split APKs, packages base + splits into a .apks zip.
     */
    fun extractAppFile(
        context: Context,
        app: InstalledAppItem,
        bundleSplits: Boolean = false
    ): Result<File> = runCatching {
        val outDir = File(context.cacheDir, "apks").apply { mkdirs() }
        val safeName = sanitize(app.name, "app")
        val safeVersion = sanitize(app.versionName, "1.0")

        if (bundleSplits && app.isSplitApp) {
            val outFile = File(outDir, "${safeName}_${safeVersion}.apks")
            ZipOutputStream(BufferedOutputStream(FileOutputStream(outFile))).use { zipOut ->
                val allFiles = listOf(File(app.sourceApkPath)) + app.splitApkPaths.map { File(it) }
                allFiles.forEachIndexed { index, file ->
                    val entryName = if (index == 0) "base.apk" else file.name
                    zipOut.putNextEntry(ZipEntry(entryName))
                    BufferedInputStream(FileInputStream(file)).use { input ->
                        input.copyTo(zipOut, bufferSize = 32 * 1024)
                    }
                    zipOut.closeEntry()
                }
            }
            outFile
        } else {
            val outFile = File(outDir, "${safeName}_${safeVersion}.apk")
            File(app.sourceApkPath).copyTo(outFile, overwrite = true)
            outFile
        }
    }

    fun getReadableDirectoryName(context: Context, treeUri: Uri): String {
        val docTree = DocumentFile.fromTreeUri(context, treeUri)
        val docName = docTree?.name
        if (!docName.isNullOrBlank()) return docName
        val treeId = runCatching { DocumentsContract.getTreeDocumentId(treeUri) }.getOrNull()
        if (!treeId.isNullOrBlank()) {
            return treeId.substringAfter(':', treeId)
        }
        return treeUri.lastPathSegment ?: "Selected folder"
    }

    fun hasWritableTreeAccess(context: Context, treeUri: Uri): Boolean {
        val hasPerm = context.contentResolver.persistedUriPermissions.any {
            it.uri == treeUri && it.isWritePermission
        }
        if (!hasPerm) return false
        val dir = DocumentFile.fromTreeUri(context, treeUri) ?: return false
        return dir.exists() && dir.canWrite()
    }

    /**
     * Removes extracted APK cache files older than 1 hour to keep storage tidy.
     */
    fun cleanupStaleCache(context: Context, maxAgeMs: Long = 3_600_000L) {
        val outDir = File(context.cacheDir, "apks")
        if (!outDir.exists()) return
        val cutoff = System.currentTimeMillis() - maxAgeMs
        outDir.listFiles()?.forEach { file ->
            if (file.isFile && file.lastModified() < cutoff) {
                runCatching { file.delete() }
            }
        }
    }

    /**
     * Saves the extracted APK/APKS file directly into the persisted SAF directory URI.
     */
    fun saveFileToDirectory(
        context: Context,
        treeUri: Uri,
        sourceFile: File
    ): Result<String> = runCatching {
        val dir = DocumentFile.fromTreeUri(context, treeUri)
            ?: error("Save folder is no longer accessible.")
        if (!dir.exists() || !dir.canWrite()) {
            error("Cannot write to the selected save folder.")
        }

        // Use "*/*" for .apks so DocumentsProvider does not append ".bin".
        val mimeType = if (sourceFile.extension.equals("apk", ignoreCase = true)) {
            "application/vnd.android.package-archive"
        } else {
            "*/*"
        }

        dir.findFile(sourceFile.name)?.delete()
        val destDoc = dir.createFile(mimeType, sourceFile.name)
            ?: error("Could not create ${sourceFile.name} in selected folder.")

        runCatching {
            context.contentResolver.openOutputStream(destDoc.uri, "w")?.use { output ->
                BufferedInputStream(FileInputStream(sourceFile)).use { input ->
                    input.copyTo(output, bufferSize = 32 * 1024)
                }
            } ?: error("Failed to open output stream for ${sourceFile.name}.")
        }.onFailure { runCatching { destDoc.delete() } }.getOrThrow()

        val folderName = getReadableDirectoryName(context, treeUri)
        runCatching { sourceFile.delete() }
        "$folderName/${sourceFile.name}"
    }

    fun shareFile(context: Context, app: InstalledAppItem, file: File) {
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file
        )
        val mimeType = if (file.extension.equals("apks", ignoreCase = true)) {
            "application/octet-stream"
        } else {
            "application/vnd.android.package-archive"
        }

        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "${app.name} (${file.name})")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        val chooser = Intent.createChooser(shareIntent, "Share ${file.name}").apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
    }
}
