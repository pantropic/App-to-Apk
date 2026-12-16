package app.parcel.apksharer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow

sealed class InstallEvent {
    data class ConfirmNeeded(val confirmIntent: Intent) : InstallEvent()
    data class Success(val packageName: String?) : InstallEvent()
    data class Failure(val message: String) : InstallEvent()
}

class InstallStatusReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(
            PackageInstaller.EXTRA_STATUS,
            PackageInstaller.STATUS_FAILURE
        )
        val packageName = intent.getStringExtra(PackageInstaller.EXTRA_PACKAGE_NAME)
        val statusMessage = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)

        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_INTENT)
                }
                if (confirmIntent != null) {
                    _events.tryEmit(InstallEvent.ConfirmNeeded(confirmIntent))
                } else {
                    _events.tryEmit(InstallEvent.Failure("System confirmation prompt unavailable."))
                }
            }

            PackageInstaller.STATUS_SUCCESS -> {
                _events.tryEmit(InstallEvent.Success(packageName))
            }

            PackageInstaller.STATUS_FAILURE_ABORTED -> {
                _events.tryEmit(InstallEvent.Failure("Installation cancelled."))
            }

            PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> {
                _events.tryEmit(
                    InstallEvent.Failure(
                        "Package is incompatible with this device ABI or Android version."
                    )
                )
            }

            PackageInstaller.STATUS_FAILURE_CONFLICT -> {
                _events.tryEmit(
                    InstallEvent.Failure(
                        "Conflicts with an existing installed app (different signature)."
                    )
                )
            }

            PackageInstaller.STATUS_FAILURE_STORAGE -> {
                _events.tryEmit(InstallEvent.Failure("Not enough storage space to install."))
            }

            else -> {
                _events.tryEmit(
                    InstallEvent.Failure(
                        statusMessage ?: "Installation failed (code $status)."
                    )
                )
            }
        }
    }

    companion object {
        private val _events = MutableSharedFlow<InstallEvent>(extraBufferCapacity = 8)
        val events = _events.asSharedFlow()
    }
}
