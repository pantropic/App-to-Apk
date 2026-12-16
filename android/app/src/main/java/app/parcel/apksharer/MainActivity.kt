package app.parcel.apksharer

import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Shapes
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.LifecycleOwner
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private enum class MainTab(val label: String) {
    APPS("Apps"),
    INSTALLER("Installer"),
    SETTINGS("Settings")
}

private enum class AppFilterMode(val label: String) {
    USER("User"),
    SYSTEM("System"),
    ALL("All")
}

private enum class PendingActionType {
    SAVE,
    SHARE
}

private data class PendingSaveRequest(
    val app: InstalledAppItem,
    val bundleSplits: Boolean
)

private val ParcelLightColorScheme = lightColorScheme(
    primary = Color(0xFF266A41),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFAEF2BE),
    onPrimaryContainer = Color(0xFF00210E),
    secondaryContainer = Color(0xFFD3E8D4),
    onSecondaryContainer = Color(0xFF0E1F13),
    surface = Color(0xFFF7FBF4),
    surfaceContainerLow = Color(0xFFF1F5EE),
    surfaceContainer = Color(0xFFEBF0E8),
    surfaceContainerHigh = Color(0xFFE5EAE2),
    onSurface = Color(0xFF181D18),
    onSurfaceVariant = Color(0xFF424940),
    outlineVariant = Color(0xFFC2C9BD)
)

private val ParcelDarkColorScheme = darkColorScheme(
    primary = Color(0xFF93D5A4),
    onPrimary = Color(0xFF00391B),
    primaryContainer = Color(0xFF06522B),
    onPrimaryContainer = Color(0xFFAEF2BE),
    secondaryContainer = Color(0xFF384B3C),
    onSecondaryContainer = Color(0xFFD3E8D4),
    surface = Color(0xFF101510),
    surfaceContainerLow = Color(0xFF181D18),
    surfaceContainer = Color(0xFF1C211C),
    surfaceContainerHigh = Color(0xFF262B26),
    onSurface = Color(0xFFE0E4DC),
    onSurfaceVariant = Color(0xFFC2C9BD),
    outlineVariant = Color(0xFF424940)
)

private val ClassicLightColorScheme = lightColorScheme(
    primary = Color(0xFF266A41),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFE8F5E9),
    onPrimaryContainer = Color(0xFF00210E),
    secondaryContainer = Color(0xFFEBEBEB),
    onSecondaryContainer = Color(0xFF1C1C1C),
    surface = Color(0xFFFAFAFA),
    surfaceContainerLow = Color(0xFFFFFFFF),
    surfaceContainer = Color(0xFFF2F2F2),
    surfaceContainerHigh = Color(0xFFE6E6E6),
    onSurface = Color(0xFF1B1B1B),
    onSurfaceVariant = Color(0xFF555555),
    outlineVariant = Color(0xFFD2D2D2)
)

private val ClassicDarkColorScheme = darkColorScheme(
    primary = Color(0xFF81C784),
    onPrimary = Color(0xFF00391B),
    primaryContainer = Color(0xFF1B4D2E),
    onPrimaryContainer = Color(0xFFE8F5E9),
    secondaryContainer = Color(0xFF2E2E2E),
    onSecondaryContainer = Color(0xFFE6E6E6),
    surface = Color(0xFF121212),
    surfaceContainerLow = Color(0xFF1C1C1C),
    surfaceContainer = Color(0xFF242424),
    surfaceContainerHigh = Color(0xFF2D2D2D),
    onSurface = Color(0xFFEAEAEA),
    onSurfaceVariant = Color(0xFFB8B8B8),
    outlineVariant = Color(0xFF3D3D3D)
)

private val Material3ExpressiveShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(14.dp),
    medium = RoundedCornerShape(20.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

private val ClassicAndroidShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(6.dp),
    medium = RoundedCornerShape(8.dp),
    large = RoundedCornerShape(10.dp),
    extraLarge = RoundedCornerShape(12.dp)
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val context = LocalContext.current
            var settings by remember { mutableStateOf(ParcelPrefs.load(context)) }
            val systemDark = isSystemInDarkTheme()

            val darkTheme = when (settings.themeMode) {
                ThemeMode.SYSTEM -> systemDark
                ThemeMode.LIGHT -> false
                ThemeMode.DARK -> true
            }

            LaunchedEffect(darkTheme) {
                val barStyle = if (darkTheme) {
                    SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                } else {
                    SystemBarStyle.light(
                        android.graphics.Color.TRANSPARENT,
                        android.graphics.Color.TRANSPARENT
                    )
                }
                enableEdgeToEdge(statusBarStyle = barStyle, navigationBarStyle = barStyle)
            }

            val colorScheme = when {
                settings.matchSystemColors && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
                    if (darkTheme) dynamicDarkColorScheme(context)
                    else dynamicLightColorScheme(context)
                }
                settings.useMaterial3 -> {
                    if (darkTheme) ParcelDarkColorScheme else ParcelLightColorScheme
                }
                else -> {
                    if (darkTheme) ClassicDarkColorScheme else ClassicLightColorScheme
                }
            }

            val shapes = if (settings.useMaterial3) {
                Material3ExpressiveShapes
            } else {
                ClassicAndroidShapes
            }

            MaterialTheme(colorScheme = colorScheme, shapes = shapes) {
                ParcelAppRoot(
                    settings = settings,
                    onUpdateSettings = { next ->
                        settings = next
                        ParcelPrefs.save(context, next)
                    }
                )
            }
        }
    }
}

private tailrec fun Context.findLifecycleOwner(): LifecycleOwner? = when (this) {
    is LifecycleOwner -> this
    is ContextWrapper -> baseContext.findLifecycleOwner()
    else -> null
}

@Composable
private fun ParcelLogoBadge(size: Dp = 34.dp) {
    val primary = MaterialTheme.colorScheme.primary
    val primaryContainer = MaterialTheme.colorScheme.primaryContainer
    val onPrimary = MaterialTheme.colorScheme.onPrimary
    val secondaryContainer = MaterialTheme.colorScheme.secondaryContainer

    Canvas(modifier = Modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val corner = w * 0.275f

        drawRoundRect(
            color = primary,
            topLeft = Offset(w * 0.05f, h * 0.05f),
            size = Size(w * 0.90f, h * 0.90f),
            cornerRadius = CornerRadius(corner, corner)
        )

        val topFacet = Path().apply {
            moveTo(w * 0.50f, h * 0.21f)
            lineTo(w * 0.76f, h * 0.36f)
            lineTo(w * 0.50f, h * 0.50f)
            lineTo(w * 0.24f, h * 0.36f)
            close()
        }
        drawPath(topFacet, color = primaryContainer)

        val leftFacet = Path().apply {
            moveTo(w * 0.24f, h * 0.36f)
            lineTo(w * 0.50f, h * 0.50f)
            lineTo(w * 0.50f, h * 0.79f)
            lineTo(w * 0.24f, h * 0.64f)
            close()
        }
        drawPath(leftFacet, color = onPrimary.copy(alpha = 0.96f))

        val rightFacet = Path().apply {
            moveTo(w * 0.76f, h * 0.36f)
            lineTo(w * 0.50f, h * 0.50f)
            lineTo(w * 0.50f, h * 0.79f)
            lineTo(w * 0.76f, h * 0.64f)
            close()
        }
        drawPath(rightFacet, color = secondaryContainer.copy(alpha = 0.92f))

        val ribbonTop = Path().apply {
            moveTo(w * 0.37f, h * 0.285f)
            lineTo(w * 0.63f, h * 0.43f)
            lineTo(w * 0.56f, h * 0.47f)
            lineTo(w * 0.30f, h * 0.325f)
            close()
        }
        drawPath(ribbonTop, color = onPrimary)

        val ribbonSide = Path().apply {
            moveTo(w * 0.56f, h * 0.47f)
            lineTo(w * 0.63f, h * 0.43f)
            lineTo(w * 0.63f, h * 0.57f)
            lineTo(w * 0.56f, h * 0.61f)
            close()
        }
        drawPath(ribbonSide, color = primaryContainer)
    }
}

@Composable
private fun AppsNavGlyph(tint: Color) {
    Canvas(modifier = Modifier.size(22.dp)) {
        val stroke = 2.dp.toPx()
        val gap = 2.dp.toPx()
        val cell = (size.width - stroke - gap) / 2f
        val r = CornerRadius(2.5.dp.toPx(), 2.5.dp.toPx())
        for (row in 0..1) {
            for (col in 0..1) {
                drawRoundRect(
                    color = tint,
                    topLeft = Offset(col * (cell + gap) + stroke / 2f, row * (cell + gap) + stroke / 2f),
                    size = Size(cell, cell),
                    cornerRadius = r,
                    style = Stroke(width = stroke)
                )
            }
        }
    }
}

@Composable
private fun InstallerNavGlyph(tint: Color) {
    Canvas(modifier = Modifier.size(22.dp)) {
        val stroke = 2.dp.toPx()
        val w = size.width
        val h = size.height
        // Tray base
        val tray = Path().apply {
            moveTo(w * 0.16f, h * 0.64f)
            lineTo(w * 0.16f, h * 0.84f)
            lineTo(w * 0.84f, h * 0.84f)
            lineTo(w * 0.84f, h * 0.64f)
        }
        drawPath(tray, color = tint, style = Stroke(width = stroke, cap = StrokeCap.Round))
        // Downward install arrow
        drawLine(
            color = tint,
            start = Offset(w * 0.50f, h * 0.16f),
            end = Offset(w * 0.50f, h * 0.64f),
            strokeWidth = stroke,
            cap = StrokeCap.Round
        )
        drawLine(
            color = tint,
            start = Offset(w * 0.32f, h * 0.46f),
            end = Offset(w * 0.50f, h * 0.64f),
            strokeWidth = stroke,
            cap = StrokeCap.Round
        )
        drawLine(
            color = tint,
            start = Offset(w * 0.68f, h * 0.46f),
            end = Offset(w * 0.50f, h * 0.64f),
            strokeWidth = stroke,
            cap = StrokeCap.Round
        )
    }
}

@Composable
private fun AppIconView(packageName: String, appName: String, useMaterial3: Boolean) {
    val context = LocalContext.current
    val iconBitmap by produceState<ImageBitmap?>(initialValue = null, key1 = packageName) {
        value = withContext(Dispatchers.IO) {
            ApkExtractor.loadAppIconBitmap(context, packageName)?.asImageBitmap()
        }
    }
    val radius = if (useMaterial3) 14.dp else 6.dp

    if (iconBitmap != null) {
        Image(
            bitmap = iconBitmap!!,
            contentDescription = "$appName icon",
            modifier = Modifier
                .size(46.dp)
                .clip(RoundedCornerShape(radius))
        )
    } else {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(46.dp)
                .clip(RoundedCornerShape(radius))
                .background(MaterialTheme.colorScheme.secondaryContainer)
        ) {
            Text(
                text = appName.take(1).uppercase(),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSecondaryContainer
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ParcelAppRoot(
    settings: ParcelSettings,
    onUpdateSettings: (ParcelSettings) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }

    var activeTab by remember { mutableStateOf(MainTab.APPS) }
    var query by remember { mutableStateOf("") }
    var filterMode by remember { mutableStateOf(AppFilterMode.USER) }
    var apps by remember { mutableStateOf<List<InstalledAppItem>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var sheetApp by remember { mutableStateOf<InstalledAppItem?>(null) }
    var sheetActionType by remember { mutableStateOf(PendingActionType.SHARE) }
    var isExtracting by remember { mutableStateOf(false) }
    var pendingSaveAfterPick by remember { mutableStateOf<PendingSaveRequest?>(null) }

    // Installer screen state preserved across tab switches
    var inspectedBundle by remember { mutableStateOf<InspectedInstallBundle?>(null) }
    var selectedEntries by remember { mutableStateOf<Set<String>>(emptySet()) }
    var isInspecting by remember { mutableStateOf(false) }
    var isInstalling by remember { mutableStateOf(false) }
    var installProgress by remember { mutableFloatStateOf(0f) }
    var installStatusText by remember { mutableStateOf<String?>(null) }
    var installErrorText by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        InstallStatusReceiver.events.collect { event ->
            when (event) {
                is InstallEvent.ConfirmNeeded -> {
                    isInstalling = false
                    installProgress = 0f
                    installStatusText = "System installer opened — confirm installation to finish."
                    event.confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    runCatching { context.startActivity(event.confirmIntent) }
                        .onFailure { err ->
                            installStatusText = null
                            installErrorText = err.localizedMessage ?: "Unable to launch system installer."
                        }
                }
                is InstallEvent.Success -> {
                    isInstalling = false
                    installProgress = 1f
                    installErrorText = null
                    val target = event.packageName ?: inspectedBundle?.displayName ?: "Package"
                    installStatusText = "$target installed successfully."
                    snackbarHostState.showSnackbar("Installed $target")
                    apps = withContext(Dispatchers.IO) {
                        ApkExtractor.loadInstalledApps(context)
                    }
                }
                is InstallEvent.Failure -> {
                    isInstalling = false
                    installProgress = 0f
                    installStatusText = null
                    installErrorText = event.message
                    snackbarHostState.showSnackbar(event.message)
                }
            }
        }
    }

    fun performSave(app: InstalledAppItem, bundleSplits: Boolean, treeUri: Uri) {
        if (isExtracting) return
        scope.launch {
            isExtracting = true
            val saveResult = withContext(Dispatchers.IO) {
                ApkExtractor.extractAppFile(context, app, bundleSplits).mapCatching { file ->
                    ApkExtractor.saveFileToDirectory(context, treeUri, file).getOrThrow()
                }
            }
            isExtracting = false

            saveResult.onSuccess { savedPath ->
                sheetApp = null
                snackbarHostState.showSnackbar("Saved to $savedPath")
            }.onFailure { err ->
                snackbarHostState.showSnackbar(
                    "Save failed: ${err.localizedMessage ?: "unable to write to folder"}"
                )
            }
        }
    }

    val folderPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocumentTree()
    ) { pickedUri: Uri? ->
        if (pickedUri != null) {
            val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            runCatching {
                context.contentResolver.takePersistableUriPermission(pickedUri, flags)
            }
            onUpdateSettings(settings.copy(saveTreeUri = pickedUri.toString()))

            val pending = pendingSaveAfterPick
            pendingSaveAfterPick = null
            if (pending != null) {
                performSave(pending.app, pending.bundleSplits, pickedUri)
            } else {
                scope.launch {
                    val folderName = withContext(Dispatchers.IO) {
                        ApkExtractor.getReadableDirectoryName(context, pickedUri)
                    }
                    snackbarHostState.showSnackbar("Save directory set to $folderName")
                }
            }
        } else {
            pendingSaveAfterPick = null
        }
    }

    fun inspectPickedUris(uris: List<Uri>) {
        if (uris.isEmpty()) return
        scope.launch {
            isInspecting = true
            installErrorText = null
            installStatusText = null
            val result = withContext(Dispatchers.IO) {
                ApkPackageInstaller.inspectBundles(context, uris)
            }
            isInspecting = false
            result.onSuccess { bundle ->
                inspectedBundle = bundle
                selectedEntries = bundle.entries.filter { it.selected }.map { it.id }.toSet()
            }.onFailure { err ->
                inspectedBundle = null
                installErrorText = err.localizedMessage ?: "Could not parse package."
            }
        }
    }

    val singleBundlePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            inspectPickedUris(listOf(uri))
        }
    }

    val splitApkMultiPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenMultipleDocuments()
    ) { uris: List<Uri> ->
        if (uris.isNotEmpty()) {
            inspectPickedUris(uris)
        }
    }

    LaunchedEffect(Unit) {
        apps = withContext(Dispatchers.IO) {
            ApkExtractor.cleanupStaleCache(context)
            ApkExtractor.loadInstalledApps(context)
        }
        isLoading = false
    }

    val filteredApps = remember(query, filterMode, apps) {
        apps.filter { app ->
            val matchesFilter = when (filterMode) {
                AppFilterMode.USER -> !app.isSystemApp
                AppFilterMode.SYSTEM -> app.isSystemApp
                AppFilterMode.ALL -> true
            }
            val matchesQuery = query.isBlank() ||
                app.name.contains(query, ignoreCase = true) ||
                app.packageName.contains(query, ignoreCase = true)
            matchesFilter && matchesQuery
        }
    }

    fun triggerShare(app: InstalledAppItem, bundleSplits: Boolean) {
        if (isExtracting) return
        scope.launch {
            isExtracting = true
            val result = withContext(Dispatchers.IO) {
                ApkExtractor.extractAppFile(context, app, bundleSplits)
            }
            isExtracting = false
            result.onSuccess { file ->
                sheetApp = null
                ApkExtractor.shareFile(context, app, file)
            }.onFailure { err ->
                snackbarHostState.showSnackbar(
                    "Could not extract ${app.name}: ${err.localizedMessage ?: "unknown error"}"
                )
            }
        }
    }

    fun triggerSave(app: InstalledAppItem, bundleSplits: Boolean) {
        if (isExtracting) return
        val savedUri = ParcelPrefs.parseTreeUri(settings.saveTreeUri)
        if (savedUri == null) {
            pendingSaveAfterPick = PendingSaveRequest(app, bundleSplits)
            folderPickerLauncher.launch(null)
            return
        }
        scope.launch {
            val hasAccess = withContext(Dispatchers.IO) {
                ApkExtractor.hasWritableTreeAccess(context, savedUri)
            }
            if (hasAccess) {
                performSave(app, bundleSplits, savedUri)
            } else {
                pendingSaveAfterPick = PendingSaveRequest(app, bundleSplits)
                folderPickerLauncher.launch(savedUri)
            }
        }
    }

    BackHandler(enabled = activeTab != MainTab.APPS) {
        activeTab = MainTab.APPS
    }

    Scaffold(
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.surface
                ),
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        ParcelLogoBadge(size = 34.dp)
                        Column {
                            Text(
                                text = when (activeTab) {
                                    MainTab.APPS -> "Parcel"
                                    MainTab.INSTALLER -> "Package Installer"
                                    MainTab.SETTINGS -> "Settings"
                                },
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = when (activeTab) {
                                    MainTab.APPS -> if (isLoading) {
                                        "Scanning local apps…"
                                    } else {
                                        "${filteredApps.size} apps · Offline ${ParcelPrefs.VERSION_LABEL}"
                                    }
                                    MainTab.INSTALLER -> "APK · Split APK · XAPK · APKS · APKM"
                                    MainTab.SETTINGS -> "Parcel ${ParcelPrefs.VERSION_LABEL}"
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(
                containerColor = MaterialTheme.colorScheme.surfaceContainerLow
            ) {
                MainTab.entries.forEach { tab ->
                    val selected = activeTab == tab
                    NavigationBarItem(
                        selected = selected,
                        onClick = { activeTab = tab },
                        icon = {
                            val tint = if (selected) {
                                MaterialTheme.colorScheme.onSecondaryContainer
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            }
                            when (tab) {
                                MainTab.APPS -> AppsNavGlyph(tint = tint)
                                MainTab.INSTALLER -> InstallerNavGlyph(tint = tint)
                                MainTab.SETTINGS -> Icon(
                                    imageVector = Icons.Default.Settings,
                                    contentDescription = tab.label,
                                    tint = tint
                                )
                            }
                        },
                        label = { Text(tab.label, maxLines = 1) }
                    )
                }
            }
        },
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) }
    ) { innerPadding ->
        when (activeTab) {
            MainTab.APPS -> {
                Column(
                    modifier = Modifier
                        .padding(innerPadding)
                        .fillMaxSize()
                ) {
                    if (isExtracting) {
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                    }

                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        leadingIcon = {
                            Icon(Icons.Default.Search, contentDescription = null)
                        },
                        trailingIcon = {
                            if (query.isNotEmpty()) {
                                IconButton(onClick = { query = "" }) {
                                    Icon(Icons.Default.Close, contentDescription = "Clear search")
                                }
                            }
                        },
                        placeholder = { Text("Search apps or package ID") },
                        singleLine = true,
                        shape = if (settings.useMaterial3) {
                            RoundedCornerShape(28.dp)
                        } else {
                            RoundedCornerShape(6.dp)
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 8.dp)
                    )

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 4.dp)
                    ) {
                        AppFilterMode.entries.forEach { mode ->
                            FilterChip(
                                selected = filterMode == mode,
                                onClick = { filterMode = mode },
                                label = { Text(mode.label) }
                            )
                        }
                    }

                    if (isLoading) {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier.fillMaxSize()
                        ) {
                            CircularProgressIndicator()
                        }
                    } else if (filteredApps.isEmpty()) {
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(32.dp)
                        ) {
                            Text(
                                text = "No matching apps found.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    } else {
                        LazyColumn(modifier = Modifier.fillMaxSize()) {
                            items(filteredApps, key = { it.packageName }) { app ->
                                val sizeText = remember(app.sizeBytes) {
                                    ApkExtractor.formatBytes(app.sizeBytes)
                                }
                                val splitLabel = if (app.isSplitApp) {
                                    " · Split (${app.splitApkPaths.size + 1})"
                                } else {
                                    ""
                                }

                                ListItem(
                                    leadingContent = {
                                        AppIconView(
                                            packageName = app.packageName,
                                            appName = app.name,
                                            useMaterial3 = settings.useMaterial3
                                        )
                                    },
                                    headlineContent = {
                                        Text(
                                            text = app.name,
                                            fontWeight = FontWeight.SemiBold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    },
                                    supportingContent = {
                                        Column {
                                            Text(
                                                text = app.packageName,
                                                style = MaterialTheme.typography.bodySmall,
                                                fontFamily = FontFamily.Monospace,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = "v${app.versionName} · $sizeText$splitLabel",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    },
                                    trailingContent = {
                                        Row(
                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            FilledTonalButton(
                                                enabled = !isExtracting,
                                                onClick = {
                                                    if (app.isSplitApp) {
                                                        sheetActionType = PendingActionType.SAVE
                                                        sheetApp = app
                                                    } else {
                                                        triggerSave(app, bundleSplits = false)
                                                    }
                                                }
                                            ) {
                                                Text("Save")
                                            }
                                            IconButton(
                                                enabled = !isExtracting,
                                                onClick = {
                                                    if (app.isSplitApp) {
                                                        sheetActionType = PendingActionType.SHARE
                                                        sheetApp = app
                                                    } else {
                                                        triggerShare(app, bundleSplits = false)
                                                    }
                                                }
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Default.Share,
                                                    contentDescription = "Share ${app.name}"
                                                )
                                            }
                                        }
                                    }
                                )
                                HorizontalDivider()
                            }
                        }
                    }
                }
            }

            MainTab.INSTALLER -> {
                ParcelInstallerScreen(
                    modifier = Modifier.padding(innerPadding),
                    inspectedBundle = inspectedBundle,
                    selectedEntries = selectedEntries,
                    isInspecting = isInspecting,
                    isInstalling = isInstalling,
                    installProgress = installProgress,
                    installStatusText = installStatusText,
                    installErrorText = installErrorText,
                    onPickSinglePackage = {
                        singleBundlePicker.launch(
                            arrayOf(
                                "application/vnd.android.package-archive",
                                "application/octet-stream",
                                "application/zip",
                                "*/*"
                            )
                        )
                    },
                    onPickSplitApks = {
                        splitApkMultiPicker.launch(
                            arrayOf(
                                "application/vnd.android.package-archive",
                                "*/*"
                            )
                        )
                    },
                    onToggleEntry = { entryName ->
                        selectedEntries = if (entryName in selectedEntries) {
                            selectedEntries - entryName
                        } else {
                            selectedEntries + entryName
                        }
                    },
                    onClearBundle = {
                        inspectedBundle = null
                        selectedEntries = emptySet()
                        installProgress = 0f
                        installStatusText = null
                        installErrorText = null
                    },
                    onInstall = {
                        val bundle = inspectedBundle ?: return@ParcelInstallerScreen
                        if (isInstalling) return@ParcelInstallerScreen
                        scope.launch {
                            isInstalling = true
                            installProgress = 0.05f
                            installStatusText = "Preparing Android PackageInstaller session…"
                            installErrorText = null

                            val result = withContext(Dispatchers.IO) {
                                ApkPackageInstaller.installBundle(
                                    context = context,
                                    bundle = bundle,
                                    selectedEntryIds = selectedEntries,
                                    onProgress = { progress ->
                                        installProgress = progress
                                    }
                                )
                            }

                            result.onFailure { err ->
                                isInstalling = false
                                installProgress = 0f
                                installStatusText = null
                                installErrorText = err.localizedMessage ?: "Failed to start installation."
                            }
                        }
                    }
                )
            }

            MainTab.SETTINGS -> {
                ParcelSettingsBody(
                    modifier = Modifier.padding(innerPadding),
                    settings = settings,
                    onUpdateSettings = onUpdateSettings,
                    onChangeFolder = {
                        pendingSaveAfterPick = null
                        folderPickerLauncher.launch(ParcelPrefs.parseTreeUri(settings.saveTreeUri))
                    }
                )
            }
        }
    }

    val activeSheetApp = sheetApp
    if (activeSheetApp != null) {
        val verb = if (sheetActionType == PendingActionType.SAVE) "Save" else "Share"
        ModalBottomSheet(
            onDismissRequest = { if (!isExtracting) sheetApp = null },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp, vertical = 12.dp)
            ) {
                Text(
                    text = activeSheetApp.name,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "${activeSheetApp.packageName} · v${activeSheetApp.versionName}",
                    style = MaterialTheme.typography.bodySmall,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = "This app uses ${activeSheetApp.splitApkPaths.size + 1} split APK files (${ApkExtractor.formatBytes(activeSheetApp.sizeBytes)} total). Choose how to ${verb.lowercase()} it locally:",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(20.dp))

                Button(
                    enabled = !isExtracting,
                    onClick = {
                        if (sheetActionType == PendingActionType.SAVE) {
                            triggerSave(activeSheetApp, bundleSplits = true)
                        } else {
                            triggerShare(activeSheetApp, bundleSplits = true)
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (isExtracting) "Packaging…" else "$verb Full Bundle (.apks)")
                }

                Spacer(modifier = Modifier.height(10.dp))

                OutlinedButton(
                    enabled = !isExtracting,
                    onClick = {
                        if (sheetActionType == PendingActionType.SAVE) {
                            triggerSave(activeSheetApp, bundleSplits = false)
                        } else {
                            triggerShare(activeSheetApp, bundleSplits = false)
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("$verb Base APK Only (.apk)")
                }

                Spacer(modifier = Modifier.height(24.dp))
            }
        }
    }
}

@Composable
private fun ParcelInstallerScreen(
    modifier: Modifier = Modifier,
    inspectedBundle: InspectedInstallBundle?,
    selectedEntries: Set<String>,
    isInspecting: Boolean,
    isInstalling: Boolean,
    installProgress: Float,
    installStatusText: String?,
    installErrorText: String?,
    onPickSinglePackage: () -> Unit,
    onPickSplitApks: () -> Unit,
    onToggleEntry: (String) -> Unit,
    onClearBundle: () -> Unit,
    onInstall: () -> Unit
) {
    val context = LocalContext.current
    var canInstallPackages by remember {
        mutableStateOf(
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.packageManager.canRequestPackageInstalls()
            } else {
                true
            }
        )
    }

    val lifecycleOwner = remember(context) { context.findLifecycleOwner() }
    DisposableEffect(lifecycleOwner) {
        if (lifecycleOwner == null) return@DisposableEffect onDispose {}
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                canInstallPackages = context.packageManager.canRequestPackageInstalls()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    Column(
        verticalArrangement = Arrangement.spacedBy(16.dp),
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !canInstallPackages) {
            Surface(
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.secondaryContainer
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Warning,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSecondaryContainer
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Allow unknown app installs",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSecondaryContainer
                        )
                        Text(
                            text = "Grant Parcel permission to hand packages to the Android installer.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSecondaryContainer
                        )
                    }
                    FilledTonalButton(
                        onClick = {
                            val intent = Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:${context.packageName}")
                            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            runCatching { context.startActivity(intent) }
                        }
                    ) {
                        Text("Allow")
                    }
                }
            }
        }

        // Picker Hero Card
        OutlinedCard(
            shape = MaterialTheme.shapes.large,
            colors = CardDefaults.outlinedCardColors(
                containerColor = MaterialTheme.colorScheme.surfaceContainerLow
            )
        ) {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(18.dp)
            ) {
                Text(
                    text = "Select Android Package",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Pick a standalone APK or bundle archive (.apk, .xapk, .apks, .apkm), or choose multiple split APK files at once.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                Row(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Button(
                        enabled = !isInspecting && !isInstalling,
                        onClick = onPickSinglePackage,
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Add,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Pick File")
                    }

                    FilledTonalButton(
                        enabled = !isInspecting && !isInstalling,
                        onClick = onPickSplitApks,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Split APKs")
                    }
                }
            }
        }

        if (isInspecting) {
            ElevatedCard(shape = MaterialTheme.shapes.large) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(18.dp)
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(24.dp))
                    Text(
                        text = "Inspecting package archive…",
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        }

        if (installErrorText != null) {
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.errorContainer
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Warning,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onErrorContainer
                    )
                    Text(
                        text = installErrorText,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onErrorContainer
                    )
                }
            }
        }

        if (installStatusText != null) {
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.primaryContainer
            ) {
                Column(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Check,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                        Text(
                            text = installStatusText,
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                    if (isInstalling) {
                        LinearProgressIndicator(
                            progress = { installProgress },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }

        if (inspectedBundle != null) {
            ElevatedCard(
                shape = MaterialTheme.shapes.large,
                colors = CardDefaults.elevatedCardColors(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow
                )
            ) {
                Column(
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(18.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = inspectedBundle.displayName,
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = inspectedBundle.packageName,
                                style = MaterialTheme.typography.bodySmall,
                                fontFamily = FontFamily.Monospace,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            val sizePart = if (inspectedBundle.totalBytes > 0L) {
                                " · ${ApkExtractor.formatBytes(inspectedBundle.totalBytes)}"
                            } else {
                                ""
                            }
                            Text(
                                text = "${inspectedBundle.format.label} · ${inspectedBundle.versionName}$sizePart",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.padding(top = 4.dp)
                            )
                        }
                        IconButton(
                            enabled = !isInstalling,
                            onClick = onClearBundle
                        ) {
                            Icon(Icons.Default.Close, contentDescription = "Clear selection")
                        }
                    }

                    inspectedBundle.warnings.forEach { warning ->
                        Row(
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Info,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = warning,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    HorizontalDivider()

                    Text(
                        text = "Included Packages (${selectedEntries.size}/${inspectedBundle.entries.size})",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold
                    )

                    inspectedBundle.entries.forEach { entry ->
                        val checked = entry.id in selectedEntries
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(MaterialTheme.shapes.small)
                                .clickable(enabled = !isInstalling) {
                                    onToggleEntry(entry.id)
                                }
                                .padding(vertical = 4.dp)
                        ) {
                            Checkbox(
                                checked = checked,
                                enabled = !isInstalling,
                                onCheckedChange = { onToggleEntry(entry.id) }
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = entry.name,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontFamily = FontFamily.Monospace,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                if (entry.sizeBytes > 0L) {
                                    Text(
                                        text = ApkExtractor.formatBytes(entry.sizeBytes),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }

                    Button(
                        enabled = !isInstalling && selectedEntries.isNotEmpty(),
                        onClick = onInstall,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            if (isInstalling) {
                                "Installing ${(installProgress * 100).toInt()}%…"
                            } else {
                                "Install Package"
                            }
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
    }
}

@Composable
private fun ParcelSettingsBody(
    modifier: Modifier = Modifier,
    settings: ParcelSettings,
    onUpdateSettings: (ParcelSettings) -> Unit,
    onChangeFolder: () -> Unit
) {
    val context = LocalContext.current
    val savedUri = remember(settings.saveTreeUri) {
        ParcelPrefs.parseTreeUri(settings.saveTreeUri)
    }
    val folderDisplay by produceState<String?>(initialValue = null, key1 = savedUri) {
        value = if (savedUri != null) {
            withContext(Dispatchers.IO) {
                if (ApkExtractor.hasWritableTreeAccess(context, savedUri)) {
                    ApkExtractor.getReadableDirectoryName(context, savedUri)
                } else {
                    null
                }
            }
        } else {
            null
        }
    }

    Column(
        verticalArrangement = Arrangement.spacedBy(16.dp),
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        // Save Directory Card
        OutlinedCard(
            shape = MaterialTheme.shapes.large,
            colors = CardDefaults.outlinedCardColors(
                containerColor = MaterialTheme.colorScheme.surfaceContainerLow
            )
        ) {
            Column(
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(18.dp)
            ) {
                Text(
                    text = "APK Save Directory",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = folderDisplay
                        ?: "Not selected yet (Parcel asks once on first save)",
                    style = MaterialTheme.typography.bodySmall,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.primary
                )
                Text(
                    text = "All saved APKs and bundles are written straight to this single folder without asking again.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilledTonalButton(onClick = onChangeFolder) {
                        Text(if (folderDisplay != null) "Change folder" else "Choose folder")
                    }
                    if (folderDisplay != null) {
                        TextButton(
                            onClick = {
                                onUpdateSettings(settings.copy(saveTreeUri = null))
                            }
                        ) {
                            Text("Reset")
                        }
                    }
                }
            }
        }

        // Appearance & Material Design Card
        ElevatedCard(
            shape = MaterialTheme.shapes.large,
            colors = CardDefaults.elevatedCardColors(
                containerColor = MaterialTheme.colorScheme.surfaceContainerLow
            )
        ) {
            Column(
                verticalArrangement = Arrangement.spacedBy(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(18.dp)
            ) {
                Text(
                    text = "Appearance & Material Design",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold
                )

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "Theme mode",
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Medium
                    )
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        ThemeMode.entries.forEach { mode ->
                            FilterChip(
                                selected = settings.themeMode == mode,
                                onClick = {
                                    onUpdateSettings(settings.copy(themeMode = mode))
                                },
                                label = { Text(mode.label) }
                            )
                        }
                    }
                }

                HorizontalDivider()

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                        Text(
                            text = "Latest Material Design",
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = "Use Material 3 expressive tonal surfaces and rounded shapes.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = settings.useMaterial3,
                        onCheckedChange = { enabled ->
                            onUpdateSettings(settings.copy(useMaterial3 = enabled))
                        }
                    )
                }

                HorizontalDivider()

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                        Text(
                            text = "Match system colors",
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                "Use Android Dynamic Color from your wallpaper palette."
                            } else {
                                "Uses Parcel Material palette on Android 11 and below."
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = settings.matchSystemColors,
                        onCheckedChange = { enabled ->
                            onUpdateSettings(settings.copy(matchSystemColors = enabled))
                        }
                    )
                }
            }
        }

        // About & Direct GitHub Repository Link
        OutlinedCard(
            shape = MaterialTheme.shapes.large,
            colors = CardDefaults.outlinedCardColors(
                containerColor = MaterialTheme.colorScheme.surfaceContainerLow
            )
        ) {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(18.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    ParcelLogoBadge(size = 42.dp)
                    Column {
                        Text(
                            text = "Parcel ${ParcelPrefs.VERSION_LABEL} · by AK",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = ParcelPrefs.GITHUB_REPO_URL,
                            style = MaterialTheme.typography.bodySmall,
                            fontFamily = FontFamily.Monospace,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }

                Button(
                    onClick = {
                        val intent = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse(ParcelPrefs.GITHUB_REPO_URL)
                        ).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        runCatching { context.startActivity(intent) }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Visit GitHub Repository")
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
    }
}
