package com.prince.aaiyra.domain.models

enum class OrbState {
    IDLE,
    LISTENING,
    THINKING,
    SPEAKING,
    EXECUTING,
    ERROR
}

enum class AssistantMode(val label: String) {
    FRIENDLY("Friendly"),
    PROFESSIONAL("Professional"),
    FUNNY("Funny"),
    FOCUS("Focus"),
    SUPPORT("Emotional Support"),
    SMART("Smart Assistant")
}

data class ToolExecutionResult(
    val toolName: String,
    val success: Boolean,
    val message: String,
    val requiresConfirmation: Boolean = false,
    val payload: Map<String, String> = emptyMap()
)

data class PendingConfirmation(
    val callId: String,
    val toolName: String,
    val title: String,
    val detail: String,
    val onApprove: () -> Unit,
    val onDeny: () -> Unit
)
