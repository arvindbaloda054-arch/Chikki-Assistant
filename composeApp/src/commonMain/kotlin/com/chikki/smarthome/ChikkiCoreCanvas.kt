package com.chikki.smarthome

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.chikki.smarthome.resources.Res
import com.chikki.smarthome.resources.chikki_anime_female
import com.chikki.smarthome.resources.chikki_anime_male
import org.jetbrains.compose.resources.painterResource
import kotlin.math.PI
import kotlin.math.sin

@Composable
fun ChikkiCoreCanvas(
    mood: AssistantMood,
    emotion: ChikkiEmotion,
    voiceGender: VoiceGender,
    heaterOn: Boolean,
    acOn: Boolean,
    roomTemp: Double,
    size: Dp = 220.dp,
    modifier: Modifier = Modifier,
) {
    val transition = rememberInfiniteTransition(label = "chikki_core")
    val outerAngle by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (mood == AssistantMood.THINKING) 2600 else 9500, easing = LinearEasing),
        ),
        label = "outer_angle",
    )
    val breathPhase by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (mood == AssistantMood.SPEAKING) 540 else 2200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "breath_phase",
    )

    val accent = when {
        mood == AssistantMood.SPEAKING -> Color(0xFF34D399)
        mood == AssistantMood.LISTENING -> Color(0xFF38BDF8)
        mood == AssistantMood.THINKING -> Color(0xFFA78BFA)
        emotion == ChikkiEmotion.WARM || emotion == ChikkiEmotion.CARING -> Color(0xFFFB7185)
        emotion == ChikkiEmotion.HAPPY || emotion == ChikkiEmotion.PLAYFUL -> Color(0xFFFBBF24)
        heaterOn -> Color(0xFFF97316)
        acOn -> Color(0xFF38BDF8)
        else -> Color(0xFF22D3EE)
    }

    val portraitPainter = painterResource(
        if (voiceGender == VoiceGender.MALE) Res.drawable.chikki_anime_male else Res.drawable.chikki_anime_female,
    )

    val scalePulse = when (mood) {
        AssistantMood.SPEAKING -> 1f + breathPhase * 0.045f
        AssistantMood.LISTENING -> 1f + breathPhase * 0.025f
        else -> 1f + breathPhase * 0.014f
    }

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = modifier,
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier.size(size),
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val center = Offset(this.size.width / 2f, this.size.height / 2f)
                val radius = this.size.minDimension / 2f

                // Outer soft ambient glow
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(accent.copy(alpha = 0.28f), Color.Transparent),
                        center = center,
                        radius = radius,
                    ),
                    radius = radius,
                    center = center,
                )

                // Outer segmented HUD ring
                val ringRadius = radius * 0.88f
                val arcTopLeft = Offset(center.x - ringRadius, center.y - ringRadius)
                val arcSize = Size(ringRadius * 2f, ringRadius * 2f)

                drawCircle(
                    color = accent.copy(alpha = 0.16f),
                    radius = ringRadius,
                    center = center,
                    style = Stroke(width = 1.5.dp.toPx()),
                )

                drawArc(
                    color = accent,
                    startAngle = outerAngle,
                    sweepAngle = 72f,
                    useCenter = false,
                    topLeft = arcTopLeft,
                    size = arcSize,
                    style = Stroke(width = 3.dp.toPx(), cap = StrokeCap.Round),
                )

                drawArc(
                    color = accent.copy(alpha = 0.72f),
                    startAngle = outerAngle + 180f,
                    sweepAngle = 56f,
                    useCenter = false,
                    topLeft = arcTopLeft,
                    size = arcSize,
                    style = Stroke(width = 3.dp.toPx(), cap = StrokeCap.Round),
                )

                // Reactive inner waveform ticks around the portrait
                val innerRadius = radius * 0.74f
                val ticks = 28
                for (i in 0 until ticks) {
                    val deg = (i * (360f / ticks)) + outerAngle * 0.25f
                    val rad = deg * PI.toFloat() / 180f
                    val wave = if (mood == AssistantMood.SPEAKING || mood == AssistantMood.LISTENING) {
                        0.5f + 0.5f * sin(breathPhase * PI.toFloat() * 2f + i * 0.7f)
                    } else {
                        0.18f
                    }
                    val len = (4.dp.toPx()) + wave * (8.dp.toPx())
                    val start = Offset(
                        x = center.x + kotlin.math.cos(rad) * innerRadius,
                        y = center.y + kotlin.math.sin(rad) * innerRadius,
                    )
                    val end = Offset(
                        x = center.x + kotlin.math.cos(rad) * (innerRadius + len),
                        y = center.y + kotlin.math.sin(rad) * (innerRadius + len),
                    )
                    drawLine(
                        color = accent.copy(alpha = 0.45f + wave * 0.45f),
                        start = start,
                        end = end,
                        strokeWidth = 2.dp.toPx(),
                        cap = StrokeCap.Round,
                    )
                }
            }

            // Shared Compose Multiplatform anime portrait
            Image(
                painter = portraitPainter,
                contentDescription = if (voiceGender == VoiceGender.MALE) "Chikki Male Avatar" else "Chikki Female Avatar",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(size * 0.62f)
                    .graphicsLayer {
                        scaleX = scalePulse
                        scaleY = scalePulse
                    }
                    .clip(CircleShape)
                    .border(2.dp, accent.copy(alpha = 0.85f), CircleShape),
            )
        }

        Spacer(modifier = Modifier.height(6.dp))

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .background(Color(0xFF0A1424), RoundedCornerShape(10.dp))
                .border(1.dp, accent.copy(alpha = 0.35f), RoundedCornerShape(10.dp))
                .padding(horizontal = 12.dp, vertical = 6.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(8.dp)
                    .background(accent, CircleShape),
            )
            Text(
                text = "${mood.label} · ${emotion.label}",
                color = Color(0xFFE2F1FF),
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
            )
            Spacer(modifier = Modifier.width(4.dp))
            Text(
                text = "${(roomTemp * 10).roundToInt() / 10.0}°C",
                color = accent,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}
