package com.prince.aaiyra.audio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Base64
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.math.sqrt

class AudioOutputManager {
    private var audioTrack: AudioTrack? = null
    private val lock = Any()

    private val _outputLevel = MutableStateFlow(0f)
    val outputLevel: StateFlow<Float> = _outputLevel.asStateFlow()

    fun ensureStarted() {
        synchronized(lock) {
            if (audioTrack != null) return
            val sampleRate = 24000
            val minBuf = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            )
            val track = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANT)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setBufferSizeInBytes(maxOf(minBuf, 8192))
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()
            track.play()
            audioTrack = track
        }
    }

    fun enqueueBase64Pcm24k(base64Pcm: String) {
        if (base64Pcm.isBlank()) return
        ensureStarted()
        val bytes = Base64.decode(base64Pcm, Base64.DEFAULT)
        _outputLevel.value = computeRms(bytes)
        synchronized(lock) {
            audioTrack?.write(bytes, 0, bytes.size, AudioTrack.WRITE_BLOCKING)
        }
    }

    fun interruptPlayback() {
        synchronized(lock) {
            audioTrack?.let { track ->
                try {
                    track.pause()
                    track.flush()
                    track.play()
                } catch (_: IllegalStateException) {
                }
            }
            _outputLevel.value = 0f
        }
    }

    fun release() {
        synchronized(lock) {
            audioTrack?.run {
                try {
                    stop()
                } catch (_: IllegalStateException) {
                }
                release()
            }
            audioTrack = null
            _outputLevel.value = 0f
        }
    }

    private fun computeRms(pcm16Le: ByteArray): Float {
        var sum = 0.0
        var count = 0
        var i = 0
        while (i + 1 < pcm16Le.size) {
            val sample = ((pcm16Le[i + 1].toInt() shl 8) or (pcm16Le[i].toInt() and 0xFF)).toShort()
            val norm = sample / 32768.0
            sum += norm * norm
            count++
            i += 2
        }
        return if (count == 0) 0f else sqrt(sum / count).toFloat().coerceIn(0f, 1f)
    }
}
