package com.prince.aaiyra.permissions

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat

data class PermissionStatus(
    val audioGranted: Boolean,
    val contactsGranted: Boolean,
    val notificationsGranted: Boolean,
    val cameraGranted: Boolean,
    val callPhoneGranted: Boolean
)

class PermissionManager(private val context: Context) {
    fun getStatus(): PermissionStatus = PermissionStatus(
        audioGranted = isGranted(Manifest.permission.RECORD_AUDIO),
        contactsGranted = isGranted(Manifest.permission.READ_CONTACTS),
        notificationsGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            isGranted(Manifest.permission.POST_NOTIFICATIONS)
        } else true,
        cameraGranted = isGranted(Manifest.permission.CAMERA),
        callPhoneGranted = isGranted(Manifest.permission.CALL_PHONE)
    )

    fun isGranted(permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    fun openAppSettings() {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }
}
