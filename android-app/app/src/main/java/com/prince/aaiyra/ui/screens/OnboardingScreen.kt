package com.prince.aaiyra.ui.screens

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.prince.aaiyra.permissions.PermissionStatus

@Composable
fun OnboardingScreen(
    status: PermissionStatus,
    onOpenSettings: () -> Unit,
    onContinue: () -> Unit
) {
    val micLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }
    val contactsLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }
    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }
    val notificationLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF06080E))
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            text = "Welcome, Prince",
            style = MaterialTheme.typography.headlineMedium,
            color = Color.White
        )
        Text(
            text = "Aaiyra only requests hardware and personal data permissions when you enable those capabilities. Denied permissions are respected.",
            style = MaterialTheme.typography.bodyMedium,
            color = Color(0xFF94A3B8)
        )

        PermissionRow(
            title = "Microphone (RECORD_AUDIO)",
            reason = "Required for real-time voice conversations with Gemini Live.",
            granted = status.audioGranted,
            onRequest = { micLauncher.launch(Manifest.permission.RECORD_AUDIO) }
        )
        PermissionRow(
            title = "Contacts (READ_CONTACTS)",
            reason = "Allows Aaiyra to look up contacts before asking you to confirm a call or message.",
            granted = status.contactsGranted,
            onRequest = { contactsLauncher.launch(Manifest.permission.READ_CONTACTS) }
        )
        PermissionRow(
            title = "Camera (CAMERA)",
            reason = "Used only when you ask Aaiyra to look at an object or read text.",
            granted = status.cameraGranted,
            onRequest = { cameraLauncher.launch(Manifest.permission.CAMERA) }
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            PermissionRow(
                title = "Notifications (POST_NOTIFICATIONS)",
                reason = "Displays the required active-microphone indicator while the foreground service runs.",
                granted = status.notificationsGranted,
                onRequest = { notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }
            )
        }

        Spacer(modifier = Modifier.weight(1f))

        OutlinedButton(onClick = onOpenSettings, modifier = Modifier.fillMaxWidth()) {
            Text("Open Android App Settings")
        }
        Button(onClick = onContinue, modifier = Modifier.fillMaxWidth().height(50.dp)) {
            Text("Enter Aaiyra")
        }
    }
}

@Composable
private fun PermissionRow(
    title: String,
    reason: String,
    granted: Boolean,
    onRequest: () -> Unit
) {
    Surface(
        color = Color(0xFF0D121F),
        shape = MaterialTheme.shapes.medium,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(text = "$title — ${if (granted) "Granted" else "Not granted"}", color = Color.White)
            Text(text = reason, color = Color(0xFF94A3B8), style = MaterialTheme.typography.bodySmall)
            if (!granted) {
                OutlinedButton(onClick = onRequest) {
                    Text("Grant Permission")
                }
            }
        }
    }
}
