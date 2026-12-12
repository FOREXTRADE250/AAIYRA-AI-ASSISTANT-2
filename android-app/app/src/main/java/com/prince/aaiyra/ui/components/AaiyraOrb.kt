package com.prince.aaiyra.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import com.prince.aaiyra.domain.models.OrbState
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun AaiyraOrb(
    state: OrbState,
    micLevel: Float,
    outputLevel: Float,
    modifier: Modifier = Modifier
) {
    val infiniteTransition = rememberInfiniteTransition(label = "orb_transition")
    val phase by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = (2 * Math.PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 3600, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "phase"
    )

    val amplitudeAnim = remember { Animatable(0f) }
    val targetAmplitude = when (state) {
        OrbState.LISTENING -> micLevel.coerceIn(0.05f, 1f)
        OrbState.SPEAKING -> outputLevel.coerceIn(0.1f, 1f)
        OrbState.THINKING -> 0.45f
        OrbState.EXECUTING -> 0.55f
        OrbState.ERROR -> 0.25f
        OrbState.IDLE -> 0.08f
    }

    LaunchedEffect(targetAmplitude) {
        amplitudeAnim.animateTo(targetAmplitude, animationSpec = tween(140))
    }

    val primaryColor = when (state) {
        OrbState.IDLE -> Color(0xFF7C3AED)
        OrbState.LISTENING -> Color(0xFF38BDF8)
        OrbState.THINKING -> Color(0xFFA855F7)
        OrbState.SPEAKING -> Color(0xFF6366F1)
        OrbState.EXECUTING -> Color(0xFF22D3EE)
        OrbState.ERROR -> Color(0xFFF43F5E)
    }

    Canvas(modifier = modifier.size(240.dp)) {
        val center = Offset(size.width / 2f, size.height / 2f)
        val baseRadius = size.minDimension * 0.28f
        val amp = amplitudeAnim.value
        val breathing = sin(phase) * (baseRadius * 0.05f)
        val radius = baseRadius + breathing + (amp * baseRadius * 0.22f)

        // Outer ambient halo
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(primaryColor.copy(alpha = 0.38f), Color.Transparent),
                center = center,
                radius = radius * 1.9f
            ),
            radius = radius * 1.9f,
            center = center
        )

        // Thinking / Executing orbital ring
        if (state == OrbState.THINKING || state == OrbState.EXECUTING) {
            drawCircle(
                color = primaryColor.copy(alpha = 0.7f),
                radius = radius * 1.32f,
                center = center,
                style = Stroke(width = 3.dp.toPx())
            )
        }

        // Dynamic radial bars for LISTENING / SPEAKING
        if (state == OrbState.LISTENING || state == OrbState.SPEAKING) {
            val bars = 36
            for (i in 0 until bars) {
                val angle = (i.toFloat() / bars) * (2 * Math.PI).toFloat() + phase
                val wave = 0.5f + 0.5f * sin(angle * 3f + phase * 2f)
                val barLen = (8.dp.toPx()) + amp * 34.dp.toPx() * wave
                val start = Offset(
                    center.x + cos(angle) * (radius * 1.08f),
                    center.y + sin(angle) * (radius * 1.08f)
                )
                val end = Offset(
                    center.x + cos(angle) * (radius * 1.08f + barLen),
                    center.y + sin(angle) * (radius * 1.08f + barLen)
                )
                drawLine(
                    color = primaryColor.copy(alpha = 0.85f),
                    start = start,
                    end = end,
                    strokeWidth = 2.5.dp.toPx()
                )
            }
        }

        // Core sphere
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    Color.White.copy(alpha = 0.9f),
                    primaryColor,
                    Color(0xFF0B0E17)
                ),
                center = Offset(center.x - radius * 0.25f, center.y - radius * 0.25f),
                radius = radius * 1.4f
            ),
            radius = radius,
            center = center
        )
    }
}
