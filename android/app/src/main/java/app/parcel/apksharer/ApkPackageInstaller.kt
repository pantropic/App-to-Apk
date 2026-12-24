package app.parcel.apksharer

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import org.json.JSONObject
import java.io.BufferedInputStream
import java.util.Locale
import java.util.zip.ZipInputStream

enum class InstallPackageFormat(val label: String) {
    APK("APK"),
    SPLIT_APK("Split APK"),
    XAPK("XAPK"),
    APKS("APKS"),
    APKM("APKM")
}

data class InspectedPackageEntry(
    val id: String,
    val name: String,
    val sizeBytes: Long,
    val isBase: Boolean,
    val selected: Boolean = true,
    val sourceUri: Uri? = null
)

data class InspectedInstallBundle(
    val displayName: String,
    val packageName: String,
    val versionName: String,
    val format: InstallPackageFormat,
    val totalBytes: Long,
    val entries: List<InspectedPackageEntry>,
    val hasObbAssets: Boolean,
    val warnings: List<String>,
    val sourceUris: List<Uri>
)

object ApkPackageInstaller {
    private fun queryUriMeta(context: Context, uri: Uri): Pair<String, Long> {
        var name = uri.lastPathSegment?.substringAfterLast('/') ?: "package.apk"
        var size = -1L
        runCatching {
            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (nameIdx >= 0) {
                        cursor.getString(nameIdx)?.takeIf { it.isNotBlank() }?.let { name = it }
                    }
                    if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                        size = cursor.getLong(sizeIdx)
                    }
                }
            }
        }
        return name to size
    }

    fun detectFormat(filenames: List<String>): InstallPackageFormat? {
        if (filenames.isEmpty()) return null
        val lower = filenames.map { it.lowercase(Locale.US) }
        if (lower.size > 1) {
            return if (lower.all { it.endsWith(".apk") }) InstallPackageFormat.SPLIT_APK else null
        }
        val first = lower.first()
        return when {
            first.endsWith(".xapk") -> InstallPackageFormat.XAPK
            first.endsWith(".apks") -> InstallPackageFormat.APKS
            first.endsWith(".apkm") -> InstallPackageFormat.APKM
            first.endsWith(".apk") -> InstallPackageFormat.APK
            else -> null
        }
    }

    fun inspectBundles(context: Context, uris: List<Uri>): Result<InspectedInstallBundle> = runCatching {
        require(uris.isNotEmpty()) { "No files selected." }
        val metas = uris.map { queryUriMeta(context, it) }
        val names = metas.map { it.first }
        val format = detectFormat(names)
            ?: error("Unsupported files. Pick .apk, .xapk, .apks, .apkm, or multiple .apk splits.")

        val warnings = mutableListOf<String>()

        if (format == InstallPackageFormat.APK || format == InstallPackageFormat.SPLIT_APK) {
            val entries = metas.mapIndexed { index, (fileName, fileSize) ->
                InspectedPackageEntry(
                    id = "uri_${index}_$fileName",
                    name = fileName,
                    sizeBytes = fileSize.coerceAtLeast(0L),
                    isBase = fileName.lowercase(Locale.US).contains("base") || metas.size == 1,
                    selected = true,
                    sourceUri = uris[index]
                )
            }.sortedByDescending { it.isBase }
            if (format == InstallPackageFormat.SPLIT_APK && entries.none { it.isBase }) {
                warnings += "No base.apk detected in selection; ensure the base APK is included."
            }
            val primaryName = names.first().substringBeforeLast('.')
            return@runCatching InspectedInstallBundle(
                displayName = primaryName.replace('_', ' '),
                packageName = if (format == InstallPackageFormat.SPLIT_APK) {
                    "${entries.size} split APKs ready"
                } else {
                    "Standalone APK package"
                },
                versionName = "Local file",
                format = format,
                totalBytes = entries.sumOf { it.sizeBytes },
                entries = entries,
                hasObbAssets = false,
                warnings = warnings,
                sourceUris = uris
            )
        }

        // Container archive (.xapk, .apks, .apkm)
        val archiveUri = uris.first()
        val archiveSize = metas.first().second.coerceAtLeast(0L)
        var parsedName: String? = null
        var parsedPackage: String? = null
        var parsedVersion: String? = null
        var hasObb = false
        val apkEntries = mutableListOf<InspectedPackageEntry>()

        context.contentResolver.openInputStream(archiveUri)?.use { rawIn ->
            ZipInputStream(BufferedInputStream(rawIn)).use { zipIn ->
                var entry = zipIn.nextEntry
                while (entry != null) {
                    val entryName = entry.name
                    val lowerName = entryName.lowercase(Locale.US)
                    if (!entry.isDirectory) {
                        when {
                            lowerName.endsWith(".apk") -> {
                                apkEntries += InspectedPackageEntry(
                                    id = entryName,
                                    name = entryName,
                                    sizeBytes = entry.size.coerceAtLeast(0L),
                                    isBase = lowerName == "base.apk" ||
                                        lowerName.endsWith("/base.apk") ||
                                        lowerName.contains("base-master"),
                                    selected = true,
                                    sourceUri = null
                                )
                            }
                            lowerName.endsWith(".obb") -> {
                                hasObb = true
                            }
                            lowerName == "manifest.json" || lowerName == "info.json" -> {
                                val text = zipIn.readBytes().toString(Charsets.UTF_8)
                                runCatching {
                                    val json = JSONObject(text)
                                    parsedName = json.optString("name")
                                        .ifBlank { json.optString("app_name") }
                                        .takeIf { it.isNotBlank() } ?: parsedName
                                    parsedPackage = json.optString("package_name")
                                        .ifBlank { json.optString("pname") }
                                        .takeIf { it.isNotBlank() } ?: parsedPackage
                                    parsedVersion = json.optString("version_name")
                                        .ifBlank { json.optString("release_version") }
                                        .takeIf { it.isNotBlank() } ?: parsedVersion
                                }
                            }
                        }
                    }
                    zipIn.closeEntry()
                    entry = zipIn.nextEntry
                }
            }
        } ?: error("Could not read selected archive.")

        if (apkEntries.isEmpty()) {
            if (format == InstallPackageFormat.APKM) {
                error("No readable .apk entries found. Encrypted .apkm files must be unpacked first.")
            } else {
                error("No .apk entries found inside ${names.first()}.")
            }
        }
        if (hasObb) {
            warnings += "This archive has OBB data files. Parcel installs only the APKs, so the app may need its OBB files copied separately."
        }

        val sortedEntries = apkEntries.sortedByDescending { it.isBase }
        InspectedInstallBundle(
            displayName = parsedName ?: names.first().substringBeforeLast('.').replace('_', ' '),
            packageName = parsedPackage ?: "${sortedEntries.size} split APKs inside ${format.label}",
            versionName = parsedVersion ?: "Bundle",
            format = format,
            totalBytes = archiveSize.takeIf { it > 0L } ?: sortedEntries.sumOf { it.sizeBytes },
            entries = sortedEntries,
            hasObbAssets = hasObb,
            warnings = warnings,
            sourceUris = uris
        )
    }

    fun installBundle(
        context: Context,
        bundle: InspectedInstallBundle,
        selectedEntryIds: Set<String>,
        onProgress: (Float) -> Unit
    ): Result<Unit> = runCatching {
        val packageInstaller = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(
            PackageInstaller.SessionParams.MODE_FULL_INSTALL
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }

        val sessionId = packageInstaller.createSession(params)
        val session = packageInstaller.openSession(sessionId)

        try {
            if (bundle.format == InstallPackageFormat.APK ||
                bundle.format == InstallPackageFormat.SPLIT_APK
            ) {
                val activeEntries = bundle.entries.filter { it.id in selectedEntryIds }
                require(activeEntries.isNotEmpty()) { "Select at least one APK file to install." }

                activeEntries.forEachIndexed { index, entry ->
                    val uri = entry.sourceUri ?: error("Missing URI for ${entry.name}")
                    val safeSplitName = "split_${index}_${entry.name.replace(Regex("[^a-zA-Z0-9._-]"), "_")}"
                    val lengthHint = if (entry.sizeBytes > 0L) entry.sizeBytes else -1L
                    context.contentResolver.openInputStream(uri)?.use { input ->
                        session.openWrite(safeSplitName, 0, lengthHint).use { output ->
                            input.copyTo(output, bufferSize = 32 * 1024)
                            session.fsync(output)
                        }
                    } ?: error("Unable to open ${entry.name}")
                    onProgress((index + 1).toFloat() / activeEntries.size.toFloat())
                }
            } else {
                val targetNames = bundle.entries
                    .filter { it.id in selectedEntryIds }
                    .map { it.name }
                    .toSet()
                require(targetNames.isNotEmpty()) { "Select at least one APK split inside the archive." }
                var written = 0
                val archiveUri = bundle.sourceUris.first()

                context.contentResolver.openInputStream(archiveUri)?.use { rawIn ->
                    ZipInputStream(BufferedInputStream(rawIn)).use { zipIn ->
                        var zipEntry = zipIn.nextEntry
                        while (zipEntry != null) {
                            if (!zipEntry.isDirectory && zipEntry.name in targetNames) {
                                val safeSplitName = "bundle_${written}_${
                                    zipEntry.name.substringAfterLast('/')
                                        .replace(Regex("[^a-zA-Z0-9._-]"), "_")
                                }"
                                val lengthHint = if (zipEntry.size > 0L) zipEntry.size else -1L
                                session.openWrite(safeSplitName, 0, lengthHint).use { output ->
                                    zipIn.copyTo(output, bufferSize = 32 * 1024)
                                    session.fsync(output)
                                }
                                written++
                                onProgress((written.toFloat() / targetNames.size.toFloat()).coerceIn(0f, 1f))
                            }
                            zipIn.closeEntry()
                            zipEntry = zipIn.nextEntry
                        }
                    }
                } ?: error("Unable to read archive stream.")

                require(written > 0) { "No selected APK entries were written to the install session." }
            }

            val callbackIntent = Intent(context, InstallStatusReceiver::class.java)
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            } else {
                PendingIntent.FLAG_UPDATE_CURRENT
            }
            val pendingIntent = PendingIntent.getBroadcast(
                context,
                sessionId,
                callbackIntent,
                flags
            )
            session.commit(pendingIntent.intentSender)
        } catch (err: Throwable) {
            runCatching { session.abandon() }
            throw err
        } finally {
            runCatching { session.close() }
        }
    }
}
