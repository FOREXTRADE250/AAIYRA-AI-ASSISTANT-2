package com.prince.aaiyra.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.prince.aaiyra.data.local.UserMemoryState

@Composable
fun SettingsScreen(
    memoryState: UserMemoryState,
    onToggleWakeWord: (Boolean) -> Unit,
    onDeleteMemory: (String) -> Unit,
    onClearMemories: () -> Unit,
    onBack: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF06080E))
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Settings & Memory", style = MaterialTheme.typography.titleLarge, color = Color.White)
            TextButton(onClick = onBack) { Text("Done") }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Wake Word (\"Aaiyra\")", color = Color.White)
                Text(
                    "Local speech detection only while foreground service is active. Battery usage increases when enabled; Android OS may restrict background mic access under battery saver.",
                    color = Color(0xFF94A3B8),
                    style = MaterialTheme.typography.bodySmall
                )
            }
            Switch(checked = memoryState.wakeWordEnabled, onCheckedChange = onToggleWakeWord)
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Saved Memory (${memoryState.memories.size})", color = Color.White)
            TextButton(onClick = onClearMemories) { Text("Clear All") }
        }

        LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(memoryState.memories.toList()) { item ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(item, color = Color(0xFFE2E8F0), modifier = Modifier.weight(1f))
                    OutlinedButton(onClick = { onDeleteMemory(item) }) { Text("Delete") }
                }
            }
        }

        Spacer(modifier = Modifier.padding(top = 8.dp))
        Text(
            text = "Aaiyra AI for Prince · Made by Sudhanshu",
            color = Color(0xFF64748B),
            style = MaterialTheme.typography.bodySmall
        )
    }
}
