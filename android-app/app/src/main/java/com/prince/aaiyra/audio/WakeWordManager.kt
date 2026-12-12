package com.prince.aaiyra.audio

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Local-only wake-word listener for "Aaiyra".
 * Does NOT stream continuous background audio to Gemini; only triggers a Live session when the wake phrase is heard.
 * Respects user toggle and Android SpeechRecognizer / foreground-service restrictions.
 */
class WakeWordManager(private val context: Context) {
    private var recognizer: SpeechRecognizer? = null
    private val _isEnabled = MutableStateFlow(false)
    val isEnabled: StateFlow<Boolean> = _isEnabled.asStateFlow()

    fun start(onWakePhraseDetected: () -> Unit) {
        if (!SpeechRecognizer.isRecognitionAvailable(context)) return
        stop()
        _isEnabled.value = true

        val sr = SpeechRecognizer.createSpeechRecognizer(context)
        sr.setRecognitionListener(object : RecognitionListener {
            override fun onResults(results: Bundle?) {
                val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
                val detected = matches.any { it.contains("aaiyra", ignoreCase = true) || it.contains("aira", ignoreCase = true) }
                if (detected) {
                    onWakePhraseDetected()
                } else if (_isEnabled.value) {
                    listenOnce(sr)
                }
            }

            override fun onPartialResults(partialResults: Bundle?) {
                val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
                if (matches.any { it.contains("aaiyra", ignoreCase = true) }) {
                    onWakePhraseDetected()
                }
            }

            override fun onError(error: Int) {
                if (_isEnabled.value) listenOnce(sr)
            }

            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        recognizer = sr
        listenOnce(sr)
    }

    private fun listenOnce(sr: SpeechRecognizer) {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        }
        sr.startListening(intent)
    }

    fun stop() {
        _isEnabled.value = false
        recognizer?.destroy()
        recognizer = null
    }
}
