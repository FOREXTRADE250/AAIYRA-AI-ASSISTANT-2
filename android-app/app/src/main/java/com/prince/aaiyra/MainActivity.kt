package com.prince.aaiyra

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.prince.aaiyra.ai.GeminiClient
import com.prince.aaiyra.ai.LiveSessionManager
import com.prince.aaiyra.audio.AudioInputManager
import com.prince.aaiyra.audio.AudioOutputManager
import com.prince.aaiyra.audio.WakeWordManager
import com.prince.aaiyra.data.local.MemoryStore
import com.prince.aaiyra.domain.models.PendingConfirmation
import com.prince.aaiyra.permissions.PermissionManager
import com.prince.aaiyra.service.BackgroundAudioService
import com.prince.aaiyra.tools.AppLauncher
import com.prince.aaiyra.tools.CallingManager
import com.prince.aaiyra.tools.ContactManager
import com.prince.aaiyra.tools.ToolExecutionEngine
import com.prince.aaiyra.ui.screens.MainScreen
import com.prince.aaiyra.ui.screens.OnboardingScreen
import com.prince.aaiyra.ui.screens.SettingsScreen
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val permissionManager = PermissionManager(this)
        val memoryStore = MemoryStore(this)
        val audioOutput = AudioOutputManager()
        val wakeWordManager = WakeWordManager(this)
        val toolEngine = ToolExecutionEngine(
            context = this,
            permissionManager = permissionManager,
            appLauncher = AppLauncher(this),
            contactManager = ContactManager(this, permissionManager),
            callingManager = CallingManager(this)
        )

        setContent {
            val scope = rememberCoroutineScope()
            val memoryState by memoryStore.state.collectAsState(initial = com.prince.aaiyra.data.local.UserMemoryState())
            val liveManager = remember { LiveSessionManager(GeminiClient(), scope) }
            val audioInput = remember { AudioInputManager(scope) }

            val isConnected by liveManager.isConnected.collectAsState()
            val orbState by liveManager.orbState.collectAsState()
            val micLevel by audioInput.micLevel.collectAsState()
            val isMuted by audioInput.isMuted.collectAsState()
            val outputLevel by audioOutput.outputLevel.collectAsState()
            val errorMsg by liveManager.lastError.collectAsState()

            var showSettings by remember { mutableStateOf(false) }
            var lastTranscript by remember { mutableStateOf("") }
            var pendingConfirmation by remember { mutableStateOf<PendingConfirmation?>(null) }

            androidx.compose.runtime.LaunchedEffect(Unit) {
                launch {
                    liveManager.audioOutput.collectLatest { b64 ->
                        audioOutput.enqueueBase64Pcm24k(b64)
                    }
                }
                launch {
                    liveManager.interrupted.collectLatest {
                        audioOutput.interruptPlayback()
                    }
                }
                launch {
                    liveManager.transcripts.collectLatest { (speaker, text) ->
                        lastTranscript = "$speaker: $text"
                    }
                }
                launch {
                    liveManager.toolCalls.collectLatest { calls ->
                        for (call in calls) {
                            toolEngine.execute(
                                callId = call.id,
                                toolName = call.name,
                                args = call.args,
                                onRequireConfirmation = { pending ->
                                    pendingConfirmation = pending
                                },
                                onResultReady = { jsonResult ->
                                    pendingConfirmation = null
                                    liveManager.sendToolResponse(call.id, call.name, jsonResult)
                                }
                            )
                        }
                    }
                }
            }

            fun startSession() {
                if (!permissionManager.getStatus().audioGranted) return
                startForegroundService(
                    Intent(this, BackgroundAudioService::class.java).setAction(BackgroundAudioService.ACTION_START)
                )
                liveManager.connect(memoryState.assistantMode, memoryState.preferredLanguage)
                audioInput.startCapture { b64 -> liveManager.sendPcm16Base64(b64) }
            }

            fun stopSession() {
                audioInput.stopCapture()
                audioOutput.release()
                liveManager.disconnect()
                startService(
                    Intent(this, BackgroundAudioService::class.java).setAction(BackgroundAudioService.ACTION_STOP)
                )
            }

            when {
                !memoryState.onboardingDone -> OnboardingScreen(
                    status = permissionManager.getStatus(),
                    onOpenSettings = { permissionManager.openAppSettings() },
                    onContinue = { scope.launch { memoryStore.completeOnboarding() } }
                )
                showSettings -> SettingsScreen(
                    memoryState = memoryState,
                    onToggleWakeWord = { enabled ->
                        scope.launch { memoryStore.setWakeWordEnabled(enabled) }
                        if (enabled) wakeWordManager.start { startSession() } else wakeWordManager.stop()
                    },
                    onDeleteMemory = { fact -> scope.launch { memoryStore.deleteMemory(fact) } },
                    onClearMemories = { scope.launch { memoryStore.clearMemories() } },
                    onBack = { showSettings = false }
                )
                else -> MainScreen(
                    orbState = orbState,
                    isConnected = isConnected,
                    isMuted = isMuted,
                    micLevel = micLevel,
                    outputLevel = outputLevel,
                    lastTranscript = lastTranscript,
                    errorMessage = errorMsg,
                    pendingConfirmation = pendingConfirmation,
                    onToggleConnection = { if (isConnected) stopSession() else startSession() },
                    onToggleMute = { audioInput.setMuted(!isMuted) },
                    onOpenSettings = { showSettings = true }
                )
            }
        }
    }
}
