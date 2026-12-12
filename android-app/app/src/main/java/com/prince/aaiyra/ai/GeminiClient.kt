package com.prince.aaiyra.ai

import com.prince.aaiyra.BuildConfig
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.util.concurrent.TimeUnit

/**
 * Connects via TLS WebSocket to the secure Aaiyra backend relay (never embedding GEMINI_API_KEY in the APK).
 */
class GeminiClient {
    private val httpClient = OkHttpClient.Builder()
        .pingInterval(20, TimeUnit.SECONDS)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.SECONDS)
        .build()

    fun openLiveSocket(listener: WebSocketListener): WebSocket {
        val request = Request.Builder()
            .url(BuildConfig.AAIYRA_WS_URL)
            .build()
        return httpClient.newWebSocket(request, listener)
    }
}
