package com.prince.aaiyra.ai

import com.prince.aaiyra.domain.models.AssistantMode
import com.prince.aaiyra.domain.models.OrbState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject

data class IncomingToolCall(
    val id: String,
    val name: String,
    val args: JSONObject
)

class LiveSessionManager(
    private val client: GeminiClient,
    private val scope: CoroutineScope
) {
    private var webSocket: WebSocket? = null
    private var reconnectAttempts = 0
    private var shouldStayConnected = false
    private var reconnectJob: Job? = null

    private val _isConnected = MutableStateFlow(false)
    val isConnected: StateFlow<Boolean> = _isConnected.asStateFlow()

    private val _orbState = MutableStateFlow(OrbState.IDLE)
    val orbState: StateFlow<OrbState> = _orbState.asStateFlow()

    private val _lastError = MutableStateFlow<String?>(null)
    val lastError: StateFlow<String?> = _lastError.asStateFlow()

    private val _audioOutput = MutableSharedFlow<String>(extraBufferCapacity = 64)
    val audioOutput = _audioOutput.asSharedFlow()

    private val _interrupted = MutableSharedFlow<Unit>(extraBufferCapacity = 8)
    val interrupted = _interrupted.asSharedFlow()

    private val _transcripts = MutableSharedFlow<Pair<String, String>>(extraBufferCapacity = 32)
    val transcripts = _transcripts.asSharedFlow()

    private val _toolCalls = MutableSharedFlow<List<IncomingToolCall>>(extraBufferCapacity = 16)
    val toolCalls = _toolCalls.asSharedFlow()

    private var activeMode = AssistantMode.FRIENDLY
    private var activeLanguage = "auto"

    fun connect(mode: AssistantMode, language: String) {
        activeMode = mode
        activeLanguage = language
        shouldStayConnected = true
        reconnectAttempts = 0
        openInternal()
    }

    private fun openInternal() {
        _lastError.value = null
        _orbState.value = OrbState.THINKING

        webSocket = client.openLiveSocket(object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                reconnectAttempts = 0
                val startPayload = JSONObject().apply {
                    put("type", "start")
                    put("voiceName", "Kore")
                    put("promptOptions", JSONObject().apply {
                        put("mode", activeMode.name.lowercase())
                        put("language", activeLanguage)
                        put("pcConnected", false)
                        put("pcControlEnabled", false)
                        put("memoryNotes", JSONArray())
                    })
                }
                webSocket.send(startPayload.toString())
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                val json = JSONObject(text)
                when (json.optString("type")) {
                    "ready" -> {
                        _isConnected.value = true
                        _orbState.value = OrbState.LISTENING
                    }
                    "audio" -> {
                        _orbState.value = OrbState.SPEAKING
                        _audioOutput.tryEmit(json.optString("data"))
                    }
                    "interrupted" -> {
                        _interrupted.tryEmit(Unit)
                        _orbState.value = OrbState.LISTENING
                    }
                    "turn_complete" -> {
                        _orbState.value = OrbState.LISTENING
                    }
                    "input_transcript" -> {
                        _transcripts.tryEmit("Prince" to json.optString("text"))
                    }
                    "output_transcript" -> {
                        _transcripts.tryEmit("Aaiyra" to json.optString("text"))
                    }
                    "tool_call" -> {
                        _orbState.value = OrbState.EXECUTING
                        val arr = json.optJSONArray("calls") ?: JSONArray()
                        val calls = buildList {
                            for (i in 0 until arr.length()) {
                                val obj = arr.getJSONObject(i)
                                add(
                                    IncomingToolCall(
                                        id = obj.optString("id"),
                                        name = obj.optString("name"),
                                        args = obj.optJSONObject("args") ?: JSONObject()
                                    )
                                )
                            }
                        }
                        _toolCalls.tryEmit(calls)
                    }
                    "error" -> {
                        _lastError.value = json.optString("message", "Live connection error")
                        _orbState.value = OrbState.ERROR
                    }
                }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                _isConnected.value = false
                _lastError.value = t.message ?: "Network failure"
                _orbState.value = OrbState.ERROR
                scheduleReconnect()
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                _isConnected.value = false
                if (shouldStayConnected) {
                    scheduleReconnect()
                } else {
                    _orbState.value = OrbState.IDLE
                }
            }
        })
    }

    private fun scheduleReconnect() {
        if (!shouldStayConnected || reconnectAttempts >= 5) return
        reconnectJob?.cancel()
        reconnectJob = scope.launch(Dispatchers.IO) {
            reconnectAttempts += 1
            delay(1500L * reconnectAttempts)
            if (shouldStayConnected) openInternal()
        }
    }

    fun sendPcm16Base64(base64Pcm16k: String) {
        if (!_isConnected.value) return
        val payload = JSONObject().apply {
            put("type", "audio")
            put("data", base64Pcm16k)
        }
        webSocket?.send(payload.toString())
    }

    fun sendToolResponse(id: String, name: String, resultJson: JSONObject) {
        val payload = JSONObject().apply {
            put("type", "tool_response")
            put("responses", JSONArray().put(JSONObject().apply {
                put("id", id)
                put("name", name)
                put("response", JSONObject().put("result", resultJson))
            }))
        }
        webSocket?.send(payload.toString())
    }

    fun disconnect() {
        shouldStayConnected = false
        reconnectJob?.cancel()
        webSocket?.send(JSONObject().put("type", "stop").toString())
        webSocket?.close(1000, "User stopped session")
        webSocket = null
        _isConnected.value = false
        _orbState.value = OrbState.IDLE
    }
}
