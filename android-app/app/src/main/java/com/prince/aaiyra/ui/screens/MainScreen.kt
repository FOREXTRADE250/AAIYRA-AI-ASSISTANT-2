package com.prince.aaiyra.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.prince.aaiyra.domain.models.OrbState
import com.prince.aaiyra.domain.models.PendingConfirmation
import com.prince.aaiyra.ui.components.AaiyraOrb

@Composable
fun MainScreen(
    orbState: OrbState,
    isConnected: Boolean,
    isMuted: Boolean,
    micLevel: Float,
    outputLevel: Float,
    lastTranscript: String,
    errorMessage: String?,
    pendingConfirmation: PendingConfirmation?,
    onToggleConnection: () -> Unit,
    onToggleMute: () -> Unit,
    onOpenSettings: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF06080E))
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Aaiyra AI",
                style = MaterialTheme.typography.titleLarge,
                color = Color.White
            )
            TextButton(onClick = onOpenSettings) {
                Text("Settings")
            }
        }

        Text(
            text = if (isConnected) "Connected · ${orbState.name}" else "Disconnected · ${orbState.name}",
            color = if (orbState == OrbState.ERROR) Color(0xFFF43F5E) else Color(0xFF94A3B8),
            style = MaterialTheme.typography.bodySmall
        )

        Spacer(modifier = Modifier.weight(1f))

        AaiyraOrb(
            state = orbState,
            micLevel = micLevel,
            outputLevel = outputLevel
        )

        Spacer(modifier = Modifier.weight(1f))

        if (lastTranscript.isNotBlank()) {
            Text(
                text = lastTranscript,
                color = Color(0xFFE2E8F0),
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
            )
        }

        if (!errorMessage.isNullOrBlank()) {
            Text(
                text = errorMessage,
                color = Color(0xFFF43F5E),
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(bottom = 8.dp)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Button(
                onClick = onToggleConnection,
                modifier = Modifier.weight(1f)
            ) {
                Text(if (isConnected) "End Voice" else "Talk to Aaiyra")
            }
            OutlinedButton(
                onClick = onToggleMute,
                enabled = isConnected
            ) {
                Text(if (isMuted) "Unmute" else "Mute")
            }
        }
    }

    if (pendingConfirmation != null) {
        AlertDialog(
            onDismissRequest = pendingConfirmation.onDeny,
            title = { Text(pendingConfirmation.title) },
            text = { Text(pendingConfirmation.detail) },
            confirmButton = {
                Button(onClick = pendingConfirmation.onApprove) {
                    Text("Approve")
                }
            },
            dismissButton = {
                TextButton(onClick = pendingConfirmation.onDeny) {
                    Text("Cancel")
                }
            }
        )
    }
}
